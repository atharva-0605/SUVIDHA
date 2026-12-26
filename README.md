<div align="center">

# SUVIDHA — Shared Industrial Intelligence Platform for MSMEs

*Smarter Factories. Stronger MSMEs.*

An AI-powered, multi-tenant workspace unifying shop-floor knowledge preservation, shared machine capacity, and electricity sustainability insights for Indian manufacturing MSMEs.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Render-2563EB?style=for-the-badge&logo=render&logoColor=white)](https://suvidha-ycbv.onrender.com/)
![React](https://img.shields.io/badge/React-18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Express%204-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Google%20Gemini](https://img.shields.io/badge/Google%20Gemini-Flash%20Lite-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon%20%2B%20pgvector-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6.19-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![Status](https://img.shields.io/badge/Status-Academic%20Portfolio%20Prototype-0EA5E9?style=for-the-badge)

**[Live Demo](https://suvidha-ycbv.onrender.com/)** • **[GitHub Repository](https://github.com/atharva-0605/SUVIDHA)** • **[Interactive Architecture](architecture.html)**

</div>

> Hosted on Render's free tier. The initial request after inactivity may take approximately 50–60 seconds or longer due to cold starts.

---

## About

Indian manufacturing MSMEs lose practical operating know-how when experienced technicians leave, carry idle capacity on expensive machines between shifts, and struggle to connect electricity bills with carbon reporting requirements from export buyers.

SUVIDHA brings these workflows into one factory-isolated, role-based platform built around three connected modules: **AI Knowledge Hub**, **Capacity Marketplace**, and **Sustainability Advisor**. Every workspace enforces separate permissions for Seniors and Operators and persists operational records in PostgreSQL.

> **Scope Notice:** SUVIDHA is a non-commercial academic engineering portfolio prototype. AI outputs require human review, payments are simulated, energy and emissions figures include labeled estimates, and regulatory/scheme outputs are informational guidance rather than certified compliance.

---

## Key Features

### AI Knowledge Hub
- **Multilingual Capture & Structuring** — Accepts text, microphone audio, and uploads in English, Hindi, and Marathi with server-side silence detection before calling Gemini to generate structured procedures and missing-information flags.
- **Review, Approval & Versioning** — Tracks `draft → verified / rejected` workflows, keeps original transcripts alongside translations, maintains version history, and supports retryable search indexing.
- **Hybrid RAG & Grounded AI Assistant** — Combines `pgvector` semantic similarity and PostgreSQL full-text search across the factory's approved procedures (with local TF-IDF fallback), answering with step-level citations, safety warnings, and refusals when evidence is missing.
- **Visual & Acoustic Inspection** — Supports camera/photo troubleshooting grounded in approved SOPs and Web Audio baseline comparisons labeled as acoustic deviation indicators rather than confirmed mechanical faults.
- **Operator Training & Knowledge Requests** — Provides grounded MCQ quizzes with persisted attempt history for Operators, read-only oversight for Seniors, and a request queue for missing procedures.

### Capacity Marketplace
- **Listings & Availability** — Seniors create, edit, and manage machine slots; machines appear across factories only when explicitly published.
- **Quotes & Conflict-Safe Bookings** — Calculates quotes from actual listing rates, power ratings, and requested duration while rejecting overlapping reservations.
- **Job Lifecycle & Simulated Escrow** — Tracks `Requested → Accepted → In Progress → Completed → Payment Released` (and `Cancelled`) with participant-only access and explicitly simulated escrow states.
- **Reviews & Read-Only Catalog** — Restricts ratings to completed jobs and keeps Operator access read-only across the published catalog.

### Sustainability Advisor
- **Electricity Bill OCR & Entry** — Extracts fields from DISCOM bill images and PDFs via Gemini into a reviewable draft alongside manual entry, with duplicate detection and Senior confirmation before saving.
- **Energy, Emissions & ESG** — Tracks confirmed kWh, demand (kVA), power factor, and penalties separately from estimated job-level energy (`0.716 kg CO₂/kWh` grid factor), showing `N/A` when required ESG inputs are missing.
- **What-If Savings Calculator** — Estimates potential monthly savings from peak-demand reduction, power-factor improvement, and off-peak load shifting once baseline bill data exists.
- **Schemes & CBAM Guidance** — Matches persisted factory attributes against a local catalog of MSME schemes with official portal links, presents Regulation (EU) 2023/956 context, and supports role-scoped PDF/JSON exports.

---

## User Roles & Access Control

| Capability | Senior | Operator |
|---|---|---|
| Factory profile | Edit factory details | Read-only |
| Employees & invitations | Invite, revoke, deactivate/reactivate (last active Senior protected) | No access |
| Knowledge & SOPs | Capture, edit, approve/reject, view full history | View approved SOPs; submit requests |
| AI Assistant, vision & sound | Record sound baselines; view guidance | Ask questions, inspect photos, run checks |
| Training & quizzes | Read-only attempt oversight | Take quizzes; view own history |
| Capacity Marketplace | Manage listings, bookings, jobs, simulated escrow & reviews | Read-only catalog |
| Sustainability Advisor | Bills OCR/entry, ESG, calculator, schemes, CBAM, PDF/JSON export | Read-only CBAM guidance & summary export |

### Authentication & Security
- Short-lived in-memory JWT access tokens paired with SHA-256-hashed refresh tokens rotated via `HttpOnly` cookies (`SameSite=Lax` in dev; `Strict` + `Secure` in production).
- Double-submit CSRF header checks (`crypto.timingSafeEqual`) and an explicit CORS origin allow-list.
- Deny-by-default middleware re-validating active users, roles, and factory memberships in PostgreSQL on every protected request to prevent cross-factory leakage.
- Atomic factory + Senior signup, expiring single-use SHA-256-hashed Operator invitations, `bcryptjs` password hashing, `zod` validation, rate limiting, and standard security headers.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Vite 6 (lazy routes), Tailwind CSS, `lucide-react`, Web Audio API, IndexedDB |
| **Backend** | Node.js, Express 4, TypeScript, `zod`, `multer` |
| **Generative AI** | Google Gemini API (`gemini-3.5-flash-lite` primary, `gemini-3.1-flash-lite` fallback) |
| **Embeddings & RAG** | `gemini-embedding-001` (`3072`-dim), `pgvector`, PostgreSQL full-text search, TF-IDF fallback |
| **Database** | Neon PostgreSQL, Prisma ORM `6.19.3` (20 factory-scoped models, 3 migrations) |
| **Security** | `bcryptjs`, JWT, `HttpOnly` refresh cookies, double-submit CSRF, `express-rate-limit` |
| **Architecture** | Native Archify `3.2.0` standalone interactive HTML (`architecture.html`) |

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

*Screenshots were captured at a `1440×900` desktop viewport using isolated demonstration records with no real factory or personal data.*

---

## System Architecture

![SUVIDHA System Architecture](docs/screenshots/architecture.png)

**[Explore Interactive System Architecture](architecture.html)**

Download [architecture.html](architecture.html) and open it locally in a browser for zoom, theme switching, presets, route tracing, search, and export (GitHub does not execute standalone HTML files inline).

1. **User & Presentation** — React SPA serving landing, auth/onboarding, and role-based workspaces with in-memory JWT sessions, Web Audio checks, and IndexedDB caching.
2. **Backend API & Security** — Express 4 gateway (`:3001`) routing 11 module routers behind live JWT, RBAC, factory-scope, validation, rate-limit, CSRF, and audio-preflight checks.
3. **Core Application Modules** — AI Knowledge Hub, Capacity Marketplace (direct DB, no Gemini calls), and Sustainability Advisor.
4. **AI & Processing Services** — External Gemini HTTPS generation/embedding endpoints paired with server-side hybrid retrieval, TF-IDF fallback, and deterministic scheme/CBAM engines.
5. **Data & Persistence** — Managed Neon PostgreSQL with Prisma ORM storing 20 factory-scoped tables, `vector(3072)` embeddings, full-text steps, and `system_events` audit logs.

---

## Deployment

The React frontend and Express backend are hosted together as a single Render web service, connected to a separate production Neon PostgreSQL database with `pgvector`.

| Component | Platform |
|---|---|
| Frontend & Backend | Render |
| Database | Neon PostgreSQL + pgvector |
| AI Integration | Google Gemini |
| Hosting Plan | Free Tier |
| Live Application | https://suvidha-ycbv.onrender.com/ |

Live deployment checks confirmed HTTP `200` responses for `/` and `/api/health` (`database.connected: true`, `authConfigured: true`, `geminiKeyConfigured: true`), along with verified factory registration and login over HTTPS. Full end-to-end testing of every module on the live deployment has not yet been performed.

---

## Installation & Setup

### Prerequisites
- Node.js `v20+` and `npm`
- PostgreSQL database with `pgvector` enabled (e.g., [Neon](https://neon.tech))
- Google Gemini API key from [Google AI Studio](https://aistudio.google.com/) *(optional for Auth and Marketplace; required for AI extraction, search embeddings, OCR, Q&A, photo analysis, and quizzes)*

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/atharva-0605/SUVIDHA.git
cd SUVIDHA

npm ci
npm --prefix frontend ci
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
| Variable | Requirement | Purpose |
|---|---|---|
| `PORT` | Required | Express API port (`3001`) |
| `DATABASE_URL` | Required | PostgreSQL connection string (`?sslmode=require&schema=public`) |
| `JWT_ACCESS_SECRET` | Required | Random signing secret (`>= 32` characters) |
| `GEMINI_API_KEY` | For AI features | Google AI Studio API key |
| `GEMINI_MODEL` / `GEMINI_MODELS` | Optional | Model override and fallback list (`gemini-3.5-flash-lite,gemini-3.1-flash-lite`) |
| `GEMINI_EMBEDDING_MODEL` | Optional | Embedding model (`gemini-embedding-001`) |
| `CORS_ORIGIN` | Optional | Allowed origins (defaults to local ports `5173` and `4173`) |
| `VITE_API_URL` | Required | Backend API URL for Vite (`http://localhost:3001/api`) |

### 3. Migrate Database & Run
```bash
npm run db:generate
npm run db:deploy
npm run dev
```
Run individually with `npm run dev:backend` (`http://localhost:3001/api/health`) and `npm run dev:frontend` (`http://localhost:5173`).

### 4. Production Build & Start
```bash
npm run build:backend
npm run build:frontend
npm start
```

---

## Application Workflow

1. **Register a Factory** — Create the factory profile and initial Senior account atomically at `/register`.
2. **Onboard Operators** — Issue a single-use invitation link from **Employees** for Operator signup at `/accept-invite`.
3. **Create & Approve Procedures** — Record audio or text notes, review extracted steps and missing-info flags, then approve to index for search.
4. **Assist & Train Operators** — Operators query approved SOPs with citations, inspect defect photos, compare machine sounds, and complete scored quizzes.
5. **Manage Shared Capacity** — Publish machines with slots, accept quotes, advance jobs through simulated escrow milestones, and submit reviews.
6. **Track Sustainability** — Confirm scanned or manual electricity bills, inspect Scope 2 and ESG indicators, model savings, and review scheme/CBAM guidance.

---

## Testing & Evaluation

Results below reflect the latest verified stabilization pass using isolated tests, schema checks, and production builds (live Gemini calls were not re-run during stabilization to conserve API quota).

| Evaluation | Result |
|---|---|
| Isolated regression checks | 30/30 passed |
| Regression failures | 0 |
| Prisma schema validation | Passed |
| Backend production build | Passed |
| Frontend production build | Passed |
| Native Archify verification | 9/9 passed |
| Initial JavaScript bundle reduction | 63.6% |
| Vite chunk size warnings | 0 |

**Bundle optimization (route-level lazy loading):** Initial JavaScript `567.10 kB → 206.15 kB` • Gzip `136.29 kB → 63.84 kB`.

---

## Security & Limitations

- **Academic Prototype** — Built for demonstration and portfolio evaluation, not certified production ERP, financial, or compliance use.
- **External AI & Human Review** — Audio, images, bills, and prompts sent to AI features travel over HTTPS to Google Gemini; generated procedures and guidance require human verification.
- **Simulated Payments & Indicative Estimates** — Marketplace escrow is simulated (`isSimulated = true`). Energy, Scope 2 (`0.716 kg CO₂/kWh`), and ESG figures are indicative estimates rather than live sub-metering or external audits.
- **Informational Regulatory Outputs** — Scheme matching and CBAM guidance do not verify UDYAM/portal eligibility or certify legal compliance.
- **Known Dependency Advisories** — `frontend` production audit reports `0` vulnerabilities. The root lockfile reports `4` high-severity transitive advisories under `prisma@6.19.3` (CLI tooling in `devDependencies`, not imported by the Express runtime); fixing them requires a breaking major upgrade to `prisma@8.x`.
- **Deployment & Screenshot Basis** — Deployed on Render Free with a separate production Neon PostgreSQL database (subject to cold-start latency after inactivity); not every module has been exercised end-to-end on the live instance yet. Screenshots use isolated demonstration records.

---

## Project Structure

```text
SUVIDHA/
├── frontend/               # React 18 + Vite SPA (components, context, screens, utils)
├── backend/                # Express 4 API (config, data, lib, middleware, routes, services, utils)
├── prisma/                 # schema.prisma (20 models) & versioned migrations
├── docs/screenshots/       # Six app screenshots + system architecture preview PNG
├── .archify/               # Preserved Archify candidate specification
├── architecture.html       # Standalone interactive Archify 3.2.0 architecture diagram
├── .env.example            # Environment variable template
├── package.json            # Root/backend scripts & dependencies
└── README.md               # Project documentation
```

---

## Author

**Atharva Pawar — AI & Data Science Undergraduate**

GitHub: [https://github.com/atharva-0605](https://github.com/atharva-0605)

*SUVIDHA is an academic AI and full-stack software engineering portfolio project focused on practical industrial intelligence for Indian MSMEs.*
