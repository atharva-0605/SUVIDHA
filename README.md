<div align="center">

# SUVIDHA — Shared Industrial Intelligence Platform for MSMEs

*Smarter Factories. Stronger MSMEs.*

An AI-powered, multi-tenant industrial workspace unifying shop-floor knowledge preservation, shared machine capacity, and electricity sustainability insights for Indian manufacturing MSMEs.

![React](https://img.shields.io/badge/React-18.3-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express%204-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Google%20Gemini](https://img.shields.io/badge/Google%20Gemini-Flash%20Lite-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon%20%2B%20pgvector-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6.19-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![Status](https://img.shields.io/badge/Status-Academic%20Portfolio%20Prototype-0EA5E9?style=for-the-badge)

**[GitHub Repository](https://github.com/atharva-0605/SUVIDHA)** • **[Interactive Architecture](architecture.html)**

*No public deployment or demo video URL is currently published; SUVIDHA runs locally with Neon PostgreSQL (`pgvector`) and a Google Gemini API key.*

</div>

---

## About

Small and medium manufacturing enterprises (MSMEs) in India routinely contend with three connected operational challenges:

- **Loss of experienced workers' practical knowledge** — Critical machine setup, troubleshooting, and safety know-how often stays unspoken on the shop floor, leaving newer operators exposed to downtime and rework when senior technicians retire or rotate.
- **Underutilized manufacturing capacity** — Expensive CNC and fabrication machines sit idle between shifts while neighboring units turn away urgent jobs or overpay for ad-hoc outsourcing.
- **Rising energy costs and reporting pressure** — Factory teams struggle to connect monthly electricity bills, power-factor penalties, machine run-hours, and export carbon expectations (such as EU CBAM buyer requests) into clear, actionable records.

**SUVIDHA** addresses these challenges inside one factory-isolated, role-based workspace combining three integrated modules: **AI Knowledge Hub**, **Capacity Marketplace**, and **Sustainability Advisor**.

> **Scope Notice:** SUVIDHA is a non-commercial academic engineering portfolio prototype. AI outputs require human review, marketplace escrow payments are simulated, energy and Scope 2 figures include clearly labeled estimates, and government scheme/CBAM outputs are informational guidance rather than certified compliance or official verification.

---

## Key Features

### AI Knowledge Hub
- **Multilingual Knowledge Capture** — Accepts typed notes, microphone recordings, and audio uploads in English, Hindi, and Marathi with server-side PCM/RMS silence preflight validation (`HTTP 422` before spending Gemini quota).
- **Structured Machine Procedure Generation** — Uses Gemini to transcribe, translate, and extract title, machine, purpose, prerequisites, PPE, tools, ordered steps, safety warnings, troubleshooting notes, and missing-information flags without inventing specifications.
- **Senior Review, Approval & Versioning** — Manages `draft → verified / rejected` lifecycles, preserves original source transcripts alongside English translations, tracks version history, and allows retryable embedding generation without losing procedure records.
- **Hybrid Semantic & Keyword Retrieval** — Combines `pgvector` cosine similarity (`3072`-dimensional vectors) with PostgreSQL full-text search (`ts_rank_cd`, `simple` config) scoped strictly to the authenticated factory's approved procedures, with a factory-scoped TF-IDF extractive fallback if embeddings or Gemini are unavailable.
- **Grounded AI Assistance** — Responds in simple English, Hindi, or Marathi exclusively from retrieved approved procedures, displaying clickable procedure-grouped citations, exact step references, safety precautions, and explicit refusals when evidence is insufficient.
- **Photo-Based Troubleshooting** — Supports camera capture and image upload inspection grounded in approved factory procedures, surfacing visible observations, uncertainty notes, and safety concerns.
- **Machine Sound Check** — Extracts Web Audio spectral/energy features in the browser to compare inspection audio against Senior-recorded machine baselines; results are labeled as acoustic deviation indicators, not confirmed mechanical faults.
- **Operator Training & Quizzes** — Dedicated Operator **Training & Quiz** tab featuring approved procedure instructions, safety checklists, AI-generated grounded MCQs, graded explanations, and persisted attempt history (with read-only Senior oversight).
- **Knowledge Requests** — Lets Operators request missing procedures and lets Seniors track, resolve, and link requests to newly approved SOPs.

### Capacity Marketplace
- **Machine Listings & Availability** — Seniors create, edit, publish, and manage machine slots; listings become discoverable across factories only when explicitly published (`isPublished = true`).
- **Quotation & Booking Workflow** — Calculates quotes from actual listing hourly rates, machine power ratings, and requested duration while preventing overlapping slot reservations.
- **Job Lifecycle & Milestone Tracking** — Persists controlled transitions across `Requested → Accepted → In Progress → Completed → Payment Released` (and `Cancelled`), scoped strictly to booking participants.
- **Simulated Escrow & Payment Release** — Models `unfunded → held → released` escrow states explicitly flagged as simulated (`isSimulated = true`) with no real payment gateway integrated.
- **Job Reviews & History** — Captures ratings and feedback strictly from completed jobs.
- **Role-Based Permissions** — Keeps Operator marketplace access read-only at the catalog level while protecting bookings, pricing, and job records for Senior accounts.

### Sustainability Advisor
- **Electricity Bill Extraction & Confirmation** — Parses uploaded DISCOM bill images and PDFs with Gemini into reviewable draft fields alongside manual entry, with duplicate-bill detection and explicit Senior confirmation before persistence.
- **Energy Consumption & Cost Tracking** — Tracks confirmed kWh consumption, billed demand (kVA), power factor, PF penalties, and effective tariff records separately from estimated job energy.
- **Indicative Scope 2 & Job-Level Emissions** — Calculates Scope 2 emissions from confirmed monthly bills and displays clearly labeled estimated job-level energy/emissions using the configured CEA baseline grid factor (`0.716 kg CO₂/kWh`).
- **Indicative ESG Assessments** — Computes and snapshots weighted internal indicators from confirmed power factor, job-to-bill utilization, and emissions (displaying `N/A` whenever required inputs are missing).
- **What-If Energy Savings Calculator** — Estimates potential monthly savings from reducing peak demand, improving power factor, and shifting load to off-peak hours using transparent tariff assumptions (disabled until baseline data exists).
- **Rule-Based Government Schemes Matching** — Matches persisted factory profile fields against a local reference catalog of MSME energy, certification, and credit schemes with official portal links and missing-criteria prompts linking back to the Factory Profile.
- **EU Export & CBAM Guidance** — Presents plain-language Regulation (EU) 2023/956 context, distinguishing implemented capture capabilities from actual factory records, with role-appropriate PDF (print) and Senior JSON exports.

---

## User Roles & Access Control

| Capability | Senior | Operator |
|---|---|---|
| Factory registration & profile editing | Full (create / edit factory profile) | Read-only factory profile view |
| Employee invitations & membership management | Create, copy, revoke invites; deactivate/reactivate members (last active Senior protected) | Not permitted |
| Knowledge capture & procedure approval | Record/upload knowledge, edit drafts, approve/reject, retry search indexing | Submit knowledge requests only |
| Approved machine procedures access | Full factory SOPs (draft, verified, rejected) & version history | Approved (`verified`) factory SOPs only |
| AI Assistant, photo troubleshooting & sound checks | Record machine sound baselines; view operational guidance | Ask AI Assistant, photo inspection & run sound checks |
| Training & quizzes | Read-only training attempt oversight | Take procedure quizzes & view own history |
| Capacity Marketplace | Manage listings, slots, quotes, bookings, lifecycle, simulated escrow & reviews | Read-only published catalog browsing |
| Sustainability Advisor | Bills OCR/entry, metrics, ESG snapshots, calculator, schemes, CBAM & PDF/JSON export | Read-only CBAM guidance & authorized summary export |

### Authentication & Security Mechanisms
- **JWT + HttpOnly Refresh Rotation** — Short-lived Bearer JWT access tokens held in memory (`15m` default) paired with opaque refresh tokens stored strictly as SHA-256 hashes and rotated via `HttpOnly` cookies (`SameSite=Lax` in dev, `Strict` + `Secure` in production).
- **CSRF & Origin Protection** — Double-submit `x-csrf-token` header verified with `crypto.timingSafeEqual` alongside an explicit CORS origin allow-list.
- **RBAC & Factory-Level Data Isolation** — Deny-by-default REST middleware (`authenticate`, `requireRole`, `enforceFactoryScope`) re-validates active `User` and `FactoryMembership` rows in PostgreSQL on every protected request and rejects cross-factory identifiers.
- **Invitation-Based Onboarding & Safeguards** — Atomic factory + initial Senior creation, single-use expiring SHA-256-hashed Operator invitations, `bcryptjs` password hashing (cost 12), `zod` request validation, `express-rate-limit` throttling (`20 / 15m` strict auth, `60 / 15m` refresh), and security response headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`).

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React `18.3.1`, TypeScript `5.7.3`, Vite `6.4.6` (route-level lazy loading), Tailwind CSS `3.4.17`, `lucide-react` `0.475.0`, `canvas-confetti` `1.9.4`, Web Audio API, IndexedDB |
| **Backend** | Node.js, Express `4.21.2`, TypeScript `5.7.3`, `tsx` `4.19.3`, `zod` `4.6.7`, `multer` `1.4.5-lts.1` |
| **Generative AI** | Google Gemini API — `gemini-3.5-flash-lite` (primary), `gemini-3.1-flash-lite` (configured fallback) |
| **Embeddings & RAG** | `gemini-embedding-001` (`3072`-dim vectors), `pgvector` cosine distance (`<=>`), PostgreSQL full-text search (`ts_rank_cd`), factory-scoped TF-IDF extractive fallback |
| **Database & Persistence** | Neon PostgreSQL (managed external DB), Prisma ORM `6.19.3` (20 factory-scoped tables + 3 migrations) |
| **Authentication & Security** | `bcryptjs` `3.0.3`, `jsonwebtoken` `9.0.3`, `cookie-parser` `1.4.7`, `cors` `2.8.5`, `express-rate-limit` `8.7.6`, double-submit CSRF, SHA-256 token & invite hashing |
| **Testing & Evaluation** | Isolated temporary-schema regression script, `backend/scripts/testAuthRbac.ts`, `backend/scripts/runEval.ts`, `prisma validate`, `tsc` |
| **Architecture** | Native Archify `3.2.0` interactive standalone HTML renderer (`architecture.html`) |

---

## Application Screenshots

| Landing Page | Senior Overview Dashboard |
| :---: | :---: |
| ![SUVIDHA Landing Page](docs/screenshots/01_landing_page.png) | ![SUVIDHA Senior Dashboard](docs/screenshots/02_senior_dashboard.png) |

| AI Knowledge Hub | Capacity Marketplace |
| :---: | :---: |
| ![SUVIDHA AI Knowledge Hub](docs/screenshots/03_knowledge_hub.png) | ![SUVIDHA Capacity Marketplace](docs/screenshots/04_capacity_marketplace.png) |

| Sustainability Advisor | Operator Training & Quiz |
| :---: | :---: |
| ![SUVIDHA Sustainability Advisor](docs/screenshots/05_sustainability_advisor.png) | ![SUVIDHA Operator Training](docs/screenshots/06_operator_training.png) |

---

## System Architecture

**[Explore Interactive System Architecture](architecture.html)** *(native Archify `3.2.0` standalone diagram — open directly in a browser for zoom, theme toggle, presets, route tracing, semantic lens, node search, explanation cards, and export).*

The architecture connects five layers inside strict browser, application-server, external-AI, and external-database boundaries:

1. **User & Presentation Layer** — Senior and Operator actors interact with the React + TypeScript SPA covering public landing/auth onboarding and role-based dashboards (`AuthContext` holds access tokens in memory; Web Audio and IndexedDB support sound checks and offline SOP caching).
2. **Backend API & Security Layer** — Express 4 REST API on port `3001` enforces deny-by-default routing across 11 module routers with JWT verification, live DB membership checks, RBAC, `enforceFactoryScope`, `zod` validation, rate limiting, CORS/CSRF protections, and PCM/RMS audio preflight checks.
3. **Core Application Modules** — Three factory-scoped domains: **AI Knowledge Hub** (multilingual capture, SOP approval, hybrid RAG, photo/sound checks, training), **Capacity Marketplace** (listings, booking, job lifecycle, simulated escrow, reviews — direct DB with zero Gemini calls), and **Sustainability Advisor** (bill OCR review, energy/Scope 2 estimates, calculator, schemes, CBAM guidance).
4. **AI & Processing Services** — External Google Gemini HTTPS endpoints (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-embedding-001`) sit outside the server boundary, while hybrid retrieval (`knowledgeStore.ts`), TF-IDF fallback (`vectorStore.ts`), deterministic scheme matching (`schemeMatcher.ts`), and CBAM rules (`cbam.ts`) run server-side.
5. **Database & Persistence Layer** — Neon PostgreSQL managed outside the server boundary persists 20 factory-scoped tables through Prisma ORM `6.19.3`, storing `vector(3072)` embeddings and full-text searchable steps alongside auth, marketplace, sustainability, and `system_events` audit records.

---

## Installation & Local Setup

### Prerequisites
- **Node.js** `v20+` (verified on `v24.13.0`) and **npm**
- A **PostgreSQL** database with the **`pgvector`** extension enabled (e.g., [Neon](https://neon.tech))
- A **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/) *(optional for non-AI Marketplace/Auth workflows; required for extraction, embeddings, OCR, Q&A, photo analysis, and quiz generation)*

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/atharva-0605/SUVIDHA.git
cd SUVIDHA

# Root & backend dependencies
npm install

# Frontend dependencies
npm --prefix frontend install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
Populate the required values in `.env` (never commit `.env`):

| Variable | Requirement | Purpose |
|---|---|---|
| `PORT` | Required | Express API port (default `3001`) |
| `DATABASE_URL` | Required | Neon PostgreSQL connection string (`?sslmode=require&schema=public`) |
| `JWT_ACCESS_SECRET` | Required | Strong random signing secret (`>= 32` characters) |
| `GEMINI_API_KEY` | Required for AI | Google AI Studio API key |
| `GEMINI_MODEL` / `GEMINI_MODELS` | Optional | Generation model override and fallback list (`gemini-3.5-flash-lite,gemini-3.1-flash-lite`) |
| `GEMINI_EMBEDDING_MODEL` | Optional | Embedding model (`gemini-embedding-001`) |
| `CORS_ORIGIN` | Optional | Allowed origins (defaults to `localhost` / `127.0.0.1` ports `5173` and `4173`) |
| `VITE_API_URL` | Required | Backend REST base URL for Vite (default `http://localhost:3001/api`) |

### 3. Generate Prisma Client & Apply Migrations
```bash
npm run db:generate
npm run db:deploy
```

### 4. Start Development Servers
```bash
# Run backend (port 3001) and frontend (port 5173) together
npm run dev
```
Or run separately:
```bash
npm run dev:backend   # http://localhost:3001/api/health
npm run dev:frontend  # http://localhost:5173
```

### 5. Production Build & Start
```bash
npm run build:backend
npm run build:frontend
npm start
```

---

## Application Workflow

1. **Register a Factory (Senior)** — Open `/register`, enter factory details (with optional format-validated UDYAM number and EU export flag), and create the initial Senior account atomically.
2. **Invite & Onboard an Operator** — From **Employees**, generate a single-use, expiring Operator invitation link, open `/accept-invite`, and register as an Operator.
3. **Capture & Approve a Machine Procedure** — As Senior in **AI Knowledge Hub**, record audio or enter procedure notes in English, Hindi, or Marathi, review the extracted structured draft and missing-info flags, then approve it to publish and index it for AI search.
4. **Use Grounded AI Assistance & Training** — Sign in as Operator to ask questions with clickable verified citations, upload a defect photo, run a **Machine Sound Check** against a Senior baseline, or complete the **Training & Quiz** tab to persist scored attempts.
5. **Run the Capacity Marketplace Lifecycle** — As Senior, publish a machine listing with open availability slots, review rate-based quotes, progress a booking through `Requested → Accepted → In Progress → Completed → Payment Released` *(simulated escrow)*, and submit a post-completion review.
6. **Review Sustainability Insights** — Upload an electricity bill image/PDF for OCR review (or enter manually), confirm it to compute Scope 2 emissions and rule-based suggestions, test the **Energy Savings Calculator**, check matched government schemes, and inspect **EU Export & Carbon Reporting Guidance** (PDF/JSON export).

---

## Testing & Evaluation Highlights

### Latest Technical Stabilization & Build Verification

- **Automated Regression Suite (isolated temporary Neon schema, dropped on teardown)**: **`30 / 30` passed (`0` failures)** — covering `/api/health`, CORS origin allow-list/rejection, factory registration & duplicate rejection, Operator invite/accept/reuse prevention, CSRF & refresh rotation, last active Senior self-deactivation protection, employee deactivation/reactivation (`401` enforcement), Senior/Operator RBAC (`submit-quiz`, baselines, bills, jobs, factory profile), cross-factory isolation, published marketplace listing visibility & availability, sustainability bill confirmation & duplicate guard, exact Scope 2 math (`12000 × 0.716 = 8592 kg`), deterministic scheme matching (`6` matches), Operator CBAM access, and logout. Existing `public` database records were confirmed untouched (`6` users, `2` factories before and after).
- **Schema, Builds & Hygiene**: `npx prisma validate`, `npx prisma generate` (`v6.19.3`), `npm run build:backend`, and `npm run build:frontend` all passed; tracked secret scan returned `0` hits; tracked ignored build artifacts were reduced to `0`.
- **Native Archify Verification**: `archify deliver` and `archify check` passed **`9 / 9` checks** (`0` errors, `0` warnings, `provenance: current`, `872,045` bytes) with browser verification confirming `6` populated legend categories and `0` console errors.
- **Manual Browser Smoke Check**: Verified lazy-loaded `/`, `/login`, and `/register` routes at `1440×900` with `0` chunk/JS errors.

### Frontend Bundle Optimization (Route-Level Lazy Loading)

| Metric | Before | After |
|---|---|---|
| Initial JavaScript bundle | `567.10 kB` | **`206.15 kB`** (`−63.6%`) |
| Initial gzip bundle | `136.29 kB` | **`63.84 kB`** |
| Vite chunk size warnings | Present | **None** |

*Note: Live Gemini inference and the full end-to-end marketplace escrow/review lifecycle were validated during earlier phase verifications and were intentionally not re-run during the latest stabilization pass to avoid unnecessary API quota usage. All evaluation metrics above are scoped to automated checks, deterministic rules, and isolated test fixtures rather than exhaustive production benchmarking.*

---

## Security, Limitations & Scope

- **Academic Portfolio Prototype**: SUVIDHA is built for educational demonstration and portfolio evaluation, not as a certified production ERP, financial, or regulatory platform.
- **External AI Processing & Human Oversight**: Voice transcription, SOP structuring, grounded Q&A, photo analysis, bill OCR, and quiz generation transmit inputs over HTTPS to the external Google Gemini API. Generated procedures and troubleshooting guidance must always be reviewed by qualified personnel.
- **Simulated Payments & Indicative Estimates**: Capacity Marketplace escrow/payment release is simulated (`isSimulated = true`) with no payment gateway integration. Job-level energy and Scope 2 figures are estimated using the configured CEA reference factor (`0.716 kg CO₂/kWh`), not live hardware sub-metering.
- **Non-Certified Advisory Outputs**: Internal ESG indices are not external audits, government scheme matches are informational (no live Udyam or portal verification API), and CBAM guidance is not legal or official compliance certification.
- **Dependency Advisories**: `frontend` production `npm audit` reports `0` vulnerabilities. The root lockfile reports `4` high-severity transitive advisories (`deepmerge-ts <8.0.0`, `effect <=3.22.0`, `@prisma/config`, `prisma 6.13.0–7.10.0`) pulled by `prisma@6.19.3` (declared in `devDependencies`, linked as `peerOptional` by `@prisma/client`). Those packages belong to Prisma CLI configuration tooling and are not imported by the Express runtime; resolving them requires a breaking major upgrade to `prisma@8.x` rather than a non-breaking patch.
- **Deployment Status**: Currently configured for local execution connected to Neon PostgreSQL and Google AI Studio; no live public deployment is active.

---

## Project Structure

```text
SUVIDHA/
├── frontend/                  # React 18 + TypeScript + Vite 6 + Tailwind SPA
│   ├── public/                # PWA manifest, service worker & static logo
│   └── src/
│       ├── components/        # Header, Sidebar, Footer, ReviewQueue, SoundAnomalyPanel, SharedDataLayerDiagram
│       ├── context/           # AuthContext (in-memory JWT + CSRF session handling)
│       ├── screens/           # Landing, Auth, Overview, 3 Core Modules, Factory & Employees
│       ├── types/             # Shared TypeScript interfaces
│       └── utils/             # API client, Web Audio feature extractor, i18n, IndexedDB cache
├── backend/                   # Node.js + Express 4 REST API & services
│   ├── config/                # Emission/industrial constants & CBAM rules
│   ├── data/                  # Local scheme catalog & isolated evaluation fixtures
│   ├── lib/                   # Prisma Client instance & DB health check
│   ├── middleware/            # JWT auth, RBAC, factory scoping & CSRF guards
│   ├── models/                # Shared domain types used by matchers & evaluation
│   ├── routes/                # 11 authenticated/public Express routers
│   ├── scripts/               # Auth/RBAC & evaluation scripts
│   ├── services/              # Gemini, KnowledgeStore (pgvector + FTS), Training, SchemeMatcher, Audit
│   └── utils/                 # Crypto/JWT/CORS helpers, Zod schemas, audio preflight, i18n
├── prisma/
│   ├── schema.prisma          # 20 factory-scoped models + pgvector column
│   └── migrations/            # 3 versioned PostgreSQL migrations + lock file
├── docs/
│   └── screenshots/           # Application screenshots referenced in README (6 PNGs)
├── .archify/                  # Preserved Archify candidate config
├── architecture.html          # Standalone native Archify 3.2.0 interactive architecture
├── .env.example               # Safe environment variable template
├── .gitignore                 # Excludes node_modules, dist, .env, caches, uploads & temp receipts
├── package.json               # Root/backend scripts & dependencies
├── package-lock.json          # Root lockfile
└── README.md                  # Project documentation
```

---

## Author

**Atharva Pawar — AI & Data Science Undergraduate**

GitHub: [https://github.com/atharva-0605](https://github.com/atharva-0605)

*SUVIDHA is an academic AI and full-stack software engineering portfolio project focused on practical industrial intelligence for Indian MSMEs.*
