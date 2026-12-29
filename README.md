<div align="center">

# SUVIDHA — Shared Industrial Intelligence Platform for MSMEs

*Smarter Factories. Stronger MSMEs.*

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Render-2563EB?style=for-the-badge&logo=render&logoColor=white)](https://suvidha-ycbv.onrender.com/)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Google%20Gemini](https://img.shields.io/badge/Google%20Gemini-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)

**[Live Application](https://suvidha-ycbv.onrender.com/)** • **[Interactive Architecture](docs/architecture.html)**

</div>

> Hosted on Render's free tier. The first request after inactivity may take 50–60 seconds or longer to wake up.

## Problem & Solution

Many small and mid-sized manufacturing units in India rely on a few experienced technicians whose machine know-how is rarely written down. At the same time, expensive machines often sit idle between shifts, and teams struggle to track electricity costs, power-factor penalties, and growing carbon-reporting questions from buyers.

SUVIDHA puts these workflows into one shared, role-based web app. Each factory gets an isolated workspace where Seniors manage procedures, machine listings, and energy records, while Operators access approved instructions, guided troubleshooting, and training.

## Core Modules

### AI Knowledge Hub
- Capture shop-floor notes and audio in English, Hindi, or Marathi with silence checks before AI processing.
- Generate structured SOP drafts with Gemini, then edit, approve, reject, and version them as a Senior.
- Answer Operator questions using hybrid vector and keyword search over approved factory procedures with step citations.
- Support photo troubleshooting, acoustic baseline comparisons, and missing-procedure requests.
- Provide procedure-based quizzes with saved attempt history for Operators and oversight for Seniors.

### Capacity Marketplace
- Publish idle machines and availability slots for discovery across registered factories.
- Calculate booking quotes from listing rates, power ratings, and duration while blocking overlapping slots.
- Track job status from request through completion and simulated payment release.
- Collect ratings and reviews strictly from completed jobs, with read-only catalog browsing for Operators.

### Sustainability Advisor
- Extract electricity bill fields from images and PDFs with Gemini for Senior review, alongside manual entry.
- Track confirmed consumption, demand, and power factor separately from estimated job-level energy and emissions.
- Estimate potential savings from peak-demand, power-factor, and off-peak adjustments using a what-if calculator.
- Match factory details against a local catalog of MSME schemes and display EU CBAM guidance with PDF/JSON export.

## User Roles & Security

| Area | Senior | Operator |
|---|---|---|
| Factory & team | Edit profile; invite and manage members | Read-only factory profile |
| Knowledge & AI | Capture, edit, approve SOPs; record baselines | View approved SOPs; ask AI, check photos/sound |
| Training | View attempt history | Take quizzes and view own results |
| Marketplace | Manage listings, bookings, jobs, and reviews | Browse published catalog (read-only) |
| Sustainability | Manage bills, ESG, calculator, schemes, exports | View CBAM guidance and summary export |

Authentication uses short-lived in-memory JWT access tokens and refresh tokens sent in `HttpOnly` cookies (stored in PostgreSQL as SHA-256 hashes). Protected routes check active user memberships, roles, CSRF headers, CORS origins, and factory scope on the server to prevent cross-factory access.

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, Web Audio API, IndexedDB |
| Backend | Node.js, Express, TypeScript, Zod, Multer, rate limiting |
| AI & Search | Google Gemini, `pgvector`, PostgreSQL full-text search, TF-IDF fallback |
| Database | Neon PostgreSQL, Prisma ORM |
| Auth | `bcryptjs`, JWT, `HttpOnly` refresh cookies, double-submit CSRF |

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

*Screenshots were captured using isolated demonstration records with no real factory or personal data.*

## System Architecture

![SUVIDHA System Architecture](docs/screenshots/architecture.png)

Download [docs/architecture.html](docs/architecture.html) and open it locally in a browser for interactive zoom, themes, and route exploration (GitHub does not run standalone HTML inline).

## Deployment & Local Setup

The app runs on Render as a single Node web service serving both the React frontend and Express API, connected to a separate production Neon PostgreSQL (`pgvector`) database. Live checks confirmed healthy responses for `/` and `/api/health`, as well as registration and login over HTTPS; full end-to-end testing across every module on the live instance has not been completed yet.

**Local prerequisites:** Node.js 20+, PostgreSQL with `pgvector`, and a Google Gemini API key (optional for Auth and Marketplace).

```bash
git clone https://github.com/atharva-0605/SUVIDHA.git
cd SUVIDHA

npm ci
npm --prefix frontend ci
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
# Fill in DATABASE_URL, JWT_ACCESS_SECRET, and GEMINI_API_KEY in .env

npm run db:generate
npm run db:deploy
npm run dev                   # Backend :3001 and frontend :5173
```

To run the production build locally (with `VITE_API_URL=/api` and `NODE_ENV=production` so Express serves `frontend/dist`):

```bash
# Bash
VITE_API_URL=/api npm run build:frontend && npm run build:backend && NODE_ENV=production npm start
# PowerShell
$env:VITE_API_URL="/api"; npm run build:frontend; npm run build:backend; $env:NODE_ENV="production"; npm start
```

## Testing & Evaluation

- **Earlier stabilization evaluation** (isolated test schema, skipped live Gemini calls to conserve quota): `30/30` regression checks passed with `0` failures, and route-level lazy loading reduced the initial JS bundle by `63.6%` (`567.10 kB → 206.15 kB`; gzip `136.29 kB → 63.84 kB`).
- **Latest cleanup verification:** Prisma schema validation, backend production build, and frontend production build all passed with zero Vite chunk warnings.
- Full end-to-end live verification of every module on Render has not been performed yet.

## Limitations

- Academic portfolio prototype, not certified production ERP, financial, or compliance software.
- Inputs sent to AI features are processed externally by Google Gemini; generated procedures and guidance require human review.
- Marketplace escrow payments are simulated with no real payment gateway connected.
- Energy, emissions, and ESG figures include clearly labeled estimates rather than live meter readings or audits.
- Government scheme matches and CBAM guidance are informational and do not verify official registration or compliance.
- The frontend production audit reports zero vulnerabilities; the root lockfile shows four high-severity transitive advisories in Prisma CLI dev dependencies that have not been resolved with a non-breaking update.

## Author

**Atharva Pawar** — AI & Data Science Undergraduate

GitHub: [https://github.com/atharva-0605](https://github.com/atharva-0605)
