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
        object  pattern            "recurring weekly template, nullable"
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
        string  leaveType          "Medical | Annual | Emergency | Unpaid"
        string  mcDocument         "placeholder text, no file storage"
        string  status             "pending | approved | rejected"
        date    submittedAt
        date    approvedAt
        date    rejectedAt
        string  reason
    }

    EMERGENCY_BROADCAST {
        string  id             UK
        string  date
        string  start
        string  end
        string  ambulance
        string  role               "eligibility filter"
        array   candidates     FK  "-> STAFF.id, many"
        array   responses          "embedded {staffId FK, status, sentAt, respondedAt}"
        string  status             "open | filled | expired"
        string  claimedBy      FK  "-> STAFF.id, nullable"
        date    createdAt
        date    filledAt
    }

    SESSION {
        string  phone          UK  "soft link -> STAFF.phone"
        int     step
        object  data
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

    USER              }o--|| STAFF  : "optionally linked to"
    STAFF             ||--o{ SHIFT  : "is assigned"
    STAFF             ||--o{ EMERGENCY_BROADCAST : "is a candidate for"
    LEAVE_REQUEST      }o..o| STAFF : "submitted by (soft link on phone)"
    SESSION            }o..o| STAFF : "belongs to (soft link on phone)"
    SESSION_HISTORY    }o..o| STAFF : "archived from (soft link on phone)"
```

## Export Instructions

1. Open [https://mermaid.live](https://mermaid.live)
2. Paste the Mermaid source above into the editor
3. Click **Export → PNG**
4. Save the file as `er-diagram.png` in this folder (`design/`)
