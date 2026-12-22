"""Rayo's senses: what she can see on this laptop, in words she can say.

Every function returns plain data or a dict {"text", "panel", "facts"}: what to say, which HUD
panel it is about (the reactor's beam goes there) and up to three figures for the answer card.

Two kinds, and the difference matters:
  readings()                figures and app names. Sent to the cloud brain ONLY when you ask about the
                            laptop ({"cloud": {"share_readings": false}} keeps them here).
  agenda(), office(), brief()   private. Spoken by Rayo herself, never sent to a model.
"""
import os, re, time, json, urllib.request

import awareness, config

TICK = os.sysconf("SC_CLK_TCK")
CORES = os.cpu_count() or 1
PAGE = os.sysconf("SC_PAGE_SIZE")
HIDE = re.compile(r"^(kworker|ksoftirqd|rcu|irq/|migration|ps$|pw-)")
FAMILY = [(re.compile(p, re.I), n) for p, n in (
    (r"^claude", "Claude"), (r"^(brave|chrome_crashpad)", "Brave"), (r"^chrom", "Chromium"),
    (r"^(firefox|isolated web|web content|webextensions|rdd process|socket process|utility process|privileged)", "Firefox"),
    (r"^(node|npm|npx|mainthread)", "background developer tools"), (r"^python", "Python programs"), (r"^gnome-shell", "the desktop"),
    (r"^obsidian", "Obsidian"), (r"^code", "VS Code"), (r"^(ollama|llama)", "the local AI model"),
    (r"^(docker|containerd)", "Docker"), (r"^webkit", "a web view"), (r"^java", "Java"))]


def _family(comm):
    for rx, name in FAMILY:
        if rx.search(comm):
            return name
    return awareness.friendly(comm)


def _scan():
    """{app: [cpu ticks, private bytes]}: resident minus shared, so apps with many processes aren't overcounted."""
    out = {}
    for pid in filter(str.isdigit, os.listdir("/proc")):
        try:
            with open(f"/proc/{pid}/stat") as f:
                head, _, rest = f.read().rpartition(")")
            comm = head.partition("(")[2]
            if HIDE.search(comm):
                continue
            f_ = rest.split()
            with open(f"/proc/{pid}/statm") as f:
                m = f.read().split()
        except (OSError, IndexError):
            continue
        a = out.setdefault(_family(comm), [0, 0])
        a[0] += int(f_[11]) + int(f_[12])
        a[1] += max(0, int(m[1]) - int(m[2])) * PAGE
    return out


def apps(window=0.5):
    """(biggest in memory, busiest on the processor): [(name, GB)], [(name, % of the whole processor)]."""
    a, t = _scan(), time.time()
    time.sleep(window)
    b, dt = _scan(), time.time() - t
    mem = sorted(((n, v[1] / 1e9) for n, v in b.items()), key=lambda x: -x[1])[:4]
    cpu = sorted(((n, 100 * max(0, v[0] - a.get(n, v)[0]) / TICK / dt / CORES) for n, v in b.items()), key=lambda x: -x[1])[:3]
    return [x for x in mem if x[1] >= .1], [x for x in cpu if x[1] >= 1]


def hud():
    """The HUD's own live figures (written every second by stats.py)."""
    try:
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "hud", "stats.json")) as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _rate(b):
    return f"{b / 1048576:.1f} MB/s" if b >= 1048576 else f"{b / 1024:.0f} KB/s"


def readings():
    """Everything about the laptop's health: {"say": text for the model, "facts": {panel: [[label, value]]}, "d": raw}."""
    d, s = hud(), awareness.read_sensors()
    big, busy = apps()
    gb = lambda x: f"{x:.1f} GB"
    hrs = max(0, time.time() * 1000 - d.get("boot", time.time() * 1000)) / 3.6e6
    lines = [
        f"Processor: {d.get('cpu', 0):.0f}% busy" + (f", {s['temp']} degrees C" if s["temp"] else "") + (f", fan {d['fan']} rpm" if d.get("fan") else ""),
        f"Memory: {d.get('mem_used', 0):.1f} of {d.get('mem_total', 0):.1f} GB used ({d.get('mem', 0):.0f}%)"
        + (f", swap {s['swap_pct']}% full" if s["swap_pct"] is not None else ""),
        f"Storage: {d.get('disk_used', 0)} of {d.get('disk_total', 0)} GB used ({d.get('disk', 0):.0f}%)",
        f"Battery: {s['battery']}%, {'plugged in' if d.get('plugged') else 'on battery'}"
        + (f", charging stops at {d['charge_limit']}% on purpose" if d.get("charge_limit") else "") + (f", about {s['mins']} minutes left" if s.get("mins") and not s["charging"] else ""),
        f"Network: down {_rate(d.get('down', 0))}, up {_rate(d.get('up', 0))}" + (f", Wi-Fi signal {d['signal']}%" if d.get("signal") else ""),
        f"Running for {hrs:.0f} hours",
        "Most memory: " + (", ".join(f"{n} {gb(v)}" for n, v in big) or "nothing stands out"),
        "Most processor: " + (", ".join(f"{n} {v:.0f}%" for n, v in busy) or "nothing stands out")]
    facts = {
        "memory": [["IN USE", f"{d.get('mem_used', 0):.1f} / {d.get('mem_total', 0):.1f} GB"]] + [[n.upper(), gb(v)] for n, v in big[:2]],
        "cpu": [["BUSY", f"{d.get('cpu', 0):.0f}%"]] + [[n.upper(), f"{v:.0f}%"] for n, v in busy[:2]],
        "storage": [["USED", f"{d.get('disk_used', 0)} / {d.get('disk_total', 0)} GB"]],
        "power": [["BATTERY", f"{s['battery']}%"], ["SOURCE", "PLUGGED IN" if d.get("plugged") else "BATTERY"]],
        "network": [["DOWN", _rate(d.get("down", 0))], ["UP", _rate(d.get("up", 0))]],
        "heat": [["PROCESSOR", f"{s['temp']}°C"]] + ([["FAN", f"{d['fan']} RPM"]] if d.get("fan") else [])}
    return {"say": "\n".join(lines), "facts": facts, "d": d, "s": s, "big": big, "busy": busy}


# ---- which panel a sentence is about -----------------------------------------------------------------
WORDS = {
    "memory": r"\b(memory|ram|swap)\b", "cpu": r"\b(processor|cpu)\b", "storage": r"\b(storage|disk)\b",
    "power": r"\b(battery|charg\w+|plugged|unplug)\b", "network": r"\b(internet|network|wi-?fi|download\w*|upload\w*)\b",
    "heat": r"\b(degrees|fan|heat|hot|temperature|cooling)\b"}


def panel_for(text):
    """The laptop panel a sentence talks about first, or None."""
    hits = [(m.start(), p) for p, rx in WORDS.items() if (m := re.search(rx, text or "", re.I))]
    return min(hits)[1] if hits else None


# ---- answers she can give without any model -------------------------------------------------------------
def diagnose(r=None):
    """The laptop's tightest spot, in words. Used offline, and when readings stay private."""
    r = r or readings()
    d, s = r["d"], r["s"]
    if s["temp"] and s["temp"] >= awareness.HOT_C:
        who = f" {r['busy'][0][0]} is working it hardest." if r["busy"] else ""
        return {"text": f"The processor is hot, at {s['temp']} degrees.{who}", "panel": "heat", "facts": r["facts"]["heat"]}
    if d.get("mem", 0) >= 80:
        who = f" {r['big'][0][0]} is the biggest, at {r['big'][0][1]:.1f} gigabytes. Closing some of it would help most." if r["big"] else ""
        return {"text": f"Memory is the tight spot, {d['mem']:.0f} percent full.{who}", "panel": "memory", "facts": r["facts"]["memory"]}
    if d.get("cpu", 0) >= 70:
        who = f" {r['busy'][0][0]} is using the most." if r["busy"] else ""
        return {"text": f"The processor is busy, at {d['cpu']:.0f} percent.{who}", "panel": "cpu", "facts": r["facts"]["cpu"]}
    if d.get("disk", 0) >= 90:
        return {"text": f"Storage is nearly full, at {d['disk']:.0f} percent.", "panel": "storage", "facts": r["facts"]["storage"]}
    return {"text": f"The laptop is healthy. Memory is at {d.get('mem', 0):.0f} percent and the processor at {d.get('cpu', 0):.0f}.",
            "panel": "memory", "facts": r["facts"]["memory"]}


