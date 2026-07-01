# Session Log — WhatsApp Communication Hub & Automation
**Date:** 2026-07-01
**Tool:** Claude Code (Sonnet 5)

---

## 1. Remove the public chatbot, replace with an employee-benefit feature, build the WhatsApp communication hub

**Asked:** Remove the existing chatbot and replace it with something that actually benefits employees. Then build a single-WhatsApp-number communication hub covering: leave management, leave-approved notifications, schedule release, emergency shift replacement (first `ACCEPT` wins), shift reminders, and Operations Director alerts — all through the same WhatsApp Business number.

**Response:** Explored the codebase and found two different things called "bot": the functional WhatsApp leave-request bot (`backend/src/index.js`) and a separate customer-facing FAQ widget (`EFARChatbot` in `frontend/src/App.jsx`) shown only on the public marketing site. Confirmed the FAQ widget was the one to remove. Asked which employee-benefit feature should replace it (Shift Swap Marketplace / Certification Tracker / Wellness & Peer Support / Announcements) — **Wellness & Peer Support Hub** was chosen.

Removed `EFARChatbot` and its FAQ engine. Built the Wellness Hub (mood check-in + resources) on the staff portal. Built out the full backend hub: staff directory, shift store, automatic-ish schedule release endpoint, emergency broadcast with race-safe `ACCEPT` claiming via webhook, background shift-reminder scanner, and `notifyDirector()` alerts. Added `RosterTab` and `EmployeesTab` UI on the director dashboard to drive it. Verified everything end-to-end with live webhook replays (leave flow, emergency accept, director alerts).

**Outcome:** Accepted — verified working via curl/webhook tests and a clean frontend build.

---

## 2. Peer Support Buddy — diagnosis and real matching engine

**Asked:** Why did the wellness check-in fail with "Couldn't record your check-in"? Also, what does "Peer Support Buddy" actually do?

**Response:** Diagnosed that the backend was down (an earlier system-wide `taskkill /IM node.exe` had killed it along with other Node processes). Explained Peer Support Buddy was just a static `wa.me` link, not a real process.

Asked to build a real one — implemented a volunteer pool with load-balanced matching, WhatsApp intro messages to both sides, and a `DONE` command a volunteer texts back to free themselves up. Verified matching, load-balancing across two volunteers, and the `DONE` close-out via live webhook tests.

**Outcome:** Accepted — tested and working.

---

## 3. "Why do I only see the MediFlow business number?" — peer support architecture question

**Asked:** Confused that the peer-support introduction message always shows as coming from "MediFlow" rather than the matched volunteer.

**Response:** Explained this is a WhatsApp Business API platform constraint — only one number can send automated messages, so a volunteer's personal identity can never appear as the sender. Offered two designs: (a) relay the whole conversation anonymously through the single number, or (b) keep the current design where the business number just makes the introduction and the two humans continue on personal numbers.

**Outcome:** User chose to **keep the existing hand-off design** — no code change made.

---

## 4. Configurable peer-volunteer test numbers

**Asked:** Make it possible to test the peer-support hand-off with a real phone number without editing code.

**Response:** Added `PEER_VOLUNTEER_1_NAME`/`_PHONE` and `PEER_VOLUNTEER_2_NAME`/`_PHONE` environment variables with fallback defaults, updated `.env.example`, and verified the override works via a live test (matched to "Test Volunteer" using an env override).

**Outcome:** Accepted.

---

## 5. Backend/frontend servers won't start reliably — process management

**Asked (recurring throughout the session):** Start the frontend/backend servers; various points where things silently broke.

**Response:** Started both servers repeatedly across the session as code changed. Learned partway through that a blanket `taskkill /IM node.exe` (used once to "clean up") had killed unrelated Node processes — switched to always finding the exact PID on port 3001/5173 via `netstat` before killing, to avoid collateral damage going forward.

**Outcome:** Accepted — no further accidental kills after the fix.

---

## 6. Dropping Wellness/Peer Support entirely, replacing with Announcements & Recognition

**Asked:** "lets not do the whatsapp messaging and lets drop the wellness. Some other feature really beneficial for employees?"

**Response:** Asked which non-WhatsApp, in-app feature should replace it (Shift Swap / Certification Tracker / Announcements & Recognition Board) — **Announcements & Recognition Board** was chosen. Removed all wellness/peer-support backend code (stores, endpoints, the `DONE` webhook handler) and both frontend tabs. Built the Announcements board: backend CRUD (`GET/POST/DELETE /api/announcements`), a director-side post-and-manage UI, and a read-only staff feed. Added a missing `http.del()` helper. Verified via live CRUD tests and a clean build.

**Outcome:** Accepted — tested and working.

---

## 7. Re-confirming the WhatsApp hub spec was already fully implemented

**Asked:** Pasted the original WhatsApp hub design brief again, asking to "do this next."

**Response:** Re-verified (via targeted greps of the backend) that every piece of the spec — leave management, leave-approved notification, schedule release, emergency replacement, shift reminders, director notifications, single-number design — was already implemented and untouched by the later wellness→announcements changes. Presented a feature-to-file mapping table instead of writing new code.

**Outcome:** Accepted — no code changes needed, just confirmation.

---

## 8. Running servers + ngrok webhook setup + full testing walkthrough

**Asked:** Start both servers and explain how to message the bot to verify each of the 6 hub features.

**Response:** Started backend and frontend. Discovered ngrok wasn't running, which meant Meta could never reach the local `/webhook` for incoming replies (`leave`, `ACCEPT`) even though outgoing sends would still work. Asked if the user wanted ngrok set up — yes. Verified ngrok was installed and configured, started a tunnel, and gave step-by-step instructions for registering the callback URL + verify token in the Meta dashboard, plus a full per-feature testing table.

**Outcome:** Accepted.

---

## 9. Removing Announcements entirely (no replacement)

**Asked:** "remove announcements totally."

**Response:** Removed all backend announcement endpoints/store and both frontend tabs (director + staff), reverting to just the core hub with no bolt-on employee feature. Verified with a clean build and confirmed via grep that no dangling references remained.

**Outcome:** Accepted.

---

## 10. "Cannot GET /" on the backend root

**Asked:** Reported seeing "Cannot GET /" when opening the backend URL directly.

**Response:** Explained this is normal for an API-only Express server with no root route — not an error. Asked if a friendly landing page was wanted anyway — yes. Added a simple `GET /` status-text route.

**Outcome:** Accepted.

---

## 11. Leave bot not replying — expired access token

**Asked:** "there is no reply once I type 'leave' in the bot."

**Response:** Investigated the ngrok request log and confirmed Meta *had* successfully delivered the message to the webhook (200 OK), so the problem was downstream. Replayed the captured payload directly against the backend and found `❌ WA API error: {"code":190,"type":"OAuthException"}` — the temporary `ACCESS_TOKEN` had expired (a known ~24h limitation of Meta's test tokens). Explained the fix and offered to explain a permanent System User token as a longer-term alternative.

User regenerated the token; restarted the backend and replayed the same payload to confirm — got `✅ Sent` and a `delivered` status receipt from Meta.

**Outcome:** Accepted — confirmed fixed via live replay.

---

## 12. Outdated example date in the leave bot's prompt

**Asked:** "Update it to the July month - message."

**Response:** Found the leave-date prompt in `backend/src/index.js` still read "Example: 10 Jun 2025" — updated it to "10 Jul 2026" / "10–12 Jul 2026" to match the current date context, and restarted the backend.

**Outcome:** Accepted.

---

## 13–14. Leave request navigation question, then "my submission isn't showing up"

**Asked:** Where is the leave request list in the director portal? Then: "I already applied for leave but it's not reflecting."

**Response:** Pointed to the "Leave Management" sidebar tab. Then diagnosed the deeper issue: the entire backend stores everything in memory with **no database**, so every restart (needed for ongoing code changes) wipes all data, including completed submissions — this is exactly what had happened to the user's earlier completed leave request. Explained clearly and suggested resubmitting now that no further restarts were planned.

**Outcome:** Accepted as an explanation; led directly into the persistence work below.

---

## 15. Adding local-file persistence

**Asked:** "once leave is tested what shld I do?" — used as an opportunity to ask whether persistence should be added first so further testing wouldn't be lost again.

**Response:** Asked and got confirmation to add it. Implemented a JSON-file persistence layer (`backend/data.json`, gitignored): loads on startup, saves after every mutating action (leave submit/approve/reject, staff/shift changes, emergency broadcast lifecycle), with `handleMessage`/`handleEmergencyAccept` wrapped in `try/finally` to guarantee saves regardless of which code path runs. Verified live: added a staff record, restarted the backend, confirmed it survived, then cleaned up the test record. Also gave a step-by-step plan for testing the remaining hub features.

**Outcome:** Accepted — persistence verified working across a real restart.

---

## 16. Redesign: automatic weekly schedule from recurring patterns, remove the Roster tab

**Asked:** Instead of manually assigning shifts and clicking "release," auto-detect the week's shifts from a calendar and send them automatically. No separate Roster tab — the goal is to eliminate manual work.

**Response:** Asked three clarifying questions (shift data source, auto-send trigger, where Emergency Replacement should live without a Roster tab). Chosen: recurring weekly pattern per staff member, fully automatic weekly send, Emergency Replacement folded into the Leave Management tab.

Implemented: each staff record now carries a recurring 7-day `pattern`; a weekly engine (`runWeeklyScheduleRelease`) projects that pattern onto the real upcoming Monday–Sunday dates and WhatsApps each staff member automatically, checked hourly for "is it Sunday evening" with an idempotency guard against double-sending; added a hidden test-only trigger endpoint since a real deadline can't be waited for during development; removed the old manual shift-assignment and release endpoints entirely. On the frontend: deleted `RosterTab` outright, added a weekly-pattern editor (7-day grid) to Employee Database, and moved the Emergency Replacement broadcast form/history into a renamed "Leave & Emergency" tab. Verified end-to-end: pattern updates, the automatic weekly trigger (generated the correct shifts and message format for all 4 staff), and the double-send guard.

**Outcome:** Accepted — fully verified.

---

## 17. Same-day shift reminder not firing

**Asked:** "I saved the pattern alr and I assigned it 1h after now's time but still dont get reply."

**Response:** Diagnosed two compounding causes: the newly-added test staff member had no shifts yet because they were created after the last weekly release ran, and — more fundamentally — the weekly engine only ever generates shifts for the *upcoming* week, never today, so a same-day test could never work through the normal flow by design. Added two more test-only debug endpoints (`create-shift`, `run-reminder-scan`) mirroring the existing hidden-trigger pattern, and used them to inject a real same-day shift and fire the reminder scan immediately. Confirmed `✅ Sent` in the backend log with no API errors.

**Outcome:** Accepted — confirmed sent server-side.

---

## 18. Commit to branch `EFAR'S_enhanced_features`

**Asked:** Commit all of this session's work to a branch named `EFAR'S_enhanced_features`.

**Response:** Investigated git state — the project has an outer wrapper repo treating `efar_final` as a submodule, and an inner repo (the real project) currently on branch `EFAR'S_Chatbot_logic` with no `EFAR'S_enhanced_features` branch yet. Identified the changed files and one stray untracked file (`frontend/nul`) to exclude. While inspecting an unexpectedly large `package-lock.json` diff to decide whether it belonged in the commit, the diff-viewing command was rejected/interrupted.

**Outcome:** **Not completed** — interrupted mid-investigation before the branch was created or anything committed. Still pending.

---

## 19. Clean up ai-logs and write this summary

**Asked:** Delete all existing raw `.jsonl` ai-logs and replace them with a single markdown session summary following a specific format, saved to `ai-logs/<tool-name>/`.

**Response:** Deleted the five existing `.jsonl` files in `Bhargavi Venkatesh/ai-logs/` and wrote this file to `Bhargavi Venkatesh/ai-logs/claude/2026-07-01-whatsapp-communication-hub.md`.

**Outcome:** In progress (this document).
