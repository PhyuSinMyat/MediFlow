# Problem Statement

## Client's Need

EFAR (Emergency First Aid Response) is a Singapore-based private ambulance and emergency medical services provider. The organisation currently manages paramedic, driver, and EMT shift scheduling, leave approvals, employee records, and conflict resolution through informal channels — WhatsApp messages, spreadsheets, and verbal communication. This creates delays, scheduling conflicts, and administrative overhead for the Operations Director. Employee records in particular are a flat, ad-hoc list with no structured way to track who's a new hire still onboarding, who's actively working, who's serving notice, or who's actually left — a departure is handled the same way as a typo, by deleting the row.

## Target Users

| User | Role |
|------|------|
| Operations Director | Plans rosters, approves leave, resolves conflicts, manages the employee database (onboarding, offboarding, and records) |
| Paramedic | Views own schedule, applies for leave, checks shift partner and ambulance assignment |
| Driver | Views schedule and applies for leave (same portal as Paramedic) |
| EMT | Same self-service portal as Paramedic/Driver — schedule, leave, profile |

## Problems Being Solved

1. **Roster planning is manual** — scheduling 10-hour shifts (08:00–18:00) across dozens of employees with paired ambulance units requires hours of manual work each month, with no automatic enforcement of weekly overtime limits or weekend rest-day entitlements.
2. **Leave requests are untracked** — requests via WhatsApp are lost, duplicated, or unanswered, leading to unplanned gaps in coverage.
3. **Conflicts are discovered late** — two employees requesting the same leave period, or an ambulance unit left without a crew, is only noticed on the day.
4. **No self-service for employees** — paramedics, drivers, and EMTs must call or message the director to find out their schedule, and part-time staff have no structured way to declare which days they're actually free to work.
5. **The leave policy is hardcoded, not configurable** — leave types (Annual, Medical, Emergency, Unpaid) and their rules (day caps, document requirements) used to be fixed in code; a policy change (a new leave type, a change in the annual cap) meant a code change, not an admin decision.
6. **Employee records have no lifecycle** — a new hire, an active employee, someone serving notice, and someone who's left are all indistinguishable in a flat staff list; "removing" someone is a hard delete, destroying their history along with their record and leaving no audit trail of who left, when, or why.

## Success Criteria

- The Operations Director can generate a full monthly roster in under 5 minutes using the auto-scheduler.
- Employees can view their own schedule and submit leave requests through a self-service portal without contacting the director.
- The system automatically detects and flags scheduling conflicts before they become operational problems.
- Leave requests are tracked end-to-end with status visibility for both the employee and the director.
- A WhatsApp bot integration allows field staff to submit leave requests conversationally without opening a browser.
- Part-time staff can declare their availability via an in-chat WhatsApp calendar picker (a native WhatsApp Flow), without typing free-text dates.
- The auto-scheduler enforces a configurable weekly overtime limit and weekend rest-day policy automatically, instead of relying on the director to catch a breach manually.
- The Director can add, cap, or disable a leave type from the admin UI — no code change — and the change is live for staff on their very next request.
- An employee's status (onboarding → active → offboarding → terminated) is tracked with an enforced transition rule, a required reason for departures, and a permanent audit entry for every change — and "removing" someone archives, never deletes, their record.
- The Director's dashboard surfaces today's coverage, workforce availability, and active conflict risk on one screen, without cross-checking the roster, leave list, and conflict log separately.

## Business Value

Each problem above traces to a specific module's business value — full
write-ups for all three (Leave & Conflict Detection, Director/Staff
Dashboards + Leave Types + Employee Lifecycle, and Auto-Scheduler) are kept
in one place, [`../README.md`](../README.md#business-value), rather than
duplicated here where they'd risk drifting out of sync. In short:

- **Leave & Conflict Detection** (Bhargavi Venkatesh) — directly solves
  Problems #2 and #3: automatic conflict detection with smart auto-resolution,
  leave impact/decision support, the WhatsApp leave bot, automated MC
  verification, and the Conflict Intelligence Center's SLA/audit trail.
- **Director/Staff Dashboards, Leave Types & Employee Lifecycle** (Phyu Sin Myat) —
  directly solves Problems #4, #5, and #6: the Director and Staff dashboards,
  admin-configurable Leave Type Management, Leave Coverage Status tracking,
  and the Employee Database's onboarding/offboarding lifecycle.
- **Auto-Scheduler & Monthly Schedule** (Abdul Malik Shafiya Sulthana) —
  directly solves Problem #1: automated monthly roster generation, the
  combined Driver+Paramedic calendar view, and real staff identity throughout
  scheduling.
