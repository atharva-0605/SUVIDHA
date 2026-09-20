# 🧠 SUVIDHA — Unified Factory Brain for Indian MSMEs

> **Enterprise Edition (v1.0)**  
> *One platform. One shared brain. Three production capabilities to help every MSME survive and grow.*

---

## 🏭 Executive Summary & Problem Framing

Most Industry 4.0 and digital manufacturing tools solve small factory problems in complete isolation. **SUVIDHA** unifies tacit workforce knowledge, regional machine capacity sharing, and industrial sustainability compliance into a single, shared data layer — because in a real production plant, these challenges are never separate.

```mermaid
flowchart TD
    subgraph Inputs ["Shop Floor Ingestion Layer"]
        VN["Senior Spoken Voice Notes & SOPs"]
        OPR["Operator Unmet Knowledge Needs"]
        MTR["Machine Run-Hours & Capacity Logs"]
        UB["Industrial Electricity Utility Bills"]
    end

    subgraph SharedBrain ["SUVIDHA Unified Factory Brain (Shared Data Layer)"]
        GEM["Gemini Multimodal Transcription & Schema Extractor"]
        VEC[("In-Memory Cosine Vector Store\n(Chunk-per-Step with TF-IDF Domain Calibration)")]
        RBAC["Role-Based Access Gatekeeper (Senior vs. Operator)"]
        CAP["Inter-Factory Capacity & Escrow Engine"]
        ESG["CEA-Calibrated Industrial Carbon & Tariff Ledger"]
        
        VN --> GEM --> VEC
        OPR --> VEC
        VEC <--> RBAC
        MTR --> CAP
        UB --> ESG
        CAP -.->|"Run-Hour Telemetry"| ESG
    end

    subgraph Modules ["Core Production Capabilities (Unified Sidebar)"]
        M1["Module 1: Input & Structuring\n(Senior Ingest & Review | Operator AI Mentor & Helpdesk)"]
        M2["Module 2: Capacity Marketplace\n(Senior Full Booking & Quotes | Operator Catalog View)"]
        M3["Module 3: Sustainability Advisor\n(Utility Bill OCR · ESG Score · SIDBI 4E Export)"]
    end

    RBAC <--> M1
    CAP <--> M2
    ESG <--> M3
```

---

## 🛡️ Role-Based Operating Architecture (RBAC)

SUVIDHA implements a hardened, dual-role operating model tailored specifically for Indian manufacturing environments:

### 1. Senior Plant Superintendent (`senior`)
* **Data Ingest & Schema**: Record audio voice notes or paste transcripts in English, Hindi, Marathi, Gujarati, or Tamil. Gemini extracts a strict engineering JSON schema (procedural steps, lockout safety warnings, required tools, common mistakes).
* **Draft Verification & Approval Queue**: All ingested procedures enter a quarantine draft state. Senior supervisors inspect extracted steps, perform inline edits, review operator requests, and verify procedures with audit timestamps and version tracking.
* **Capacity Marketplace**: Full industrial quote estimation with rush multipliers, slot booking, 5-stage milestone tracking, and UPI escrow management.
* **Sustainability & Energy**: Industrial utility bill OCR, peak demand monitoring, and SIDBI 4E green finance reporting.

### 2. Shop Floor Operator (`operator`)
* **Ask AI Mentor**: Consult a grounded RAG chatbot powered by senior worker knowledge chunks with explicit citations (`"Based on Ramesh Kumar's note on CNC Lathe Turret Alignment, Step 4"`).
* **Calibrated Safety Refusal**: Mandatory refusal guardrail triggers safety cards if retrieval confidence drops below **65%** or if the query is out-of-domain or adversarial.
* **Request Information / Knowledge Need Desk**: Operators log unmet troubleshooting needs directly from the shop floor. Submitting automatically generates a draft cue in the Senior Superintendent's review queue.
* **Capacity Catalog**: Browse available regional machine capacity and equipment capabilities in read-only mode.

---

## 🌟 Core Production Capabilities

### 1. Input & Structuring / AI Mentor
* **Multilingual Speech Ingestion**: Supports phonetic nuances and vernacular technical terms across 5 Indian languages.
* **Granular Chunk-per-Step Vector Index**: Every operational procedure is indexed at the individual step level rather than as whole documents, ensuring pinpoint precision in responses.
* **Closed-Loop Knowledge Desk**: Unanswered operator questions become actionable draft cues for senior supervisors, closing the factory tacit knowledge loop.

### 2. Capacity Marketplace
* **Regional Equipment Network**: Listings for CNC Lathes, 5-Axis VMC Milling Centers, Hydraulic Presses, and Fiber Laser Cutters.
* **Instant Quote Estimator**: Cost estimation incorporating machine complexity, setup overhead, hourly rates, and rush multipliers.
* **5-Stage Escrow Protection**: Milestone tracking (`Requested` → `Accepted` → `Funded Escrow` → `In Progress` → `Completed` → `Payment Released`) with simulated UPI escrow.
* **Trust & Performance Telemetry**: Machine ratings, on-time delivery percentages, and verified reviews.

### 3. Sustainability Advisor
* **Utility Bill OCR Engine**: Automatically extracts Peak Demand (kVA), Total Energy (kWh), Billing Demand, and Power Factor from industrial utility bills.
* **Circular ESG Resilience Score (74/100)**: Evaluates energy efficiency, capacity utilization, and carbon management.
* **Time-of-Day (TOD) Tariff Optimization**: Actionable recommendations for shifting peak loads to night tariffs and installing capacitor banks to eliminate power factor penalties.
* **SIDBI 4E Green Finance Report**: One-click downloadable audit-ready report calibrated to official Bureau of Energy Efficiency (BEE) and Central Electricity Authority (CEA) emission factors (0.716 kg CO₂/kWh).

---

## 📐 Strict Engineering Knowledge Schema

Every captured voice note is converted into a normalized, type-safe schema before indexing:

```json
{
  "task": "CNC Lathe Turret Alignment & Zero-Point Dial Calibration",
  "machine_or_area": "CNC Turning Center (Lathe DX-200, Bay 3)",
  "machine_tag": "CNC Lathe DX-200",
  "steps": [
    "Power off main spindle drive and engage the emergency interlock before touching the turret face.",
    "Clean the turret mounting disc using lint-free isopropylic wipes to remove trapped brass chips.",
    "Mount the 0.001mm dial test indicator (DTI) on the spindle nose chuck and sweep the radial face.",
    "Torque the M10 bolts diagonally in two passes: first pass to 35 Nm, final pass to 70 Nm with a calibrated torque wrench."
  ],
  "warnings": [
    "CRITICAL: Never adjust the turret while hydraulic clamp pressure is active — this can shatter curvic coupling teeth.",
    "Do not use steel hammers on the turret housing or dowel pins."
  ],
  "tools_required": [
    "0.001mm magnetic base dial test indicator (DTI)",
    "Brass drift hammer (500g)",
    "Calibrated torque wrench (10-100 Nm range)"
  ],
  "common_mistakes": [
    "Tightening retaining bolts sequentially in a circle instead of a star/diagonal pattern."
  ],
  "worker_name": "Ramesh Kumar",
  "worker_role": "Senior Tool & Die Machinist (22 yrs experience)",
  "language": "English",
  "status": "verified",
  "recorded_at": "2026-09-16T08:30:00.000Z",
  "verified_by": "Senior Plant Superintendent",
  "version": 1
}
```

---

## 🛠️ Technology Stack

| Layer | Component | Technologies Used |
| :--- | :--- | :--- |
| **Frontend** | Single Page Application | React 18, Vite 6, TypeScript 5.7, Tailwind CSS, Lucide Icons, Canvas Confetti |
| **Backend** | REST API Server | Node.js (ESM), Express 4, Multer, TSX Watch, CORS |
| **AI / Multimodal** | LLM, Vision & Speech | Google Gemini 3.6 Flash / Flash Latest (Audio Transcription, Vision, Strict JSON Mode) |
| **Vector Store** | In-Memory Embeddings | Cosine Similarity Vector Index with Step Chunking, Domain Normalization & 65% Confidence Guardrail |
| **Verification Suite**| Automated Benchmark | 24-Point Comprehensive In-Domain & Adversarial Test Suite (`/api/eval/run`) |

---

## 🚀 Local Installation & Quickstart

### Prerequisites
* **Node.js**: v18.0.0 or higher
* **npm**: v9.0.0 or higher
* **Gemini API Key**: Obtain a key from [Google AI Studio](https://aistudio.google.com/)

### 1. Clone & Configure Environment
```bash
# Clone the repository
git clone https://github.com/your-org/suvidha.git
cd suvidha

# Copy the environment example file
cp .env.example .env
```

Edit `.env` and provide your Gemini API key:
```env
PORT=3001
GEMINI_API_KEY=your_actual_gemini_api_key_here
VITE_API_URL=http://localhost:3001/api
```

### 2. Install Dependencies
```bash
# Install root and backend dependencies
npm install

# Install frontend dependencies
npm --prefix frontend install
```

### 3. Build & Typecheck
```bash
# Verify backend TypeScript compilation (0 errors)
npm run build:backend

# Verify frontend production build (0 errors)
npm run build:frontend
```

### 4. Start the Application
```bash
# Launch both backend and frontend concurrently
npm run dev
```

* **Frontend UI**: [http://localhost:5173](http://localhost:5173)
* **Backend API Health**: [http://localhost:3001/api/health](http://localhost:3001/api/health)
* **Automated Evaluation Benchmark**: [http://localhost:3001/api/eval/run](http://localhost:3001/api/eval/run)

---

## 🧪 Running the 24-Point Automated Evaluation Benchmark

To run the complete automated evaluation benchmark directly from the CLI:

```bash
npm run test:eval
```

**Target Benchmark Performance**:
* **Test Cases**: 24 / 24 Passed (100% Success)
* **Average Latency**: < 200 ms
* **Evaluation Categories**:
  1. *Procedural Precision Benchmarks* (Lathe, Injection Molding, Hydraulic Press, Boiler TDS)
  2. *Multilingual Procedural Retrieval* (Hindi, Marathi, Hinglish)
  3. *Adversarial Out-of-Domain Refusal Guardrails* (Automated 65% confidence cap enforcement)
  4. *Senior Verification & Draft Isolation* (Draft quarantine validation)
  5. *Multimodal Vision Diagnostics* (Defect photos vs. unrelated image refusals)
  6. *Cross-Module Energy & Job Costing* (Run-hour to carbon emissions linkage)
  7. *CBAM Scope 2 Exposure & SIDBI Scheme Matcher*
  8. *Capacity Marketplace Trust & UPI Escrow Lifecycle*
