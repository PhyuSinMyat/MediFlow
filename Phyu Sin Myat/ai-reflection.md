# AI Reflection


## Where AI added real value

**1. Diagnosing why the dashboard showed zeros after generating a schedule (`ai-logs/claude/2026-07-05-...`, item 2)**
Context: You generated July's schedule and expected the dashboard to reflect it, but it stayed at 0. Instead of guessing, AI traced the actual code paths and found the dashboard was reading from a `Shift` collection that the Auto Scheduler never writes to — the schedule you generated lives in a completely separate `Roster` collection. It reworked the dashboard to read from the right place.
> Your reflection:


**2. Catching that the mockup numbers didn't add up, across three different sections**
Context: In Ambulance Coverage, Schedule Health, and Workforce Availability, the Figma mockups had stat-card numbers that didn't reconcile with each other (e.g. 27+4+2+1+6 = 40 staff shown, but "32 total staff" at the bottom). AI flagged each mismatch before building anything, and built the real logic to guarantee internal consistency (e.g. the 4 Workforce categories are a strict partition that always sums to `totalStaff`) instead of silently copying the mockup's numbers.
> Your reflection:


**3. Explaining the in-memory MongoDB data-loss issue (item 3)**
Context: Your July schedule kept disappearing. AI found that no `MONGODB_URI` was configured, so the backend falls back to an ephemeral database that resets on every restart — and that its own file edits had been triggering those restarts via `nodemon`.
> Your reflection:


**4. Turning one long session into 5 clean, verified git commits (item 8)**
Context: You asked for the dashboard work to be committed with attention to the rubric's "regular commits" criterion. Since the actual work had all landed in the same two files across the session, AI reconstructed 5 separate buildable states from the final code and committed them in order, rather than making one large commit.
> Your reflection:


## Where you rejected or significantly changed an AI suggestion

**1. Ambulance fleet size — kept 12 over AI's recommended 9**
AI recommended the "Active Ambulances" fleet size be 9, matching what the Roster system actually models (8 deployable slots + 1 standby). You chose to keep 12 instead, matching the Figma mockup exactly, accepting that 3 of the 12 aren't tracked by any real system yet.
> Your reflection:


**2. Rejected the first gauge implementation (CSS conic-gradient) for a full SVG rewrite**
AI initially built the Schedule Health gauge with CSS `conic-gradient` + a rotated div for the needle, specifically to avoid the risk of getting SVG arc math wrong with no browser available to check it visually. You looked at the result, decided it wasn't polished enough, and asked for a proper SVG rebuild to match the Figma design precisely.
> Your reflection:


**3. Corrected AI's "understaffed" logic for ambulances with no crew at all**
AI's first version of the Ambulance Coverage table flagged any ambulance with no driver and no medic as "Unstaffed" — an actionable problem needing a red "Assign Replacement" button. You pointed out that on a slow day, not every ambulance needs to run, and an ambulance nobody's trying to staff isn't the same problem as one that's short a role.
> Your reflection:


**4. (Add your own)** — was there a moment across this session where you looked at what Claude produced and thought "no, that's not what I meant," or asked a clarifying question because the AI's first assumption wasn't right? What did you change, and why?
> Your reflection:


## Overall

> Your reflection:
