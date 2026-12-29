# SUVIDHA

AI-powered shop-floor knowledge preservation, shared machine capacity, and electricity sustainability insights for Indian MSMEs.

[![React](https://img.shields.io/badge/React-18-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=node.js&logoColor=white)](https://expressjs.com/)
[![Google Gemini](https://img.shields.io/badge/Google%20Gemini-AI-4285F4?style=flat-square&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![pgvector](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)

**[Live Demo](https://suvidha-ycbv.onrender.com/)** *(Render free tier — inactive services may take 50–60s to wake on visit.)*

## Overview

Many Indian MSME manufacturers rely on a few experienced technicians whose machine know-how is rarely written down, leave expensive machines idle between shifts, and struggle to track electricity costs and carbon-reporting requests from buyers.

**SUVIDHA** is an academic AI and full-stack portfolio project built with React, Express, PostgreSQL + `pgvector`, and Google Gemini. Each registered factory gets an isolated workspace with separate Senior and Operator permissions.

## Key Features

- **AI Knowledge Hub & Multilingual SOPs:** Captures shop-floor text and audio in English, Hindi, or Marathi with silence checks before Gemini processing, turning them into structured SOP drafts for Senior editing, approval, rejection, and versioning.
- **RAG Q&A, Photo & Sound Troubleshooting:** Answers Operator questions with step-level citations using hybrid `pgvector` and PostgreSQL full-text search over approved factory procedures (with TF-IDF fallback). Supports photo troubleshooting, acoustic baseline checks, and missing-procedure requests.
- **Operator Training & Quizzes:** Generates procedure-grounded quizzes for Operators with saved attempt history and read-only oversight for Seniors.
- **Capacity Marketplace & Simulated Payments:** Lets Seniors publish idle machines and slots across factories, estimate quotes without overlapping bookings, track jobs through simulated escrow release, and collect post-completion reviews. Operators have read-only catalog access.
- **Sustainability Advisor & Electricity Analysis:** Extracts electricity bill fields from images and PDFs for Senior review (or manual entry), separates confirmed usage from estimated job emissions, includes a what-if savings calculator, matches MSME schemes locally, and exports EU CBAM guidance as PDF/JSON.
- **Roles, Security & Persistence:** Uses short-lived in-memory JWT access tokens and refresh tokens sent via `HttpOnly` cookies (stored as SHA-256 hashes in PostgreSQL). Every protected route checks active membership, role, CSRF headers, CORS origins, and factory scope.

## Screenshots

| Landing Page | Senior Overview Dashboard |
| :---: | :---: |
| ![SUVIDHA landing page](docs/screenshots/01_landing_page.png) | ![SUVIDHA senior dashboard](docs/screenshots/02_senior_dashboard.png) |

| AI Knowledge Hub | Capacity Marketplace |
| :---: | :---: |
| ![SUVIDHA AI Knowledge Hub](docs/screenshots/03_knowledge_hub.png) | ![SUVIDHA Capacity Marketplace](docs/screenshots/04_capacity_marketplace.png) |

| Sustainability Advisor | Operator Training & Quiz |
| :---: | :---: |
| ![SUVIDHA Sustainability Advisor](docs/screenshots/05_sustainability_advisor.png) | ![SUVIDHA Operator Training](docs/screenshots/06_operator_training.png) |

*Screenshots use isolated demonstration records with no real factory or personal data.*

## Architecture

![SUVIDHA system architecture diagram](docs/screenshots/architecture.png)

Interactive diagram: [docs/architecture.html](docs/architecture.html)

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Web Audio API, IndexedDB
- **Backend:** Node.js, Express, TypeScript, Zod, Multer, `express-rate-limit`
- **AI & Search:** Google Gemini, `pgvector`, PostgreSQL full-text search, TF-IDF fallback
- **Database & Auth:** Neon PostgreSQL, Prisma ORM, `bcryptjs`, JWT, `HttpOnly` refresh cookies, double-submit CSRF

## Testing & Deployment

Hosted on Render (Free Tier) as a single Node web service serving both the React frontend and Express API, backed by a separate production Neon PostgreSQL (`pgvector`) database.

- **Earlier stabilization evaluation** (isolated test schema; live Gemini calls skipped to save quota): `30/30` regression checks passed with `0` failures, and route-level lazy loading reduced initial JS by `63.6%` (`567.10 kB → 206.15 kB`; gzip `136.29 kB → 63.84 kB`).
- **Latest cleanup verification:** Prisma schema validation, backend production build, and frontend production build passed with zero Vite chunk warnings.
- **Live checks:** `/` and `/api/health` returned HTTP `200`, and registration/login worked over HTTPS. Full end-to-end testing of every module on the live instance has not been completed yet.

## Local Setup

**Prerequisites:** Node.js `20+`, PostgreSQL with `pgvector`, and a Google Gemini API key (optional for Auth and Marketplace).

```bash
git clone https://github.com/atharva-0605/SUVIDHA.git
cd SUVIDHA

npm ci
npm --prefix frontend ci
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
# Fill in DATABASE_URL, JWT_ACCESS_SECRET, and GEMINI_API_KEY in .env

npm run db:generate
npm run db:deploy
npm run dev                   # Backend :3001, Frontend :5173
```

Local production run (`VITE_API_URL=/api` and `NODE_ENV=production` so Express serves `frontend/dist`):

```bash
# Bash
VITE_API_URL=/api npm run build:frontend && npm run build:backend && NODE_ENV=production npm start
# PowerShell
$env:VITE_API_URL="/api"; npm run build:frontend; npm run build:backend; $env:NODE_ENV="production"; npm start
```

## Known Limitations

- Academic portfolio prototype, not certified production ERP, financial, or compliance software.
- AI inputs are sent to Google Gemini externally; generated procedures and guidance require human review.
- Marketplace escrow payments are simulated with no real payment gateway.
- Energy, emissions, and ESG figures include estimates; scheme matches and CBAM guidance are informational only.
- Frontend production audit reports zero vulnerabilities; the root lockfile shows four high-severity transitive advisories in Prisma CLI dev dependencies with no non-breaking fix applied.
- Full end-to-end live testing across every module on Render is still pending.

## Author

**Atharva Pawar** — AI & Data Science Undergraduate · [GitHub](https://github.com/atharva-0605)
