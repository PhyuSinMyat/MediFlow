# AI Reflection

> **This is a scaffold, not a finished reflection.** It's structured around
> the rubric's C2 criteria and points to specific, real moments from this
> project's AI logs (`ai-logs/claude/`) that are worth reflecting on — but
> the actual judgments, in each `_____` below, need to be written in your
> own words. A grader can tell the difference between a genuine assessment
> of what you learned and a generic "AI was helpful" paragraph; this
> document is only useful once you've replaced the prompts with your own
> thinking.

---

## Where AI added real value

The rubric asks you to show *understanding* of where AI helped — not just
list features it built. For each prompt below, the "context" line points to
the actual log entry so you can check your memory against what happened;
write your own assessment of *why* it was valuable (or wasn't) underneath.

**1. Database migration (`ai-logs/claude/2026-07-03-...`, item 2)**
Context: AI designed 7 MongoDB collections from the actual in-memory data
shapes already in the codebase, wrote the migration script, and caught a
real pre-existing bug (duplicate shift IDs from a `Date.now()` collision)
that had silently lost 7 records — recovered them before you'd have
noticed they were gone.
> Your reflection: _____ (What would this have taken you to do manually?
> Did having AI catch that bug change how much you trust automated
> migrations, or make you want to double-check them more?)

**2. Full authentication implementation (item 8)**
Context: You asked for an "Excellent" grade against a rubric; AI's own
research surfaced that login had no real backend check at all, and built
JWT auth, protected routes, and password hashing end-to-end without being
asked for those specific pieces by name.
> Your reflection: _____ (Did you know the login was fake before this? What
> does it mean that a grading-rubric prompt is what surfaced a real security
> gap, rather than a security-focused prompt?)

**3. Design docs rewrite (item 8)**
Context: `database-schema.md`, `api-documentation.md`, and `use-cases.md`
described a system that was never built (Postgres, different API routes,
password auth that didn't exist). AI rewrote them to match the real code
instead of just noting the mismatch.
> Your reflection: _____ (How did these docs get so far out of sync with
> the code in the first place? Is that an AI-usage problem, a process
> problem, or both?)

---

## Where you rejected or significantly changed an AI suggestion

This is the part that actually demonstrates judgment. Some concrete
candidates from this project — pick the ones that are real for you, and
add any that aren't listed:

**1. Local vs. cloud MongoDB**
AI recommended SQLite first (safest given your low disk space), then
recommended cloud MongoDB Atlas over a local install once you picked
MongoDB. You initially chose local install anyway, which then failed
exactly as predicted (`winget install` errored with "no space left").
> Your reflection: _____ (Why did you want local first? What made you
> switch? Is "the AI's first prediction was right" actually the interesting
> part, or is it more interesting that you had a reason to try local first
> even knowing the risk?)

**2. Scope of the "add CRUD to everything" request**
AI added full CRUD to Staff, Shifts, Leave Requests, and Emergency
Broadcasts, but explicitly declined to build a new Shifts management screen
from scratch since no UI surface existed for it yet.
> Your reflection: _____ (Do you agree with where that line was drawn? Was
> there a screen you expected to see CRUD wired into that didn't get one?)

**3. AI reflection document itself**
AI declined to write your reflective judgments for you in this file,
producing only a scaffold with prompts.
> Your reflection: _____ (Do you think that's the right call for an
> assignment that's graded on *your* critical thinking? What would be lost
> if an AI had filled this whole document in convincingly?)

**4. (Add your own)** — was there a moment where you looked at what Claude
produced and thought "no, that's not what I meant" or "that's technically
correct but not what I actually want"? What did you change, and why?
> Your reflection: _____

---

## Overall

> Your reflection: _____ (One or two paragraphs: across the whole project,
> what's the honest split between "AI did the mechanical work and I directed
> it" versus "AI made decisions I then evaluated"? Where do you think that
> split *should* be for a project like this, and did this project land
> there?)
