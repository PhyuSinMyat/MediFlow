# ER Diagram

Reflects the actual MongoDB collections in `backend/src/models/`, documented
in full in `design/Bhargavi Venkatesh/database-schema.md`. Mongo has no
enforced foreign keys — relationships below are application-level links via
each document's human-readable `id`/`phone` field, not Mongo's internal
`_id`.

## Mermaid Source

```mermaid
erDiagram
    USER {
        string  email          UK
        string  passwordHash
        string  name
        string  portal             "director | staff"
        string  role               "Paramedic | Driver | EMT | null"
        string  staffId        FK  "-> STAFF.id, nullable"
    }

    STAFF {
        string  id             UK  "e.g. S-001"
        string  name
        string  phone              "indexed"
        string  role               "Paramedic | Driver | EMT"
        string  emergencyContact   "optional, default empty"
        object  pattern            "recurring weekly template, nullable"
        string  employmentType     "full-time | part-time, indexed"
        string  status             "onboarding | active | offboarding | terminated, indexed"
        date    hireDate           "server-set on creation"
        date    endDate            "planned/actual last working day, nullable"
        string  statusReason       "why the last status change happened, nullable"
        date    deletedAt          "soft delete, indexed — independent of status"
    }

    SHIFT {
        string  id             UK
        string  staffId        FK  "-> STAFF.id"
        string  date               "YYYY-MM-DD"
        string  start
        string  end
        string  ambulance
        string  status             "scheduled"
        bool    released
        bool    reminderSent
    }

    LEAVE_REQUEST {
        string  id             UK
        string  phone              "soft link -> STAFF.phone"
        string  fullName
        string  role
        string  leaveDates
        string  ambulance
        string  leaveType          "plain string snapshot, not FK -> LEAVE_TYPE"
        string  mcDocument         "Cloudinary URL, or placeholder if upload failed"
        object  mcVerification     "{status: verified|flagged|unverified|not-applicable, reason}"
        string  status             "pending | approved | rejected"
        string  coverageStatus     "not_applicable | pending | arranged"
        date    submittedAt
        date    approvedAt
        date    rejectedAt
        date    coverageArrangedAt
        string  reason
        bool    archived           "soft delete, indexed"
        date    archivedAt
    }

    EMERGENCY_BROADCAST {
        string  id             UK
        string  date
        string  start
        string  end
        string  ambulance
        string  role               "eligibility filter"
        array   candidates     FK  "-> STAFF.id, many, indexed"
        array   responses          "embedded {staffId FK, status, sentAt, respondedAt}"
        string  status             "open | filled | expired"
        string  claimedBy      FK  "-> STAFF.id, nullable"
        date    createdAt
        date    filledAt
        int     rosterYear         "soft link -> ROSTER, set only when this broadcast"
        int     rosterMonth        "came from an Understaffed Crew 'Broadcast Shift'"
        string  rosterRole         "resolution, so accepting it can write the winner"
        string  rosterSlot         "straight into that exact Roster slot"
    }

    SESSION {
        string  phone          UK  "soft link -> STAFF.phone"
        int     step
        object  data
        string  flow               "leave | availability"
    }

    SESSION_HISTORY {
        string  phone              "soft link -> STAFF.phone"
        int     step
        object  data
        date    endedAt
        string  reason             "completed | expired | rejected"
    }

    META {
        string  key            UK  "e.g. lastAutoReleaseWeekStart"
        object  value
    }

    AVAILABILITY {
        string  id             UK
        string  staffId        FK  "-> STAFF.id, indexed"
        string  phone              "soft link -> STAFF.phone, indexed"
        string  fullName
        string  role
        array   dates              "fully-expanded YYYY-MM-DD strings"
        string  status             "pending | approved | rejected, indexed"
        date    submittedAt
        date    decidedAt
        string  decidedBy
        string  reason             "rejection reason"
    }

    CONFLICT {
        string  id             UK
        string  type               "Double Booking | Overtime Breach | Understaffed Crew | Missing Staff"
        string  staff              "a staff name, or a unit label e.g. 'AMB-04 crew'"
        string  ambulance          "AMB-0N, where the conflict has one"
        string  shift1
        string  shift2
        string  date
        string  severity           "High | Medium | Low"
        string  status             "open | resolved, indexed"
        string  resolutionAction   "auto_resolve | assign_replacement | swap_staff | ..."
        string  resolvedBy
        date    detectedAt
        date    resolvedAt
        object  meta               "pointer back into the Roster/Shift record this came from"
    }

    CONFLICT_HISTORY {
        string  conflictId     FK  "-> CONFLICT.id, indexed"
        string  type
        string  staff
        date    detectedAt
        date    resolvedAt
        string  resolvedBy
        string  originalAssignment
        string  newAssignment
        string  actionTaken
        number  readinessBefore    "nullable"
        number  readinessAfter     "nullable"
        number  relatedConflictsBefore "nullable"
        number  relatedConflictsAfter  "nullable"
    }

    DECISION_LOG {
        string  id             UK
        string  decisionType       "leave_approved | conflict_resolved | schedule_published | ..."
        string  decidedBy
        string  decidedByRole      "Operations Director | Staff | System"
        date    timestamp          "indexed"
        string  affectedEmployee
        string  staffType          "Driver | Paramedic, nullable"
        string  affectedAmbulance
        string  reason
        string  operationalImpact  "Low | Medium | High | null"
        string  status             "real outcome label, e.g. Approved | Resolved"
        object  before
        object  after
        string  sourceType         "polymorphic soft link -> LeaveRequest | Conflict | Roster | EmergencyBroadcast | Availability | Staff"
        string  sourceId
    }

    HOLIDAY {
        int     year            UK  "indexed"
        string  source              "api | fallback"
        array   holidays            "embedded {date, name}"
        date    fetchedAt
    }

    LEAVE_TYPE {
        string  id             UK
        string  name           UK
        string  description
        number  maxDays            "nullable = unlimited/not tracked"
        bool    requiresDocument
        string  releaseStatus      "Draft | Released"
        string  enabledStatus      "Enabled | Disabled"
        date    deletedAt          "soft delete"
    }

    ROSTER {
        int     year
        int     month
        string  role               "Driver | Paramedic | ..."
        array   roster             "one row per day, {date, day, WOY, D1..D9}"
        object  summary
        object  slotMap             "{D1: {staffId, name}, ...} soft-links into STAFF, unstructured"
        string  status             "draft | published"
        date    publishedAt
        string  publishedBy
        object  publishedSnapshot   "nullable"
        string  generatedBy
        date    generatedAt
    }

    USER              }o--|| STAFF  : "optionally linked to"
    STAFF             ||--o{ SHIFT  : "is assigned"
    STAFF             }o--o{ EMERGENCY_BROADCAST : "is a candidate for (many-to-many)"
    LEAVE_REQUEST      }o..o| STAFF : "submitted by (soft link on phone)"
    SESSION            }o..o| STAFF : "belongs to (soft link on phone)"
    SESSION_HISTORY    }o..o| STAFF : "archived from (soft link on phone)"
    AVAILABILITY       }o..o| STAFF : "submitted by (soft link on staffId AND phone)"
    CONFLICT_HISTORY   }o--|| CONFLICT : "permanent record of"
    EMERGENCY_BROADCAST}o..o| ROSTER : "writes an accepted winner into (soft link, only when Broadcast-Shift-originated)"
```

`LEAVE_TYPE` is deliberately **not** linked to `LEAVE_REQUEST` — a `LeaveRequest.leaveType` is a plain string snapshot of the type's name at submission time, never a live reference back to `LEAVE_TYPE.id`, so a type later renamed or deleted doesn't retroactively change any existing request (see `LeaveType.js`'s own header comment).

`DECISION_LOG.sourceType`/`sourceId` is a polymorphic soft link (not drawn as a relationship line above, since Mermaid ER diagrams can't express "FK into one of six different collections depending on a sibling field") — it points into whichever of `LEAVE_REQUEST`, `CONFLICT`, `ROSTER`, `EMERGENCY_BROADCAST`, `AVAILABILITY`, or `STAFF` the `sourceType` string names.

## Export Instructions

`er-diagram.png` in this folder is exported from the Mermaid source above —
regenerate it after any change to that source, via either:

**Mermaid CLI** (what generated the current PNG):
```bash
npx -y @mermaid-js/mermaid-cli -i er-diagram.mmd -o er-diagram.png -b white --scale 4 -w 2400
```
(copy the Mermaid source above into `er-diagram.mmd` first, minus the ` ```mermaid ` fences)

`--scale 4 -w 2400` matters, not just cosmetic: with 15 entities on one
diagram, mermaid-cli's default render comes out around 1568px wide —
legible zoomed out, but blurry/illegible the moment you zoom into a single
entity (this is exactly the bug that shipped once already — don't drop
back to the default scale when regenerating).

**Or manually:**
1. Open [https://mermaid.live](https://mermaid.live)
2. Paste the Mermaid source above into the editor
3. Click **Export → PNG** (mermaid.live's own export is high-resolution by default, unlike the CLI's default)
4. Save the file as `er-diagram.png` in this folder (`design/`)
