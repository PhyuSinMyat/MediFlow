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


**5. Flagging a direct conflict with your own earlier decision before implementing (`ai-logs/2026-07-12-leave-type-management.md`, item 8)**
Context: An early request removed the Delete button from Leave Type Management entirely, on your reasoning that a leave type should only ever be soft-deleted, never removed from the UI. A later, much more detailed redesign request listed "Delete" as one of four action-menu items — plausibly just carried over from a generic template rather than a deliberate reversal. AI flagged the direct conflict with the earlier decision and asked before touching any code, rather than silently reintroducing it or silently ignoring the new instruction.
> Your reflection:


**6. Diagnosing that a "missing" feature was an expected side effect, not a bug (item 8→9 in the same log)**
Context: After removing the standalone "Leave Type Actions" card, you asked why the Recent Activity feed had disappeared from the UI even though the data was still in the database. AI traced it back to the fact that the deleted card had bundled two unrelated things (the Add button and the activity feed) and explained precisely what happened, rather than assuming something had broken.
> Your reflection:


**7. Splitting one large accumulated diff into 5 feature-scoped commits after the fact (item 10)**
Context: By the time you asked for proper commit hygiene, several rounds of iteration had landed on top of each other in the same three files. AI temporarily reverted each file to its pre-later-feature state, committed the earlier feature on its own, then reapplied and committed the later feature separately — verifying a successful build at every step and confirming the final state matched exactly what existed before the split.
> Your reflection:


**8. Rating the finished feature honestly instead of just validating it (item 9)**
Context: You asked AI to rate the completed first stage of Leave Type Management. Rather than a generic "looks great," AI gave a specific 8.5/10 and named concrete, prioritized gaps (no undo, no visible activity trail, no confirmation before impactful changes) — which you then picked from directly for the next round of work.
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


**4. Removed a workflow-step indicator you'd asked for, after seeing it built**
You initially asked for a top "Basic Information → Leave Rules → Visibility → Review" step indicator on the Create/Edit page. After it was implemented and you'd used the page for a while, you asked for it to be removed — it wasn't earning its space on a page that shows every section at once rather than gating them behind real steps.
> Your reflection:


**5. Moved the action buttons out of a sticky footer, twice**
AI's own design choice (not something you'd specified) was a sticky bottom action bar for Create/Edit. You asked for it to be redesigned once already (dedicated footer bar, helper text, better button styling) — then later rejected the footer pattern outright, asking for the buttons to live inside the right-hand preview panel instead, since a footer "still feels like a generic form footer" regardless of how it was styled.
> Your reflection:


**6. Changed how the KPI cards represent "available to staff"**
The first list-page redesign gave "Released" its own KPI count, reading `releaseStatus` alone. In a later, more exacting redesign request, you specified the metric should instead be "Available for Staff" — the *combined* Released + Enabled outcome — since a type can be Released but Disabled and still not actually be selectable by staff.
> Your reflection:


**7. (Add your own)** — was there a moment across this session where you looked at what Claude produced and thought "no, that's not what I meant," or asked a clarifying question because the AI's first assumption wasn't right? What did you change, and why?
> Your reflection:


## Overall

> Your reflection:
