# AI Reflection

## Where AI added real value

**1. Root-causing the "John" identity bug (`ai log/2026-07-04-...`, item 1)**
Context: Logging in as `kumar.raj@efar.com.sg` showed the hardcoded name
"John". AI traced it to a `MOCK_STAFF` object that the real logged-in
`user` (which already carried the correct name from the backend) was never
threaded into, then replaced the mock everywhere — sidebar, top bar,
profile, leave tab, sign-out.
> Your reflection: I kept looking at the login code because I thought the issue was happening during authentication, but the real problem was a mock object that was still being used elsewhere in the application. I probably would have found it eventually, but it would have taken much longer because I was looking in the wrong place. AI was most valuable in diagnosing the actual source of the bug rather than writing the code. Once it found the MOCK_STAFF fallback, the code changes themselves were quite simple.

**2. Combined Driver + Paramedic monthly calendar (item 3)**
Context: You asked for one month-grid view showing every ambulance A1–A9
with its driver and paramedic crew per day. AI rewrote `DirectorMonthlyTab`
to fetch both rotas at once, pair slot *n* of each role as the crew of
AMB-0n, and kept the old editable "Role Grid" behind a toggle so editing,
CSV export, and publish still worked.
> Your reflection: I wanted a monthly calendar that showed both the driver and paramedic assigned to each ambulance, and AI understood what I wanted almost immediately. It implemented the pairing logic correctly based on the existing data model, where the driver and paramedic in the same slot formed a crew. I already had the logic planned out, but AI translated it into working code much faster than I could have done myself. I also liked that it kept the original editing view behind a toggle instead of replacing it completely, because it preserved the editing workflow while adding the new calendar view.

**3. Idempotent seed top-up instead of "seed only when empty" (item 4)**
Context: Rota slots showed "unassigned" because the DB only had 4 staff.
AI expanded the seed to 9 named paramedics + 9 named drivers + an EMT, and
changed seeding from run-once to an idempotent `$setOnInsert` upsert on
every server start — so existing edited records are never overwritten and
re-runs insert nothing.
> Your reflection: At first I only wanted the missing staff records to be added, but AI suggested making the seeding process idempotent. After understanding why, I realised it was a better solution because the server can be restarted multiple times without creating duplicate records or overwriting any manual edits that were already made. This made the application more reliable without changing the existing data.

---

## Where you rejected or significantly changed an AI suggestion

**1. The live-DB roster migration (item 4)**
AI ran a one-off migration against the *live* database to refresh already-
generated July rosters with the new names, preserving cell edits and publish
status, then deleted the temp scripts.
> Your reflection:Although AI generated the migration script, I did not blindly accept every suggestion. I reviewed what it was doing before running it because it was modifying live database records. I wanted to make sure it only updated the intended data and preserved existing edits, rather than trusting the script automatically.

**2. Scope AI drew around what it wouldn't change (item 1, notes)**
AI deliberately left station, emergency contact, and the paramedic
Dashboard's shift stats on placeholder/demo data because they weren't stored
in the DB or weren't in scope — even though they're visible in the UI.
> Your reflection: I agreed with leaving placeholder names only where real data did not exist, but I did not think fake data should remain for other parts of the interface. If the application cannot display real information, I think it is better to remove or hide those values instead of showing misleading placeholder data.

**3. The `kuamar.raj` vs `kumar.raj` correction (notes)**
You referred to an account that didn't exist; AI used the real
`kumar.raj@efar.com.sg` instead of failing or inventing one.
> Your reflection: I think AI made the right decision by correcting the obvious typo. It recognised what I intended instead of failing because of a small spelling mistake. For clear typing errors like this, I prefer AI to correct them automatically because it keeps the workflow smooth.

## Overall

> Your reflection:Throughout the project, I felt that I was still making the technical decisions while AI handled much of the implementation work. I decided what features I wanted, how they should behave, and whether a solution matched my expectations. While AI generated the code, I constantly reviewed the files it modified to ensure the changes were correct. If I noticed it changing something unnecessary or going in the wrong direction, I stopped it, reverted the changes if needed, and gave more specific instructions. I saw AI as a development partner rather than something I could blindly trust. It was very effective at speeding up implementation and debugging, but I was responsible for evaluating whether its solutions were appropriate for my project.
