# Architecture Diagram

## Mermaid Source

```mermaid
graph TD
    subgraph Clients["Client Devices"]
        B["Browser\n(Director & Staff portals)"]
        W["WhatsApp\n(Paramedic / Driver / EMT)"]
    end

    subgraph FE["Frontend — Render (static site)"]
        R["React App (Vite build)\nJWT stored client-side, attached\nto every API request"]
    end

    subgraph BE["Backend — Render (web service)"]
        E["Express Server (Node.js)"]
        AUTH["Auth middleware\n(JWT verify on every\n/api & /debug route)"]
        BOT["WhatsApp Bot Handler\n(leave applications,\nschedule delivery,\nemergency broadcasts)"]
        IO["Socket.IO\n(live push:\nemergency:updated)"]
    end

    subgraph Data["Data Layer"]
        DB[("MongoDB Atlas\nusers, staff, shifts,\nleaverequests,\nemergencybroadcasts,\nsessions, sessionhistories, metas")]
    end

    subgraph Meta["Meta Platform"]
        WA["WhatsApp\nBusiness API"]
    end

    B -->|HTTPS| R
    R -->|"REST API calls\n(Authorization: Bearer <jwt>)"| E
    R -->|WebSocket| IO
    E --> AUTH
    AUTH --> DB
    E --> IO
    WA -->|"Webhook POST\n/webhook (public, no JWT)"| E
    E -->|"Send message\n(Graph API)"| WA
    WA <-->|Messages| W
    E --- BOT
    BOT --> DB
```

**Known gap (see `architecture.md`):** no file-storage service is wired up
yet for uploaded MC documents — a real deployment would add e.g. Cloudinary
or S3 between the WhatsApp Bot Handler and the Data Layer.

## Export Instructions

1. Open [https://mermaid.live](https://mermaid.live)
2. Paste the Mermaid source above into the editor
3. Click **Export → PNG**
4. Save the file as `architecture-diagram.png` in this folder (`design/`)
