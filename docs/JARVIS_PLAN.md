# Rayo: from dashboard to JARVIS (plan, 22 Dec 2026, awaiting MG's go-ahead)

**Found:** the cloud model is told "You cannot control the computer" and gets no readings. Asked "why is my
laptop so slow" it gives generic advice while the MEMORY dial beside it reads 83%. The model could already act:
in a 14-phrase test with made-up data (`gpt-oss-20b` on Groq, tools offered, nothing executed) it chose correctly
13 times, median 0.45 s. The miss was "why is my laptop so slow". Rapid-fire questions hit the free plan's rate
limit and took about 7 s.

1. **She knows.** Tools for readings, heaviest apps, network, weather, calendar and Office. Laptop questions always
   carry the readings, so the missed case cannot recur.
2. **She acts.** The model picks from `tools.py` (already limited: no power, deleting, sending or settings).
   Power stays a spoken command with a yes/no. Several steps in one sentence, max 3.
3. **She shows.** The reactor stays central. A beam runs from it to the panel she is talking about, that panel lights
   up, and the answer sits beside it with the real figures. Listening, thinking, acting and speaking each look
   different. Every panel stays; Rayo blue stays.
4. **She briefs.** "Brief me": weather, next event, who is blocked, laptop health, each panel lighting in turn.

**Privacy:** a question about the laptop sends Groq that moment's figures and app names. Calendar and Office details
stay on the laptop: the model only picks the tool, Rayo reads the result out herself. Vault rules unchanged.

**Checks:** 40+ phrase test for tool choice, forbidden requests, offline fallback, real-window snapshots of every
state, side-by-side CPU (section 4 of HANDOVER.md).
