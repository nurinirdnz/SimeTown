<div align="center">

# SimeTown — Township Super-App

**One web app for an entire township: residents, shops, home-service companies, sponsors, guards,
couriers and the property developer, with one sign-in and one points balance.**

![Next.js 16](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15%2B-336791?logo=postgresql&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/tests-530%2B_cases-6e9f18?logo=vitest&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-GHCR-2496ed?logo=docker&logoColor=white)
![EN / BM](https://img.shields.io/badge/i18n-English_%2F_Bahasa_Malaysia-b31942)

Built for the **Sime Darby Property University Hackathon 2026** — *"Township of Tomorrow", People & Planet*.

[Live demo](https://simetown.onrender.com) · [Features by role](docs/FEATURES.md) · [Demo guide](docs/DEMO_TESTING.md) · [Architecture](docs/ARCHITECTURE.md) · [Security](docs/SECURITY.md) · [API](docs/API.md)

</div>

> **Student prototype.** Not an official Sime Darby Property product. Every resident, shop, sponsor,
> courier company and figure in the demo data is invented, and **no real money moves**.

---

## Why it exists

A modern township runs on a dozen disconnected tools: a visitor app at the gate, WhatsApp groups
for complaints, a paper logbook for parcels, a separate loyalty card at every shop, and nothing at
all for floods. SimeTown puts all of it behind **one sign-in, one points balance and one console**,
and ties it to a single rule:

> **Every point is backed before it is given.** There are two kinds:
>
> - **Cash-backed: no pool, no points.** Points from shop purchases and funded campaigns come out of
>   money a shop, a sponsor or the developer has already paid in. The reward float is reconciled
>   against them to the sen, and **PostgreSQL itself** refuses to overdraw a pool.
> - **Offer-backed: no pledge, no points.** Points for verified actions, such as a smart-bin
>   recycling session or a tracked Gerak trip, are backed by the discounts shops pledge that month,
>   not by cash. They never exceed the month's pledges, are spent only on Shop Offers, and are kept
>   outside the cash ledger.

## At a glance

| | |
| --- | --- |
| **9 roles** | Resident · Shop / home-service business · Sponsor · Gate guard · Guardhouse parcel staff · Courier (and courier-company manager) · Township staff · Township admin · SDP HQ admin |
| **17 modules** | Points & XP, Kitar (recycling), Gerak (active mobility), Lapor (reporting), Komuniti, Banjir (flood), Akses+ (accessibility), Tamu (visitors), Parcels & smart lockers, Courier platform, SimeTown Home (home services), Merchant, Shop Offers, Partner Hub, Insights, AI Assistant, Incidents |
| **88 screens** | Every role has its own shell, phone-first navigation and walkthroughs |
| **434 API operations** | One typed route table, generated OpenAPI spec, CI fails if the docs drift |
| **52 SQL migrations** | Plain parameterised SQL, no ORM; double-entry ledger with database-level guards |
| **530+ test cases** | 41 Vitest suites, run on in-process PGlite **and** a real PostgreSQL 16 in CI, including concurrency tests |
| **2 languages** | Full English / Bahasa Malaysia; a test fails the build if any UI string lacks a Malay entry |

---

## See it in action

*Real screens from the running app, using demo data. All nine roles are shown.*

### Residents

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/screenshots/points-wallet.jpg" alt="Points wallet split into cash-backed and offer-backed points"><br><b>Points &amp; XP</b><br>One balance, showing what backs each point: money already paid in, or discounts that shops pledged.</td>
    <td width="33%" valign="top"><img src="docs/screenshots/parcel-locker.jpg" alt="A parcel waiting in the home's locker door, with a one-time QR code and PIN"><br><b>Smart parcel lockers</b><br>A private door for each home, opened with a one-time QR code or PIN.</td>
    <td width="33%" valign="top"><img src="docs/screenshots/ai-assistant.jpg" alt="The Assistant proposing a visitor pass, with Yes, Change and No buttons"><br><b>Assistant</b><br>Turns a sentence into a visitor pass, but acts only after the resident taps <i>Yes</i>. Shown here in its rule-based mode, which needs no AI key.</td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/screenshots/flood-alert.jpg" alt="A flood warning with the safe route and the I'm safe and I need help buttons"><br><b>Banjir: flood alerts</b><br>The water level, the safe route, and one tap for <i>I'm safe</i> or <i>I need help</i>.</td>
    <td width="33%" valign="top"><img src="docs/screenshots/township-reports.jpg" alt="Reports around the township, with problems being handled and residents affected"><br><b>Lapor: problem reports</b><br>Reports of the same problem become one issue, and neighbours add <i>Me too</i>.</td>
    <td width="33%" valign="top"><img src="docs/screenshots/simple-mode.jpg" alt="Simple Mode with large buttons for Help, Visitors, Flood and My points"><br><b>Simple Mode</b><br>Big buttons, plain words and read-aloud, for residents who find most apps hard to use.</td>
  </tr>
</table>

### Shops, home services and sponsors

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/screenshots/shop-counter.jpg" alt="Shop counter with the reward pool, sales this week and the New sale form"><br><b>Shop</b><br>Enter a sale to give points. When a customer pays with points, they confirm on their own phone.</td>
    <td width="33%" valign="top"><img src="docs/screenshots/home-service-booking.jpg" alt="A new plumbing request with Accept and Decline buttons"><br><b>Home-service company</b><br>Accept a request with a visit time and send a registered worker. The address and phone number appear only after accepting.</td>
    <td width="33%" valign="top"><img src="docs/screenshots/sponsor-results.jpg" alt="Results of a finished sponsored campaign: where its budget went, and totals for the residents who took part"><br><b>Sponsor</b><br>See where every ringgit of a campaign went and what it achieved. Results are totals only, and stay hidden until at least 10 residents take part.</td>
  </tr>
</table>

### The gate, the guardhouse and couriers

<table>
  <tr>
    <td width="25%" valign="top"><img src="docs/screenshots/gate-log.jpg" alt="Gate log with masked ID numbers, vehicles and licence dates"><br><b>Gate guard</b><br>Scan passes and log walk-ins. ID numbers are masked in the log, and entries are deleted after 90 days.</td>
    <td width="25%" valign="top"><img src="docs/screenshots/guardhouse-register.jpg" alt="Guardhouse register with filters and a parcel that has waited 16 days"><br><b>Guardhouse staff</b><br>Every parcel held, how long it has waited, and which homes to call.</td>
    <td width="25%" valign="top"><img src="docs/screenshots/courier-delivery.jpg" alt="A verified shipment with the recipient masked and an Open the door button"><br><b>Courier</b><br>Scan a label. The door opens only after the shipment is verified, and the recipient stays masked.</td>
    <td width="25%" valign="top"><img src="docs/screenshots/courier-manager.jpg" alt="A courier company manager's list of couriers with Reconfirm, Suspend and Remove"><br><b>Courier-company manager</b><br>Add, suspend and reconfirm their own couriers, without waiting for the township office.</td>
  </tr>
</table>

### Township staff, admins and HQ

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/staff-reports.jpg" alt="Lapor console with open reports, late reports and duplicates avoided"><br><b>Township staff: Lapor</b><br>Reports with their urgency and how many residents are affected, plus late reports and time to fix.</td>
    <td width="50%" valign="top"><img src="docs/screenshots/insights.jpg" alt="Insights dashboard with active homes, recycling, shop sales, points given and a 14-day activity chart"><br><b>Township admin: Insights</b><br>The last 30 days at a glance. Figures are group totals, never one person's.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/reward-float.jpg" alt="Float check showing that the float holds exactly what it owes"><br><b>Township admin: Reward float</b><br>The money held must equal everything owed, to the sen. If it ever does not, points pause by themselves.</td>
    <td width="50%" valign="top"><img src="docs/screenshots/hq-rules.jpg" alt="Programme rules: points per ringgit, limits and expiry"><br><b>SDP HQ admin: Rules</b><br>Earning, spending and expiry rules. Only HQ can change them, and every change is logged.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/audit-trail.jpg" alt="Audit trail listing who did what and when, with the details in plain words"><br><b>Admins: Audit trail</b><br>Who did what, when and why, in plain words. Entries cannot be edited.</td>
    <td width="50%" valign="top"><img src="docs/screenshots/flood-events.jpg" alt="Past flood events with their peak, warning lead time, people warned and review"><br><b>Staff: Past flood events</b><br>How early each warning went out, how many people it reached, and whether it was a real flood.</td>
  </tr>
</table>

**Township staff and admin, flood agent: a person decides when the evidence is thin.** On the left, only the drain sensors show
a warning, so the agent drafts a message and waits for an officer. On the right, the sensors and a
CCTV reading agree, so the warning went out at once.

<img src="docs/screenshots/flood-agent.jpg" alt="Flood dashboard: one zone waiting for an officer to confirm a one-signal draft, and another where two signals agree" width="100%">

---

## Engineering highlights

**A money-grade ledger in the database.** Every cash-backed point movement is a double-entry transaction
(`src/server/modules/ledger`). A `CHECK (balance >= 0)` makes overdrawing a pool impossible, a
deferred constraint trigger rejects any transaction that does not sum to zero at commit, and an
immutability trigger blocks `UPDATE`/`DELETE` on posted entries. A daily float check pauses
point movements if anything disagrees, and balance corrections need **two different admins**.
Offer-backed points sit outside this ledger (`src/server/modules/offers`): row locks keep them within
the month's pledges, and a `CHECK` stops a shop's pledge being overspent.

**One router, declared once.** Each endpoint declares its auth mode (public, session + roles,
cron token, sensor token or signed device), its zod schemas and its rate limit. A single catch-all
route hands every request to `src/server/http/router.ts`, which enforces all of it, maps Postgres
errors to clean API errors, and generates [docs/API.md](docs/API.md) and `openapi.json`.

**Security built in, not bolted on.**
- Salted scrypt passwords and SHA-256-hashed session tokens in `__Host-` cookies.
- Role-based idle timeouts: 15 min for staff, 30 min for others, none for guards on shift, a 12 h cap for everyone.
- An email alert whenever a password changes, with a link to reset it if the change was not the owner's.
- A per-request CSP nonce with `strict-dynamic`, and a same-origin check on every write.
- AES-256-GCM encryption for visitors' ID numbers, and HMAC-signed records from recycling machines and locker gateways.
- OpenID Connect (PKCE, RS256) sign-in for courier companies.
- Two-person approval for risky actions, an audit trail, PDPA data export and deletion, and scheduled retention deletes.

**An AI agent that cannot go rogue.** The resident Assistant (Anthropic or OpenAI, via plain
`fetch`) uses 9 tools over the resident's own data and checked township facts. It cites
sources, takes actions such as creating a visitor pass **only after the resident confirms**, can
never decide a flood alert, and falls back to deterministic rules when the AI is off, slow or over
its daily limit.

**Flood alerts with a second opinion.** The Banjir agent fuses water-level sensors, CCTV readings
(pluggable: your own CNN endpoint → hosted vision model → labelled test set), rain gauges and
resident reports. An alert goes out at once only when **two independent signals agree**. With one
signal, a draft waits for a duty officer. A warning sent on one signal shows residents an amber
*Unconfirmed warning* until a second signal agrees or a different staff member confirms it. The one
exception is for safety: a one-signal *danger* draft that nobody answers within 3 minutes is sent if
the water is still rising.

**Hardware-ready, vendor-neutral.** Smart lockers, recycling kiosks and flood sensors run on
built-in simulators that use the **same signed contracts** real devices would. Nothing is mocked
in the business logic.

**Inclusive by default.**
- *Simple Mode* (four big buttons and step-by-step forms), an independent *Accessible view*, and read-aloud.
- Flash-and-vibrate alerts, carer links, and a priority help list for floods.
- 19 animated "See how it works" walkthroughs that respect `prefers-reduced-motion`.
- Layout-matched skeletons that show after 150 ms and stay at least 600 ms.

**Runs anywhere.**
- `npm run db:setup` works with zero installs, using in-process PostgreSQL (PGlite).
- For production: a multi-stage Docker image (non-root, health-checked), `docker compose` with PostgreSQL 16, and CI/CD that publishes to GHCR.
- Optional Upstash Redis for rate limits and the session cache, with automatic fallback to Postgres. Money never touches Redis.

---

## What each role can do

A short summary. **Every screen, tab and action is listed in [docs/FEATURES.md](docs/FEATURES.md).**

| Role | Highlights |
| --- | --- |
| **Resident** | Live *Today* card. Points & XP wallet with a member QR, badges and a street league. Recycle at smart kiosks, or book a home collection. GPS-tracked walking and cycling loops. Report problems with a photo and add *Me too* to existing ones. Neighbourhood events, help and lending. Flood status with *I'm safe / I need help*. Akses+ access needs and carers. Visitor passes. Private locker door and guardhouse parcels. Book vetted plumbers and air-con companies. Bilingual AI Assistant. |
| **Shop** | Counter: give points, accept points (the customer confirms on their own phone), apply a Shop Offer. Offers with budgets, days and hours. Sales with refunds. Weekly statements. Akses-friendly badge. |
| **Home-service company** | Booking inbox. Accept with a visit time and assign a registered worker, which issues an automatic gate pass. Mark arrived and done, then the resident confirms and reviews. Choose trades, with a licence check for licensed work. Manage workers. |
| **Sponsor** | Tier card with benefits and allowance. Funded campaigns with a budget split. Results shown only as grouped totals once a minimum group size is reached. |
| **Gate guard** | Scan visitor passes. Record visitor details (ID, transport, licence expiry, reason). Walk-ins with *Expected / Not expected / Call me*. SOS calls, patrol rounds, flood help tasks, and accessibility fixes for their team. |
| **Guardhouse staff** | Parcel counter: log parcels with a photo, confirm courier drop-offs, hand over against a one-time code. A searchable register with each parcel's history, call-due list and notes. |
| **Courier / manager** | Scan a label and the courier company confirms the shipment. The recipient is matched and masked. A private locker door opens, with a fallback to the guardhouse. Managers add, suspend and reconfirm their own couriers. Couriers can also sign in through their company's own sign-in (OIDC). |
| **Township staff** | Insights, the Lapor queue, the incident case board with deadlines, the parcel operations centre, the flood agent queue and sensors, kiosks, loops, recycling collections, access places, Komuniti moderation, campaigns, and resident verification. |
| **Township admin** | Everything staff do, plus approving shops, licences and courier companies, float checks, settlements and two-person corrections, the locker policy, case assignment, and the audit trail. |
| **SDP HQ admin** | Every township, plus programme rules, sponsor tier payments, and creating admin and sponsor accounts. |

---

## Quick start (5 minutes)

You need **Node.js 22.23.4+ (or 24.22.1+)**. Nothing else: the default database is an in-process
PostgreSQL (PGlite).

```bash
git clone https://github.com/nurinirdnz/SimeTown.git
cd SimeTown
npm install
cp .env.example .env          # the defaults work as they are
npm run db:setup              # creates the tables and the demo township
npm run dev                   # open http://localhost:3000
```

`db:setup` prints the demo accounts and **the password it generated for them**. To choose the
password yourself, set `SEED_DEMO_PASSWORD` in `.env` (10+ characters) before running it.

- Open the app at exactly `APP_URL` (`http://localhost:3000`, not `127.0.0.1`). Other origins are refused on purpose.
- With PGlite, stop `npm run dev` before running `db:*` or `job` scripts (only one process can open it).
- To start again from nothing, delete the `.data` folder and run `npm run db:setup`.
- For a shared demo, set `DATABASE_URL=postgres://…` (PostgreSQL 15+) or use Docker: see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Optional switches in `.env`:

| Setting | What it turns on |
| --- | --- |
| `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` | The hosted AI Assistant and photo and report classification |
| `SMTP_*` | Real emails: welcome, password reset, password changed, parcel and visitor notices. If your host blocks ports 465 and 587, as Render's free plan does, use a mail provider on port 2525 |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | Redis rate limits and the session cache |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | A Google basemap for Gerak, instead of the built-in township map |
| `FLOOD_MODEL_URL` | Your own CCTV water-level model |

---

## Demo accounts

Every account uses the **same password** printed by `db:setup` (or your `SEED_DEMO_PASSWORD`).
Every email ends in **`@demo.kita.test`**. On the [live demo](https://simetown.onrender.com/login), the
sign-in page has a **Try the demo** box: choose a role to fill in its account, then press Sign in.

| Role | Sign in as | Who / what you'll see |
| --- | --- | --- |
| Resident (main demo) | `aisyah` | Aisyah Rahman, owner of No. 1 Jalan Metafasa U16/171 (Elmina Valley 1). Every resident feature has data |
| Resident | `daniel` | Daniel Tan, a neighbour: a walk-in visitor is waiting at the gate for his answer |
| Resident (Simple Mode) | `zainab` | Zainab Yusof: Simple Mode, on the flood priority help list, with Mei Ling as her carer |
| Resident (carer) | `meiling` | Lim Mei Ling: cares for Zainab in Akses+ |
| Residents (neighbours) | `priya`, `hafiz`, `siti`, `arjun`, `karyan` | Neighbours with reports, *Me too*s, parcels and Komuniti posts |
| Residents (Elmina West) | `izzah`, `rajesh` | Flat owners in Pangsapuri Harmoni Elmina, served by Locker C |
| Resident (tenant, pending) | `imran` | Imran Hakim: a tenant of Aisyah's home, waiting for her to confirm him |
| Resident (not yet confirmed) | `grace` | Grace Chong: waiting for the township office, and asked to add a phone number |
| Shop | `kafe`, `kedai` | Kafe Seri Pagi and Kedai Runcit Mesra: counter, Shop Offers, sales, statements |
| Shop (not approved) | `bengkel` | Bengkel Basikal Roda: the "waiting for approval" state |
| Home services | `plumber` | Elmina Plumbing Co. (workers Ahmad and Lim), with an electrical licence check waiting |
| Home services | `aircon` | Sejuk Aircon Services |
| Shop **and** home services | `kemas` | Kemas Home Care: both menus on one business account |
| Sponsor | `sponsor` | Solar Cerah: Green Champion tier, campaigns and grouped results |
| Gate guard | `guard` | Azman Shah: visitor passes, walk-ins, SOS, patrol, flood duty |
| Guardhouse staff | `guardhouse` | Nur Aina: guardhouse parcel counter and register |
| Courier (J&T, simulated) | `courier`, `hairul` | Faizal Rahman and Hairul Azman: barcode-checked locker deliveries |
| Courier (Ninja Van, simulated) | `nurul` | Nurul Ain: medium-assurance shipments, company outage fallback |
| Courier (Pos Laju) | `poslaju` | Rahim Osman: a township-approved courier for every locker bank |
| Courier (suspended) | `courier2` | Ahmad Zaki: suspended by Ninja Van, cannot deliver |
| Courier-company manager | `jnt-manager`, `ninjavan-manager` | Kavitha Raman (J&T) and Tan Wei Ming (Ninja Van): manage their own couriers |
| Courier via company sign-in | staff no. `SPX-3001` | Lim Wei Jie, Shopee Express: *Sign in with your courier company* on the sign-in page (`SPX-3002` is refused by the company) |
| Township staff | `staff`, `staff2` | Ravi Kumar and Mei Chen: work cases, hand them between each other |
| Township admin | `admin`, `admin2` | Nurul Huda and Jason Lee: approvals, money and the second-approver flows |
| SDP HQ admin | `hq` | Farah Aziz: every township and the programme rules |

➡️ **A guided 30-minute demo script, and what to try with each account, is in
[docs/DEMO_TESTING.md](docs/DEMO_TESTING.md).**

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (phone-first PWA-style UI)"]
    R[Resident] & B[Shop / Services] & S[Sponsor] & G[Guard / Guardhouse] & C[Courier] & O[SDP console]
  end
  Browser -->|"/api/v1/* (same-origin, CSP nonce)"| Router
  subgraph Next["Next.js 16 server"]
    Router["Typed router<br/>auth · roles · zod · rate limits"] --> Modules["23 feature modules<br/>routes.ts + service.ts"]
    Modules --> Ledger["Double-entry ledger"]
    Jobs["12 scheduled jobs<br/>float check · settle · lockers · flood agent · emails · cleanup"]
  end
  Modules & Ledger & Jobs --> PG[(PostgreSQL 15+ / PGlite)]
  Router -.optional.-> Redis[(Upstash Redis<br/>rate limits, session cache)]
  Modules -.optional.-> AI[Anthropic / OpenAI]
  Jobs -.optional.-> SMTP[SMTP outbox]
  Devices["Lockers · kiosks · flood sensors<br/>(HMAC-signed)"] -->|/ingest| Router
  IdP["Courier company IdP<br/>(OIDC + PKCE)"] <--> Router
```

```
src/
  app/                 88 screens (App Router) + one API entry point (api/v1/[...path])
    app/ merchant/ sponsor/ guard/ guardhouse/ courier/ console/   one area per role
  components/ui/       the design system: buttons, fields, dialogs, tables, charts, skeletons
  components/features/ shared feature pieces, walkthroughs, maps, scanners
  server/              the backend; never imports from app/ or components/
    http/              router, OpenAPI, uploads, pagination
    modules/<feature>/ routes.ts (who may call what) + service.ts (rules and SQL)
    db/migrations/     52 SQL migrations
  shared/              domain words both sides use: roles, categories, session rules
scripts/               migrate, seed, bootstrap, jobs, API docs, i18n audit
tests/                 41 suites: one test per business rule, API, concurrency, i18n
docs/                  architecture, business rules, security, deployment, API, demo guide
```

To follow one feature end to end, open `src/server/modules/<feature>/routes.ts`, then its
`service.ts`, then the screen under `src/app`.

---

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | The full test suite on in-process PostgreSQL |
| `TEST_DATABASE_URL=postgres://… npm test` | The same tests on a real server (this **empties that database**) |
| `npm run check` | Lint + type-check + tests |
| `npm run db:migrate` / `db:seed` / `db:setup` | Apply migrations / load the demo township (refused in production) / both |
| `npm run bootstrap -- <file.json>` | Set up a real township: zones, homes and the first admin's invitation (see `docs/bootstrap.example.json`) |
| `npm run job -- <name>` | Run a job once: `expire-points`, `float-check`, `settle`, `cleanup`, `flood-agent`, `parcel-reminders`, `lockers`, `couriers`, `incidents`, `access`, `recycling`, `emails` |
| `npm run docs:api` | Regenerate `docs/API.md` and `docs/openapi.json` |
| `npm run i18n:audit` | List any interface text without a Malay translation |

---

## Documentation

| Doc | What's inside |
| --- | --- |
| [FEATURES.md](docs/FEATURES.md) | Every feature, screen and action, role by role |
| [DEMO_TESTING.md](docs/DEMO_TESTING.md) | Demo accounts, a guided demo script and flows that cross accounts |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Design decisions, database, ledger, lockers, incidents, design and motion systems |
| [BUSINESS_RULES.md](docs/BUSINESS_RULES.md) | Each business rule, where it is enforced and which test proves it |
| [SECURITY.md](docs/SECURITY.md) | Threats, controls and known limits |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Environments, Docker, Cloudflare, scheduled jobs, hardware contracts |
| [API.md](docs/API.md) | All 434 operations (also served at `/api/v1/openapi.json`) |
| [NOTIFICATIONS.md](docs/NOTIFICATIONS.md) · [EMAIL_DESIGN.md](docs/EMAIL_DESIGN.md) · [LANGUAGES.md](docs/LANGUAGES.md) | Notifications and deep links, transactional email, English/Malay |
| [RISK_REGISTER.md](docs/RISK_REGISTER.md) | Courier-platform risks and mitigations |
| [CONSOLE_UI_HANDOVER.md](docs/CONSOLE_UI_HANDOVER.md) | UI, motion and skeleton standards |
| [CONTRIBUTIONS.md](docs/CONTRIBUTIONS.md) | Nurin Irdina's contributions, from the git history |

---

## Honest status

- **Simulated, and labelled so in the app:**
  - Money (deposits and settlements are ledger entries recorded by an admin).
  - The courier companies J&T Express, Ninja Van and Shopee Express, and their tracking numbers.
  - Smart-locker hardware, the recycling-machine sensors, and the flood sensors, CCTV and rain gauge.
  - SMS. Gerak route playback in test mode.
- **Previews:** home warranty and defect records, resale and rental listings.
- **Archived for now, with restore kits:** guided parking, Jimat energy bills and solar sites, and greener building materials ([docs/archive/](docs/archive/)).
- **Hosted demo:** runs at [simetown.onrender.com](https://simetown.onrender.com), with Render for the app, Supabase for PostgreSQL and Brevo for email.
  - On a free plan the site sleeps when idle, so the first visit can take about a minute.
  - A daily GitHub Action calls the Supabase project API and the app's readiness check, to help stop the database pausing. It needs two repository secrets ([DEPLOYMENT.md](docs/DEPLOYMENT.md#keeping-a-free-hosted-demo-awake)).
  - The repo includes no scheduler for the other background jobs, so parcel and visitor emails and reminders only go out where one is set up.
- **Not yet done:**
  - No independent penetration test. We ran our own scripted attack test in December 2026 and fixed what it found ([SECURITY.md › What we tested ourselves](docs/SECURITY.md#what-we-tested-ourselves)).
  - No load test on the hosted setup. On one laptop with the built-in test database, 200 simultaneous users caused no errors (about 160 requests a second; half the answers within 0.7 s, 95% within 2.7 s).
  - No testing on real phones. Every role's main pages were checked at two phone sizes in Chrome only, not in Safari.
  - Rates such as 1 point per RM1 are the proposal's assumptions.
  - See [SECURITY.md › Known limits](docs/SECURITY.md#known-limits).

---

## Team

Built by a student team for the Sime Darby Property University Hackathon 2026:

- **Nurin Irdina** — [@nurinirdnz](https://github.com/nurinirdnz) · [contributions](docs/CONTRIBUTIONS.md)
- **Nur Amira Izreena Azlan** — [@AmiraIzreena](https://github.com/AmiraIzreena)
- **Syafiqah Wahidah** — [@syafiqahwahidah](https://github.com/syafiqahwahidah)
- **Isabela Nur Sofea** — [@isabelanursofea](https://github.com/isabelanursofea)
- **Christiano Claudio Christopher** — [@CTeno24](https://github.com/CTeno24)
