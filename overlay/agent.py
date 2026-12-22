"""Rayo's hands and judgement: the everyday cloud brain (Groq) may pick from a short list of safe tools.

What it can do is fixed here and in tools.py: there is NO tool for power, deleting, sending, shell or
settings, so a wrong choice can't do damage. At most three actions per sentence.

What leaves the laptop:
  - your sentence and the last few exchanges, as before;
  - the laptop's figures and app names (senses.readings), only when you ask about the laptop, and never if
    {"cloud": {"share_readings": false}} ("keep my readings private").
What never does: calendar and Office details. The model only says WHICH sense to use; Rayo reads the
result out herself, and the conversation history just notes that she did.
"""
import os, re, json, time

import brain, cloud, config, tools

LOCAL = {"get_calendar": "agenda", "get_office": "office"}                    # senses.py; results stay here
PANELS = ("memory", "cpu", "storage", "power", "network", "heat", "weather", "calendar", "office")
SKIP = {"battery", "status"}                                                   # get_readings covers these better
EXTRA = [
    ("get_readings", "Live figures for THIS laptop: speed, processor, memory, which apps are heaviest, heat, fan, battery, "
                     "storage, internet speed. Use it for any question about how the laptop is doing or why it is slow, hot or loud.", {}),
    ("get_calendar", "The user's own upcoming events and appointments.", {}),
    ("get_office", "The user's AI staff at the Office: who is working, blocked, offline or waiting for the user.", {}),
    ("briefing", "A spoken summary of weather, calendar, Office and laptop together.", {}),
    ("show_panel", "Point at one part of the HUD on screen.", {"panel": ", ".join(PANELS)}),
]
SYSTEM = (
    "You are Rayo (Ray Across Your Orbit), a voice assistant living on {user}'s laptop. Use a tool whenever the user wants "
    "something done, or asks about their laptop, calendar, staff or weather; use several tools for several requests, at most three. "
    "Otherwise answer from what you know. Your reply is spoken aloud: one to three short sentences, under 45 words, plain text, no "
    "markdown, no lists, no emoji. The words come from speech recognition and may be misheard; answer what they most likely meant. "
    "You have no tool to delete, send, buy, change settings, shut down or restart: say plainly that you can't do that. Never say you did "
    "something unless you called a tool for it. If you don't know, say so. Answer plainly; a separate system adds personality. "
    "It is {time} on {date}. {soul}")
READ = ("\n\nLIVE FIGURES FROM THE LAPTOP, just measured:\n{r}\nAnswer from these figures only. Say what the cause or state is, with the "
        "one or two figures that show it, then at most one thing worth doing. Never invent a figure or an app.")
ABOUT = re.compile(                                                           # plainly about this laptop: measure first
    r"\b(my|this) (laptop|computer|pc|machine|system|battery|memory|ram|storage|disk|processor|cpu|fan|internet|wi-?fi|connection|network)\b|"
    r"\b(laptop|computer|pc|machine)\b.*\b(slow|slower|lagging|lag|hot|loud|noisy|freezing|heating|struggling|full)\b|"
    r"\b(using|eating|hogging|taking) (up )?(all |so much |the most |most of )?(of )?(the |my )?(memory|ram|processor|cpu|storage|disk|battery|data)\b", re.I)
CLAIM = re.compile(r"^(okay,? |ok,? |sure,? |done\b|i'?ve |i have |opening|playing|turning|turned|searching|launching|muting|deleting|sending|"
                   r"shutting|restarting|closing|saving|saved)", re.I)
PRIVATE_NOTE = "(I read that out from the laptop. The details are private.)"


def share():
    return bool(config.get("cloud", "share_readings", True))


def about_laptop(q):
    return bool(ABOUT.search(q))


def ready(q):
    """Can the cloud brain take this one? Needs Groq as the everyday brain; vault facts still stay local."""
    return cloud.mode() != "off" and cloud.everyday() == "groq" and not cloud._personal(q) and cloud.available("groq")


def schema():
    out = [t for t in tools.schema() if t["function"]["name"] not in SKIP]
    for name, text, params in EXTRA:
        if name == "get_readings" and not share():
            text += " (Rayo answers this herself.)"
        out.append({"type": "function", "function": {"name": name, "description": text, "parameters": {
            "type": "object", "properties": {k: {"type": "string", "description": v} for k, v in params.items()}, "required": list(params)}}})
    return out


def _call(msgs, with_tools=True):
    m = cloud.model("groq")
    kw = {"reasoning_effort": "low"} if m.startswith("openai/gpt-oss") else {}
    if with_tools:
        kw.update(tools=schema(), tool_choice="auto")
    r = cloud._client("groq").chat.completions.create(model=m, messages=msgs, temperature=0.2,
                                                      max_completion_tokens=cloud.GROQ_MAX_TOKENS, **kw)
    if r.usage:
        cloud.record("groq", r.usage.prompt_tokens, r.usage.completion_tokens)
    return r.choices[0].message


def _system():
    try:
        import soul
        line = soul.prompt()
    except Exception:
        line = ""
    return SYSTEM.format(user=os.environ.get("USER", "the user"), time=time.strftime("%-I:%M %p"), date=time.strftime("%A %d %B %Y"), soul=line)


def note(question, answer):
    """Keep the last few exchanges, shared with cloud.py so follow-ups work either way."""
    h = cloud._state["history"]
    h += [{"role": "user", "content": question}, {"role": "assistant", "content": answer or PRIVATE_NOTE}]
    del h[:-cloud.HISTORY_TURNS * 2]
    cloud._state["last"] = time.time()


MORE = re.compile(r"\b(?:and (?:then|also)|and|then|also|plus)\b", re.I)


def _calls(m):
    out = []
    for c in (m.tool_calls or [])[:tools.MAX_CALLS]:
        try:
            args = json.loads(c.function.arguments or "{}")
        except ValueError:
            args = {}
        out.append({"name": c.function.name, "args": args if isinstance(args, dict) else {}})
    return out


def _rest(q, msgs, m, calls):
    """The everyday model picks one tool at a time: for "do this and that", ask what is left (nothing has run yet)."""
    seen = {repr(c) for c in calls}
    want = min(tools.MAX_CALLS, 1 + len(MORE.findall(q)))     # one tool per "and": no wasted extra round
    while calls and len(calls) < want:
        ids = [(c.id, c.function.name, c.function.arguments or "{}") for c in m.tool_calls]
        msgs = msgs + [{"role": "assistant", "content": None, "tool_calls": [
            {"id": i, "type": "function", "function": {"name": n, "arguments": a}} for i, n, a in ids]}]
        msgs += [{"role": "tool", "tool_call_id": i, "content": f"That part is done. The full request was: \"{q}\". "
                  "If any other part of it still needs a tool, call that tool now. If nothing is left, reply: ok"} for i, _, _ in ids]
        try:
            m = _call(msgs)
        except Exception:
            break                                     # do what was already understood
        new = [c for c in _calls(m) if repr(c) not in seen]
        if not new:
            break
        calls = (calls + new)[:tools.MAX_CALLS]
        seen |= {repr(c) for c in new}
    return calls


def think(q, read=None):
    """One decision. Returns {"text", "calls": [{"name", "args"}], "readings": the figures used or None}.
    Raises the SDK's errors; the caller falls back to the older path."""
    if time.time() - cloud._state["last"] > cloud.HISTORY_TTL:
        cloud._state["history"].clear()
    if read is None:
        import senses
        read = senses.readings
    figures = read() if share() and about_laptop(q) else None
    msgs = [{"role": "system", "content": _system() + (READ.format(r=figures["say"]) if figures else "")}]
    msgs += cloud._state["history"] + [{"role": "user", "content": q}]
    m = _call(msgs, with_tools=figures is None)
    calls = _rest(q, msgs, m, _calls(m))
    if share() and [c["name"] for c in calls] == ["get_readings"]:            # it asked to look: look, then answer
        figures = read()
        msgs[0]["content"] += READ.format(r=figures["say"])
        m, calls = _call(msgs, with_tools=False), []
    text = cloud._clean(m.content or "")
    if not calls and brain.wants_action(q) and CLAIM.match(text) and not figures:
        text = "I haven't done that. I don't have a way to do it yet."           # it claimed an action nothing carried out
    return {"text": text, "calls": calls, "readings": figures}