def _when(dt, allday):
    import datetime
    days = (dt.date() - datetime.date.today()).days
    day = "today" if days == 0 else "tomorrow" if days == 1 else dt.strftime("%A")
    return day if allday else f"{day} at " + dt.strftime("%-I:%M %p").replace(":00", "")


def agenda(limit=3):
    import stats
    try:
        ahead, sources = stats.events_ahead()
    except Exception:
        return {"text": "I couldn't read your calendar just now.", "panel": "calendar", "facts": []}
    if not ahead:
        return {"text": "Nothing on your calendar for the next day and a half." if sources else
                "No calendar is connected on this laptop yet.", "panel": "calendar", "facts": []}
    some = ahead[:limit]
    bits = [f"{t or 'something untitled'}, {_when(w, a)}" for w, a, t in some]
    more = len(ahead) - len(some)
    return {"text": "Next up: " + ". Then ".join(bits) + (f". And {more} more after that." if more else "."), "panel": "calendar",
            "facts": [[(w.strftime("%a") if a else w.strftime("%a %H:%M")).upper(), (t or "Untitled")[:26]] for w, a, t in some]}


def office():
    """Who needs you. Read through the tunnel on 127.0.0.1 with the key that is already saved."""
    out = lambda text, facts=(): {"text": text, "panel": "office", "facts": list(facts)}
    o = config.load().get("office") or {}
    if not o.get("key") or not o.get("port"):
        return out("The Office isn't connected on this laptop yet.")
    try:
        req = urllib.request.Request(f"http://127.0.0.1:{int(o['port'])}/api/hud", headers={"Authorization": "Bearer " + str(o["key"])})
        with urllib.request.urlopen(req, timeout=8) as r:
            d = json.load(r)
    except Exception:
        return out("I can't reach the Office right now.")
    names = {s.get("id"): s.get("name") for s in d.get("staff", [])}
    gw = [s for s in d.get("staff", []) if s.get("gateway")]
    off = [s.get("name") for s in gw if s.get("status") != "active"]
    need, done = d.get("attention") or [], (d.get("task_summary") or {}).get("done_24h", 0)
    facts = [["ON DUTY", f"{len(gw) - len(off)} / {len(gw)}"], ["NEEDS YOU", str(len(need))], ["DONE · 24H", str(done)]]
    away = f" {' and '.join(off[:2])} {'is' if len(off) == 1 else 'are'} offline." if off else ""
    if not need:
        return out(f"Nobody in the Office needs you. {len(gw) - len(off)} of {len(gw)} staff are on duty.{away}", facts)
    who = [f"{names.get(t.get('assignee')) or 'Someone'}, on {(t.get('title') or 'a blocked task').strip()[:70]}" for t in need[:3]]
    more = f" and {len(need) - 3} more" if len(need) > 3 else ""
    return out(f"{len(need)} thing{'s need' if len(need) != 1 else ' needs'} you: " + "; ".join(who) + more + "." + away, facts)


def weather(when="today"):
    import commands
    d, text = hud(), commands._weather(when)
    if text.startswith("I can't") and d.get("wx_cond"):
        text = f"It's {d['wx_temp'].lstrip('+')} and {d['wx_cond'].lower()} outside"
    facts = [["NOW", d["wx_temp"].lstrip("+")], ["FEELS", d.get("wx_feels", "").lstrip("+")]] if d.get("wx_temp") else []
    return {"text": text[:1].upper() + text[1:].rstrip(".") + ".", "panel": "weather", "facts": facts}


def brief():
    """The briefing, one part at a time: weather, what's next, the Office, the laptop."""
    for part in (weather, agenda, office, diagnose):
        try:
            yield part()
        except Exception:
            continue                    # one sense failing never spoils the rest


if __name__ == "__main__":              # python3 senses.py : shapes only, prints nothing private
    r = readings()
    print(r["say"])
    for f in (agenda, office):
        x = f(); print(f.__name__, "->", x["panel"], len(x["text"]), "characters,", len(x["facts"]), "facts")
