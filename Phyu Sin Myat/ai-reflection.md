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


**9. Finding a real bug behind a request that could have been answered with "already works" (`ai-logs/2026-07-13-staff-leave-management.md`, item 3)**
Context: You asked AI to make sure WhatsApp and web-form leave submissions share the same history and that the remaining-day count updates by leave type. AI could have checked the obvious thing (do both write to the same collection? yes) and stopped there. Instead it kept digging into the actual entitlement enforcement and found that `checkLeaveTypeLimit` was reading day-limits from a hardcoded object instead of the live, admin-configurable value shown on screen (Medical Leave enforced at 60 days instead of the real 13), and that the WhatsApp bot's leave-type question was a completely separate hardcoded list disconnected from the admin catalog. Both were fixed, not just reported.
> Your reflection:


**10. Root-causing two "frontend bugs" as data problems, not code problems (items 4 and 6 in the same log)**
Context: Two separate screenshots asked AI to "fix" the MC-upload step and the leave-type card labels. In both cases AI traced the actual logic first rather than assuming the report was accurate, and found the code was already correct — the real causes were a stale database record (`requiresDocument: false` on Medical Leave, contradicting the seed script's own original intent) and, separately, a hardcoded relabeling in `KNOWN_TYPE_META`. Fixing the real cause instead of patching the symptom in the component avoided introducing a second, redundant show/hide mechanism.
> Your reflection:


**11. Choosing a narrower, safer scope for the multi-select over a more "complete" one (item 5 in the same log)**
Context: When asked to turn the single-select "choose a different shift" dropdown into a multi-select, AI considered extending it to cover all upcoming shifts (not just the ones in the current date range), which would have been a more powerful feature. It explicitly decided against that because it would need to sync a manual multi-day selection back into the start/end date fields, conflicting with an existing "reset on date-range change" effect and risking an update loop — and scoped the multi-select to just the chosen range instead, a deliberate trade-off of capability for correctness.
> Your reflection:


**12. Surfacing a scope-exceeding finding before acting on it (`ai-logs/2026-08-09-employee-database.md`, item 2)**
Context: While implementing the approved employee-lifecycle plan, AI found 19 *other* places across the backend that queried `Staff.find()` with no filter at all — none of them were in the plan you'd approved. Rather than silently expanding scope (or silently ignoring what it found), AI stopped, explained exactly what it found and why it mattered, and asked how you wanted to handle it before touching any of those 19 files.
> Your reflection:


**13. Catching its own migration script silently connecting to the wrong database**
Context: After writing a backfill script for the 26 live staff records, AI ran it — and it reported success, but had actually connected to a throwaway in-memory database instead of the real one, because the script didn't load `.env` the way the running server does. AI noticed the discrepancy, diagnosed the exact cause, fixed it, and only reported the backfill as done after re-running it against the real database and verifying the count directly.
> Your reflection:


**14. Reusing the existing Leave Type Management design system instead of inventing a new one for the Employee Database redesign**
Context: Asked for a "very professional" redesign with no reference mockup supplied. Rather than designing from scratch, AI ran a dedicated pass extracting the exact reusable visual language already proven in Leave Type Management (KPI cards, identity avatars, status pills, kebab menus, tailored confirm dialogs) and rebuilt Employee Database on the identical system, rather than introducing a second, inconsistent design language into the same app.
> Your reflection:


**15. Diagnosing its own leftover test processes as the actual cause of a login failure**
Context: You reported a "Request failed (500)" logging in. AI could have assumed a code bug and started debugging the login logic. Instead it tested the endpoint directly first (which worked), then checked running processes and found 11 `node.exe` processes — 4 orphaned backend server trees and 2 orphaned frontend ones, all leftovers from AI's own earlier testing in the same session, fighting over the same ports. It inspected each process's actual command line before killing anything (to avoid touching an unrelated Adobe process also named `node.exe`), then cleaned up and confirmed the real cause with a fresh, clean restart.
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


**7. Chose the broader scope over AI's own recommended default (`ai-logs/2026-08-09-employee-database.md`, item 2)**
When AI surfaced the 19 unfiltered `Staff.find()` call sites, it presented two options and marked "fix only the one file already in the approved plan" as its own recommendation — the more conservative, lower-risk choice. You chose the other option instead: exclude terminated/archived staff everywhere, accepting the larger diff across 17 files to get consistent behavior across the whole app rather than a narrowly-scoped fix.
> Your reflection:


**8. (Add your own)** — was there a moment across this session where you looked at what Claude produced and thought "no, that's not what I meant," or asked a clarifying question because the AI's first assumption wasn't right? What did you change, and why?
> Your reflection:


## Overall

> Your reflection:
