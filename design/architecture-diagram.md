# Architecture Diagram

## Mermaid Source

```mermaid
graph TD
    subgraph Clients["Client Devices"]
        B["Browser\n(Director & Staff portals)"]
        W["WhatsApp\n(Paramedic / Driver / EMT)"]
    end

    subgraph FE["Frontend — Render (web service)"]
        R["React App (Vite build)\nserved by a Node wrapper (serve.mjs)\nJWT stored client-side, attached\nto every API request"]
    end

    subgraph BE["Backend — Render (web service)"]
        RT["Routes\n(one file per resource:\nauth, staff, leave, leaveType,\nshift, availability, emergency,\nrota, conflict, dashboard,\ndecision, search, schedule,\nsession, debug, health, webhook)"]
        MW["Auth + Authorization middleware\n(requireAuth: JWT verify on every\n/api & /debug route;\nrequireRole: director-only gate)"]
        CT["Controllers\n(HTTP layer, 1:1 with routes)"]
        SVC["Services\n(business logic — see architecture.md)"]
        BOT["WhatsApp Bot Handler\n(leave applications, availability,\nschedule delivery,\nemergency broadcasts)"]
        ROTA["Rota Engine\n(auto-generation, cell/slot edits,\nConstraint Validation Engine,\nweekend rest-day policy)"]
        CONF["Conflict Detection &\nResolution Engine\n(Shift + Roster scanners,\nSmart Recommendations,\nenterprise resolution workflow,\nSLA/priority/root-cause insight)"]
        IO["Socket.IO\n(live push:\nconflicts:updated, emergency:updated,\nleave:updated, schedule:updated,\navailability:updated)"]
    end

    subgraph AI["External AI"]
        LLM["OpenRouter\n(rota AI query,\nMC verification)"]
    end

    subgraph Data["Data Layer"]
        DB[("MongoDB Atlas\nusers, staff, shifts, leaverequests,\nleavetypes, availabilities,\nemergencybroadcasts, rosters,\nconflicts, conflicthistories,\ndecisionlogs, holidays,\nsessions, sessionhistories, metas")]
        FS[("Cloudinary\nMC document uploads")]
    end

    subgraph Meta["Meta Platform"]
        WA["WhatsApp\nBusiness API + Flows\n(encrypted calendar picker)"]
    end

    B -->|HTTPS| R
    R -->|"REST API calls\n(Authorization: Bearer <jwt>)"| RT
    R -->|WebSocket| IO
    RT --> MW
    MW --> CT
    CT --> SVC
    SVC --> ROTA
    SVC --> CONF
    SVC --> BOT
    SVC --> DB
    SVC -->|"optional, if\nOPENROUTER_API_KEY set"| LLM
    BOT -->|"MC document upload"| FS
    ROTA --> DB
    CONF --> DB
    CT --> IO
    WA -->|"Webhook POST /webhook\n(public, no JWT)"| RT
    WA -->|"Encrypted data-exchange\nPOST /webhook/flows (public)"| RT
    RT -->|"Send message (Graph API)"| WA
    WA <-->|Messages / Flow| W
```

## Export Instructions

1. Open [https://mermaid.live](https://mermaid.live)
2. Paste the Mermaid source above into the editor
3. Click **Export → PNG**
4. Save the file as `architecture-diagram.png` in this folder (`design/`)
