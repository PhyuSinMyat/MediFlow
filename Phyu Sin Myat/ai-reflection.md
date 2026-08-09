# AI Reflection

## Where AI added real value

**1. Diagnosing why the dashboard showed zeros after generating a schedule (`ai-logs/2026-07-05-operations-director-dashboard.jsonl`, item 2)**

The AI was especially useful here because it traced the data flow instead of making a superficial change to the dashboard. I assumed the generated schedule and dashboard were already using the same source, so I might have spent a long time checking calculations or frontend rendering. By identifying that the scheduler wrote to `Roster` while the dashboard read from `Shift`, the AI found an architectural mismatch that explained the zero values. This also reminded me that two features can look connected in the interface while remaining completely separate in the data model.

**2. Catching that the mockup numbers did not add up across different sections**

I initially treated the Figma values as design targets, but the AI checked whether the numbers were logically consistent before implementing them. This was valuable because copying attractive but contradictory figures would have made the dashboard misleading. I agreed with using real calculations and strict categories that always reconcile with the total staff count. I learned that a mockup should guide presentation, but it should not override the rules and data of the actual system.

**3. Explaining the in-memory MongoDB data-loss issue (`ai-logs/2026-07-05-operations-director-dashboard.jsonl`, item 3)**

The disappearing schedule was confusing because it looked like a scheduling bug. The AI connected the absence of `MONGODB_URI`, the in-memory database fallback, and the automatic `nodemon` restarts caused by file changes. That explanation helped me understand the entire chain of events rather than only restoring the missing data once. I chose to continue using the temporary database for development, but I did so knowing that its data would not survive a restart.

**4. Turning one long dashboard session into five clean, verified git commits (`ai-logs/2026-07-05-operations-director-dashboard.jsonl`, item 8)**

This helped me meet the requirement for regular and meaningful commits even though several features had been developed in one continuous session. The AI reconstructed feature-sized states and verified that each one still built, which created a clearer history than one large final commit. I learned that commit quality is not just the number of commits; each commit should represent a coherent, working change. However, it would still be better for me to commit at natural milestones during development instead of relying on reconstruction afterward.

**5. Flagging a conflict with my earlier decision before implementing (`ai-logs/2026-07-11-leave-type-management.jsonl`, item 8)**

I had previously decided that leave types should be soft-deleted rather than given a normal Delete action, but a later redesign request accidentally included Delete in the menu. The AI remembered the earlier decision and asked for clarification instead of treating the newest wording as automatically correct. This prevented a generic design instruction from undoing an important data-management rule. It showed me the value of keeping decisions consistent across a long development session.

**6. Diagnosing a missing feature as an expected side effect rather than a new bug (`ai-logs/2026-07-11-leave-type-management.jsonl`, items 8–9)**

When the Recent Activity feed disappeared, I initially saw it as a separate problem. The AI traced it to the removal of a card that had contained both the action button and activity feed, even though those features were conceptually unrelated. This explanation made the side effect understandable and helped separate the activity feature from the removed layout. It also taught me to check what responsibilities are bundled inside a component before deleting it.

**7. Splitting an accumulated diff into feature-scoped commits (`ai-logs/2026-07-11-leave-type-management.jsonl`, item 10)**

Several rounds of changes had accumulated in the same files, so separating them manually would have been difficult and risky. The AI temporarily reconstructed earlier states, committed each feature separately, reapplied later changes, and verified every stage. This produced a more understandable history without changing the final result. I found this useful, although it reinforced that I should make smaller commits as I complete each feature in future work.

**8. Rating the finished feature honestly instead of only validating it (`ai-logs/2026-07-11-leave-type-management.jsonl`, item 9)**

The AI did not simply tell me that the feature looked good. It gave a specific score and identified practical weaknesses such as the lack of undo, visible activity history, and confirmation for important actions. That feedback gave me a prioritized list for the next iteration rather than vague encouragement. I used the suggestions selectively, which made the evaluation more useful as a design review than as an automatic instruction.

**9. Finding a real bug behind the shared leave-history request (`ai-logs/2026-07-13-staff-leave-management.jsonl`, item 3)**

I mainly wanted to confirm that WhatsApp and web submissions appeared in one history, but the AI inspected the entitlement logic more deeply. It found that the system enforced hardcoded limits instead of the values configured by the administrator, including a serious mismatch between 60 and 13 Medical Leave days. It also found that the WhatsApp leave-type list was disconnected from the live catalog. This was one of the clearest examples of AI adding value through investigation rather than merely implementing the visible request.

**10. Root-causing two apparent frontend bugs as data and mapping problems (`ai-logs/2026-07-13-staff-leave-management.jsonl`, items 4 and 6)**

For both issues, the AI checked the existing logic before adding more conditions to the interface. The missing medical-document step came from stale database data, while the incorrect leave labels came from a separate hardcoded mapping. Correcting those sources avoided duplicating logic inside the component and creating future inconsistencies. I learned that a screenshot shows the symptom, but it does not prove which layer contains the fault.

**11. Choosing a narrower and safer scope for the affected-shifts multi-select (`ai-logs/2026-07-13-staff-leave-management.jsonl`, item 5)**

The AI could have made the selector support every upcoming shift, but it explained that this would create two-way synchronization with the date fields and could cause reset loops. I agreed with limiting the choices to shifts inside the selected leave range. The result met the actual requirement while keeping the state flow predictable. This showed good judgment because the most feature-rich solution is not always the most reliable one.

**12. Surfacing a scope-exceeding finding before acting on it (`ai-logs/2026-08-09-employee-database.jsonl`, item 2)**

While implementing staff lifecycle status, the AI found many other unfiltered staff queries across the backend. Changing all of them would affect major areas that were outside the approved plan, so it paused and explained the consequences instead of silently expanding the work. This gave me control over a decision with system-wide impact. I chose the broader option after understanding the risk, which made the scope expansion deliberate rather than accidental.

**13. Catching its own migration script connecting to the wrong database (`ai-logs/2026-08-09-employee-database.jsonl`, item 3)**

The first migration run reported success, but the AI noticed that the result did not match the 26 real staff records. It found that the script had not loaded `.env` and had therefore connected to the in-memory fallback. I appreciated that it verified the outcome instead of trusting a successful exit message, corrected its own mistake, and reran the migration against the real database. This taught me that migration success must be checked through the resulting data, not only through console output.

**14. Reusing the Leave Type Management design system for Employee Database (`ai-logs/2026-08-09-employee-database.jsonl`, item 4)**

Because I asked for a professional redesign without supplying a mockup, the AI had considerable freedom. It first examined the visual patterns already established in Leave Type Management and reused its KPI cards, avatars, status pills, menus, and dialogs. This created consistency across the application instead of making Employee Database look like a separate product. It demonstrated that good design work includes understanding and extending an existing design language, not only producing a new layout.

**15. Diagnosing leftover test processes as the cause of login failure (`ai-logs/2026-08-09-employee-database.jsonl`, item 6)**

The login error appeared to be an application bug, but the AI tested the endpoint directly and found that authentication still worked. It then inspected the running processes and discovered several orphaned backend and frontend servers left by its own testing. Importantly, it checked command lines before terminating anything, because an unrelated application also used `node.exe`. This was valuable troubleshooting, although it also showed that AI-driven testing can create environmental problems and must clean up after itself.

## Where I rejected or significantly changed an AI suggestion

**1. Ambulance fleet size — kept 12 instead of the AI's recommended 9 (`ai-logs/2026-07-05-operations-director-dashboard.jsonl`, item 2)**

The AI recommended nine ambulances because that was what the current Roster model could represent, while I chose twelve to match the approved Figma design. I understood that three ambulances would not yet have corresponding roster slots, so this was a conscious product decision rather than a data-driven calculation. In hindsight, this leaves a mismatch that should eventually be resolved in the model. However, at that stage I prioritized consistency with the agreed interface requirement.

**2. Rejected the first CSS gauge and requested an SVG rewrite (`ai-logs/2026-07-05-operations-director-dashboard.jsonl`, item 4)**

The original CSS `conic-gradient` gauge was functional, but it did not have the polished appearance I expected from the Figma design. I asked for it to be rebuilt in SVG even though that involved more complex arc calculations. After reviewing the rendered result and requesting a further needle-overlap fix, the component matched the intended design more closely. This showed that technical safety and speed matter, but visual quality sometimes justifies a more precise implementation.

**3. Corrected the AI's understaffed logic for ambulances with no crew (`ai-logs/2026-07-05-operations-director-dashboard.jsonl`, item 5)**

The AI initially treated an ambulance with neither a driver nor a medic as an urgent staffing problem. I clarified that some ambulances may simply not be scheduled on a quiet day, so a completely empty vehicle is different from a partially staffed one. We introduced a separate `not-scheduled` state and excluded it from the understaffed total. My operational understanding was important here because the original logic was technically consistent but did not reflect the real-world meaning of the data.

**4. Removed the workflow-step indicator after seeing it implemented (`ai-logs/2026-07-11-leave-type-management.jsonl`)**

I originally requested a step indicator because I thought it would make the Create/Edit screen feel more structured. After using the implementation, I realized that every section was visible at the same time and the page was not actually a step-by-step wizard. The indicator therefore added visual weight without helping navigation. Removing a feature I had requested taught me that it is reasonable to revise a requirement after evaluating the real interface.

**5. Moved the action buttons out of the sticky footer (`ai-logs/2026-07-11-leave-type-management.jsonl`)**

The AI introduced a sticky footer as a general form pattern, and even after a first redesign it still felt too generic for this screen. I asked for the buttons to be placed inside the preview panel, where they were more closely connected to the item being created or edited. This was mainly a design judgment that became clear only after seeing the layout. It also showed that improving the styling of the wrong pattern is not always enough; sometimes the placement itself needs to change.

**6. Changed the KPI from Released to Available for Staff (`ai-logs/2026-07-11-leave-type-management.jsonl`)**

The first version counted every Released leave type, but I clarified that Released alone did not mean staff could select it. A type must be both Released and Enabled to be genuinely available. I therefore changed the KPI to represent the combined business condition rather than a single database field. This made the metric more useful to administrators and demonstrated why interface labels must accurately describe the calculation behind them.

**7. Chose the broader staff-filtering scope over the AI's conservative recommendation (`ai-logs/2026-08-09-employee-database.jsonl`, item 2)**

The AI recommended changing only the query already included in the plan because it was the lowest-risk option. I chose to exclude terminated and archived staff consistently across the application, even though this required reviewing many more call sites. I preferred a shared filter and consistent behavior over leaving known differences between dashboard, roster, leave, search, and messaging features. We still preserved two historical-data queries where filtering former employees would have erased meaningful past information.

**8. Reverted the status-badge redesign but kept the improved action hierarchy (`ai-logs/2026-08-08-leave-requests-table-ux.jsonl`, item 3)**

When I asked for clearer action hierarchy, the AI changed both the action buttons and the Status badge. The buttons improved because primary, secondary, and destructive actions became easier to distinguish, but the new status styling was outside what I intended and disrupted the existing shared badge design. I asked it to restore the original Status badge while retaining the useful action-button changes. This is a good example of not accepting or rejecting an entire AI response as one block; I evaluated each part and kept only what solved the original problem.

## Overall

Throughout this project, AI contributed most when it explored the existing code and data before implementing a change. It accelerated frontend and backend development, but its strongest contributions were diagnosing hidden architectural mismatches, stale data, hardcoded business rules, migration errors, and environment issues. These were problems that would have taken me much longer to trace manually.

I was still responsible for the product and technical judgment. I decided when the AI's conservative recommendation was appropriate, when a broader change was necessary, and when a technically working design did not match the real workflow. I also corrected assumptions based on my operational understanding, such as distinguishing an unused ambulance from an understaffed one and defining availability as both Released and Enabled.

The project taught me not to treat AI output as automatically correct. The migration initially targeted the wrong database, testing left orphaned processes, and some first-pass designs or interpretations required revision. My most effective workflow was to give clear requirements, review the result in the running application, ask for the reasoning behind important decisions, and verify builds, tests, database effects, and final behavior. I see AI as a capable development partner that increases my speed and helps uncover issues, while I remain accountable for understanding, validating, and approving the final system.
