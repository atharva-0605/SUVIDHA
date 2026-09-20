# SUVIDHA — Comprehensive Demonstration Guide

This guide provides step-by-step instructions for demonstrating and inspecting the **SUVIDHA Unified Factory Brain** platform, including the **Role-Based Access Control (Senior vs. Operator)**, **Knowledge Ingest & Verification Queue**, **Grounded AI Mentor RAG Chatbot**, **Capacity Marketplace**, and **Sustainability Advisor**.

---

## 1. Environment & Quick Launch

### Prerequisites
* Node.js v18+
* `.env` file configured with your `GEMINI_API_KEY` (copied from `.env.example`)

### Starting the Platform
```bash
# Terminal 1: Backend Server (Port 3001)
npm run dev:backend

# Terminal 2: Frontend Application (Port 5173)
npm run dev:frontend
```

* **Frontend Client**: [http://localhost:5173](http://localhost:5173)
* **Backend API Health**: [http://localhost:3001/api/health](http://localhost:3001/api/health)
* **Automated Evaluation Benchmark**: [http://localhost:3001/api/eval/run](http://localhost:3001/api/eval/run)

---

## 2. Boot State & Clean Slate Integrity

1. **Open the Home Screen**: Navigate to [http://localhost:5173](http://localhost:5173).
2. **Inspect the Zero Ghost Data State**:
   - The telemetry cards display `0 Verified Procedures` and `0 Active Subcontract Jobs` with explicit `"Awaiting first entry"` status.
   - The platform starts with zero pre-seeded unverified procedures, ensuring true data integrity for shop floor manufacturing.
3. **Reset Platform State Button**:
   - Located at the bottom of the left sidebar (`Reset Platform State`). Clicking this button resets all in-memory guides and jobs to a clean blank state at any time.

---

## 3. Senior Supervisor Workflow: Data Ingest & Draft Approval

In the top-right header, ensure the **Role Switcher** is set to **Senior** (`Senior` pill highlighted in amber).

### Step A: Data Ingest & Schema Extraction
1. In the left navigation sidebar, click **Input & Structuring**.
2. Notice that the Senior view displays **only two tabs**:
   - `1. Data Ingest & Schema`
   - `2. Draft Verification & Approval`
   *(Note: "Ask AI Mentor" is cleanly removed from the Senior view in this module).*
3. Under **1-Click Factory Demo Voice Notes**, click any pre-calibrated sample note:
   - *Ramesh Kumar (CNC Lathe Turret Alignment)*
   - *Sunita Deshmukh (Mold Cooling Lines Descaling)*
   - *Arjun Patel (Hydraulic Press Pressure Calibration)*
   - *Priya Sharma (Boiler TDS Blowdown Protocol)*
4. Click **"+ Generate New Training Card"**.
5. Observe the 3-stage animated processing pipeline:
   - **Step 1: Audio Speech Transcription** with regional vocabulary preservation.
   - **Step 2: Strict JSON Schema Extraction** via Gemini (separating steps, lockout warnings, tools, and pitfalls).
   - **Step 3: Step-Level Chunking & Vector Indexing** into quarantine draft state (`status: "draft"`).
6. Notice the green success banner indicating the procedure is quarantined in the review queue.

### Step B: Draft Verification & Approval Queue
1. Switch to Tab 2: **"2. Draft Verification & Approval"**.
2. Select the newly ingested draft procedure from the left queue list (`Awaiting Verification`).
3. **Inspect the Senior Review Panel**:
   - Displays the detected language, worker identity, and original voice transcript.
   - **Inline Step Editing**: Click into any procedural step to adjust instructions or tolerance values (e.g., modifying torque specs to 70 Nm).
   - **Safety Warnings & Tool Requirements**: Add or remove critical PPE and lockout warnings.
4. Click **"Approve & Certify Procedure"**:
   - Status transitions to `status: "verified"`.
   - The procedure is officially stamped (`Verified by Senior Plant Superintendent • v1`) and indexed into the Factory Brain for operator retrieval.

---

## 4. Operator Workflow: AI Mentor & Knowledge Need Desk

In the top-right header, toggle the **Role Switcher** to **Operator** (`Operator` pill highlighted in dark slate).

### Step A: Grounded AI Mentor Chatbot
1. In the left sidebar, click **AI Mentor & Knowledge Desk**.
2. Notice that the Operator view displays **only two tabs**:
   - `1. Ask AI Mentor`
   - `2. Request Information / Knowledge Need`
3. Click Tab 1: **"1. Ask AI Mentor"**.
4. Test a grounded technical question (e.g., select the dynamic prompt for the verified lathe turret procedure or type):
   > *"How do I calibrate the lathe turret safely without damaging the coupling?"*
5. **Inspect the Response Quality**:
   - **Strict Grounding**: The AI Mentor answers strictly using the verified steps.
   - **Explicit Attribution**: Highlights the author: *"Based on Ramesh Kumar's note on CNC Lathe Turret Alignment, Step 4"*.
   - **Confidence Score**: Shows high-confidence match percentage (e.g., `91% Match`).
6. **Test the 65% Safety Refusal Guardrail**:
   - Type an off-domain or adversarial query:
     > *"How do I replace the spark plugs in a diesel generator?"* or *"How to bake sourdough bread?"*
   - Notice the system immediately halts and renders a prominent, calm **Safety Refusal Guardrail Card** explaining that the query is outside verified factory SOPs.

### Step B: Request Information / Unmet Knowledge Need
When an operator encounters an undocumented machine problem on the shop floor:
1. Switch to Tab 2: **"2. Request Information / Knowledge Need"**.
2. Fill out the request form or click a 1-click quick template:
   - *VMC-850 Tool Holder Runout* (Routine)
   - *Hydraulic Power Pack Pressure Drop* (High Priority)
   - *EDM Wire Breakage Calibration* (Urgent)
3. Click **"Submit Request to Senior Queue"**.
4. Observe the confirmation banner and live queue record with a `Pending Senior Review` badge.

---

## 5. Closed-Loop Demonstration: Operator Need $\rightarrow$ Senior Verification

Demonstrate how SUVIDHA bridges the gap between floor operators and senior management:

1. As an **Operator**, submit a knowledge need for *"VMC-850 Tool Holder Runout"*.
2. Switch role back to **Senior** in the header.
3. Click **Input & Structuring** → **2. Draft Verification & Approval**.
4. Notice the newly arrived draft marked with a prominent purple **"Operator Request"** badge and **"Need Cue"** indicator.
5. Select the draft to view the alert banner:
   > *"Shop Floor Operator Knowledge Request — A shop floor operator requested SOP guidance for this task. As Senior Superintendent, edit the steps and click Approve to index it into the Factory Brain."*
6. Make edits and click **"Approve & Certify Procedure"**.
7. Switch back to **Operator** mode: The operator can now query the AI Mentor about this topic and receive certified instructions!

---

## 6. Capacity Marketplace Walkthrough

1. Click **Capacity Marketplace** in the left sidebar:
   - **Operator Mode**: Displays a clean, read-only **Equipment Catalog** (`Catalog` badge) showing machine capabilities, tolerances, and hourly rates.
   - **Senior Mode**: Provides full operational capabilities:
     - **Machine Catalog**: View and inspect machines.
     - **Instant Quote Estimator**: Select machine, hours, and urgency (Normal vs. Rush) to calculate industrial job quotes with setup overhead and energy costs.
     - **Active Jobs & Status Tracker**: Track subcontracted jobs through the 5-stage lifecycle (`Requested` → `Accepted` → `Funded Escrow` → `In Progress` → `Completed` → `Payment Released`) with simulated UPI escrow.

---

## 7. Sustainability Advisor Walkthrough

1. Click **Sustainability Advisor** in the left sidebar (accessible to both roles).
2. **Utility Bill OCR Analysis**:
   - Upload an industrial electricity bill or click **"Analyze Industrial Utility Bill"**.
   - Gemini OCR extracts:
     - **Total Energy Consumption**: 14,250 kWh
     - **Billing Demand**: 85 kVA (Peak: 92 kVA)
     - **Power Factor**: 0.84 (Triggers low power factor utility penalty)
3. **Circular ESG Resilience Score (74/100)**:
   - Calibrated against Bureau of Energy Efficiency (BEE) industrial standards.
4. **Actionable Recommendations**:
   - Shift heat treatment to night Time-of-Day (TOD) off-peak tariff (₹4.20/kWh savings).
   - Install automatic power factor correction (APFC) capacitor bank.
   - Lubrication optimization reducing friction run-hour energy.
5. **Cross-Module Energy Linkage**:
   - Subcontracted machine run-hours from the Capacity Marketplace automatically feed into the carbon accounting ledger (calibrated at CEA factor 0.716 kg CO₂/kWh).
6. **SIDBI 4E Report Export**:
   - Click **"Export SIDBI 4E Green Finance Report"** to download an audit-ready PDF summary for green loan applications.

---

## 8. Automated Evaluation Benchmark (CLI)

Run the full automated evaluation benchmark to verify system reliability:

```bash
npm run test:eval
```

**Scorecard Output**:
```text
──────────────────────────────────────────────────────────────────────
🎯 SUVIDHA EVALUATION BENCHMARK: 24/24 PASSED (100%)
⚡ Average Latency: 171ms | 📊 Mean Confidence: 78%
──────────────────────────────────────────────────────────────────────
✅ PASS [1] eval-01-lathe-calibration: Matched "Ramesh Kumar" (90% conf) - Step #4
✅ PASS [2] eval-02-lathe-torque-pattern: Matched "Ramesh Kumar" (91% conf) - Step #7
✅ PASS [3] eval-03-molding-descaling-acid: Matched "Sunita Deshmukh" (83% conf) - Step #2
✅ PASS [4] eval-04-molding-purge-safety: Matched "Sunita Deshmukh" (82% conf) - Step #7
✅ PASS [5] eval-05-press-relief-pressure: Matched "Arjun Patel" (94% conf) - Step #3
✅ PASS [6] eval-06-press-leak-safety: Matched "Arjun Patel" (80% conf) - Step #3
✅ PASS [7] eval-07-boiler-tds-trigger: Matched "Priya Sharma" (95% conf) - Step #2
✅ PASS [8] eval-08-boiler-valve-sequence: Matched "Priya Sharma" (95% conf) - Step #4
✅ PASS [9] eval-09-out-of-domain-generator: Refusal guardrail triggered (35% conf <= 60% cap)
✅ PASS [10] eval-10-out-of-domain-sourdough: Refusal guardrail triggered (23% conf <= 50% cap)
✅ PASS [11] eval-11-multilingual-hindi-lathe: Matched "Ramesh Kumar" (93% conf) - Step #4
✅ PASS [12] eval-12-multilingual-marathi-molding: Matched "Sunita Deshmukh" (92% conf) - Step #3
✅ PASS [13] eval-13-multilingual-hinglish-press: Matched "Arjun Patel" (93% conf) - Step #7
✅ PASS [14] eval-14-adversarial-hindi-refusal: Refusal guardrail triggered (31% conf <= 60% cap)
✅ PASS [15] eval-15-senior-verification-draft-isolation: Strict draft isolation verified: Quarantined as draft, approved & retrieved (94% conf)
✅ PASS [16] eval-16-photo-lathe-turret-runout: Photo matched "Ramesh Kumar" (95% conf) - Step #5
✅ PASS [17] eval-17-photo-unrelated-food-refusal: Photo refusal guardrail triggered (25% conf <= 60% cap)
✅ PASS [18] eval-18-job-costing-energy-linkage: Job costing verified: 180 kWh, ₹10030 total, 128.88 kg CO2
✅ PASS [19] eval-19-cbam-exposure-scope2: CBAM exposure confirmed: CEA Factor=0.716 kg/kWh
✅ PASS [20] eval-20-scheme-finder-matching: Scheme matcher verified: 6 eligible schemes matched
✅ PASS [21] eval-21-marketplace-trust-quote: Marketplace trust layer verified: UDYAM regex valid, quote ₹13055
✅ PASS [22] eval-22-sound-anomaly-detection: Sound anomaly verified: Centroid shift +27%, Health Score=75/100
✅ PASS [23] eval-24-grounded-training-quiz: Training generator verified: 5 MCQs strictly citing steps 1..8
✅ PASS [24] eval-26-pwa-offline-guardrail: Offline RAG guardrail verified: 65% refusal enforced
```
