import React, { useState } from 'react';
import { 
  Mic, 
  Layers, 
  Leaf, 
  Sparkles, 
  CheckCircle2, 
  Database, 
  Cpu, 
  Bot, 
  Clock, 
  FileText, 
  ShieldCheck,
  Zap,
  TrendingDown,
  Info
} from 'lucide-react';

interface SharedDataLayerDiagramProps {
  activeWorkflow?: 'knowledge' | 'marketplace' | 'sustainability';
  onSelectWorkflow?: (workflow: 'knowledge' | 'marketplace' | 'sustainability') => void;
}

export const SharedDataLayerDiagram: React.FC<SharedDataLayerDiagramProps> = ({
  activeWorkflow = 'knowledge',
  onSelectWorkflow,
}) => {
  const [internalWorkflow, setInternalWorkflow] = useState<'knowledge' | 'marketplace' | 'sustainability'>('knowledge');

  const currentWorkflow = activeWorkflow || internalWorkflow;
  const setWorkflow = (wf: 'knowledge' | 'marketplace' | 'sustainability') => {
    setInternalWorkflow(wf);
    if (onSelectWorkflow) onSelectWorkflow(wf);
  };

  return (
    <div className="w-full p-7 sm:p-8 rounded-3xl bg-gradient-to-b from-white via-white to-slate-50/70 border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)]">
      
      {/* Header & Interactive Workflow Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 mb-6 border-b border-gray-100">
        <div>
          <div className="flex items-center space-x-2 text-amber-700 font-mono text-xs uppercase tracking-wider font-bold">
            <Sparkles className="w-4 h-4 text-amber-600 animate-pulse" />
            <span>Interactive Data Architecture</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight mt-1">
            Shared Data Layer Architecture
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Select a module to inspect its dedicated data flow, AI transformation pipeline, and shared data layer link:
          </p>
        </div>

        {/* 3 Workflow Switcher Tabs */}
        <div className="flex flex-wrap gap-2 bg-slate-100/80 p-1.5 rounded-full border border-slate-200/80">
          <button
            onClick={() => setWorkflow('knowledge')}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-all duration-300 ease-in-out flex items-center space-x-2 cursor-pointer btn-scale ${
              currentWorkflow === 'knowledge'
                ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/25'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>1. Knowledge & RAG</span>
          </button>

          <button
            onClick={() => setWorkflow('marketplace')}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-all duration-300 ease-in-out flex items-center space-x-2 cursor-pointer btn-scale ${
              currentWorkflow === 'marketplace'
                ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/25'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>2. Marketplace</span>
          </button>

          <button
            onClick={() => setWorkflow('sustainability')}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-all duration-300 ease-in-out flex items-center space-x-2 cursor-pointer btn-scale ${
              currentWorkflow === 'sustainability'
                ? 'bg-teal-600 text-white shadow-sm shadow-teal-600/25'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Leaf className="w-4 h-4" />
            <span>3. Sustainability</span>
          </button>
        </div>
      </div>

      {/* DIAGRAM 1: KNOWLEDGE CAPTURE & RAG WORKFLOW */}
      {currentWorkflow === 'knowledge' && (
        <div className="space-y-6 animate-fade-in">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
              Module 1 Workflow: Spoken Tacit Knowledge to Grounded AI Mentor
            </span>
            <div className="flex items-center space-x-1.5 text-xs text-amber-700 font-mono">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              <span>Real-Time Cosine RAG Engine</span>
            </div>
          </div>

          {/* Animated SVG Pipeline Flow Bar */}
          <div className="hidden md:block relative h-2 overflow-hidden rounded-full bg-amber-50 border border-amber-200/60">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 600 6">
              <line x1="0" y1="3" x2="600" y2="3" stroke="#F59E0B" strokeWidth="4" className="animate-flow-dash" />
            </svg>
          </div>

          {/* 4-Stage Horizontal Pipeline with Card Lift and Stagger */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 relative">
            
            {/* Stage 1: Senior Worker Audio */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-slate-50/60 border border-gray-100 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 text-xs font-bold font-mono flex items-center justify-center">
                  01
                </span>
                <Mic className="w-4 h-4 text-amber-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">Voice Note Ingestion</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Senior operator records shop-floor audio notes (dial calibration, coolant flushing, pressure reset).
                </p>
              </div>
              <div className="text-[11px] font-mono text-amber-800 bg-amber-50 p-1.5 rounded-lg border border-amber-200 flex items-center justify-between">
                <span>MediaRecorder API</span>
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              </div>
            </div>

            {/* Stage 2: Multimodal Schema Extractor */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-slate-50/60 border border-gray-100 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 text-xs font-bold font-mono flex items-center justify-center">
                  02
                </span>
                <Cpu className="w-4 h-4 text-amber-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">Schema Structuring</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Gemini 3.6 Flash normalizes speech into strict JSON: steps, lockout warnings, tools, and operator pitfalls.
                </p>
              </div>
              <div className="text-[11px] font-mono text-emerald-800 bg-emerald-50 p-1.5 rounded-lg border border-emerald-200 flex items-center justify-between">
                <span>JSON Mode Guaranteed</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              </div>
            </div>

            {/* Stage 3: Step-Level Chunk Vector Index */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-slate-50/60 border border-gray-100 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 text-xs font-bold font-mono flex items-center justify-center">
                  03
                </span>
                <Database className="w-4 h-4 text-amber-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">Vector Indexing</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Decomposes into step chunks with TF-IDF domain weighting + Cosine similarity retrieval space.
                </p>
              </div>
              <div className="text-[11px] font-mono text-sky-800 bg-sky-50 p-1.5 rounded-lg border border-sky-200">
                Step-Level Granularity
              </div>
            </div>

            {/* Stage 4: Grounded AI Mentor + Refusal Guardrail */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-amber-50/20 border border-amber-300 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-amber-500 text-white text-xs font-bold font-mono flex items-center justify-center shadow-xs">
                  04
                </span>
                <Bot className="w-4 h-4 text-amber-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">Grounded RAG Mentor</h4>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  Answers junior staff queries with exact worker citations and safe refusal when score &lt; 65%.
                </p>
              </div>
              <div className="text-[11px] font-mono text-amber-900 bg-amber-100/70 p-1.5 rounded-lg border border-amber-300 font-bold flex items-center justify-between">
                <span>65% Safety Guardrail</span>
                <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
              </div>
            </div>

          </div>

          {/* Shared Data Layer Connection Banner */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50/70 via-white to-slate-50/70 border border-amber-200 flex items-start space-x-2.5 text-xs text-slate-700 shadow-2xs">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Cross-Module Linkage:</strong> Maintenance protocols captured here (e.g. lathe lubrication & alignment) directly lower machine idling power draw in the <strong>Sustainability Advisor</strong> and calibrate machine wear in the <strong>Capacity Marketplace</strong>.
            </span>
          </div>
        </div>
      )}

      {/* DIAGRAM 2: CAPACITY MARKETPLACE WORKFLOW */}
      {currentWorkflow === 'marketplace' && (
        <div className="space-y-6 animate-fade-in">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-sky-800 bg-sky-50 px-3 py-1 rounded-full border border-sky-200">
              Module 2 Workflow: Idle Machine Hours to Collaborative Production
            </span>
            <div className="flex items-center space-x-1.5 text-xs text-sky-700 font-mono">
              <span className="w-2 h-2 rounded-full bg-sky-500 animate-ping" />
              <span>Regional SME Capacity Router</span>
            </div>
          </div>

          {/* Animated SVG Pipeline Flow Bar */}
          <div className="hidden md:block relative h-2 overflow-hidden rounded-full bg-sky-50 border border-sky-200/60">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 600 6">
              <line x1="0" y1="3" x2="600" y2="3" stroke="#0284C7" strokeWidth="4" className="animate-flow-dash" />
            </svg>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            
            {/* Step 1 */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-slate-50/60 border border-gray-100 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-sky-100 text-sky-800 text-xs font-bold font-mono flex items-center justify-center">
                  01
                </span>
                <Clock className="w-4 h-4 text-sky-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">Idle Run-Hour Telemetry</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Machines log unutilized shift hours (night slots, weekend buffers) across regional factories.
                </p>
              </div>
              <div className="text-[11px] font-mono text-sky-800 bg-sky-50 p-1.5 rounded-lg border border-sky-200">
                12 Regional SME Nodes
              </div>
            </div>

            {/* Step 2 */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-slate-50/60 border border-gray-100 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-sky-100 text-sky-800 text-xs font-bold font-mono flex items-center justify-center">
                  02
                </span>
                <Layers className="w-4 h-4 text-sky-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">AI Compatibility Matching</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Matches job specifications against tool tonnage, axis travel, operator availability, and distance.
                </p>
              </div>
              <div className="text-[11px] font-mono text-slate-700 bg-white p-1.5 rounded-lg border border-slate-200">
                Capability & Radius Matcher
              </div>
            </div>

            {/* Step 3 */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-slate-50/60 border border-gray-100 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-sky-100 text-sky-800 text-xs font-bold font-mono flex items-center justify-center">
                  03
                </span>
                <Zap className="w-4 h-4 text-sky-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">Slot Reservation Modal</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  SMEs reserve certified machine hours on-demand with transparent hourly tariffs without capex expense.
                </p>
              </div>
              <div className="text-[11px] font-mono text-emerald-800 bg-emerald-50 p-1.5 rounded-lg border border-emerald-200">
                Hourly Tariff & Overtime Offset
              </div>
            </div>

            {/* Step 4 */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-sky-50/20 border border-sky-300 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-sky-600 text-white text-xs font-bold font-mono flex items-center justify-center">
                  04
                </span>
                <CheckCircle2 className="w-4 h-4 text-sky-700" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">Contract & Telemetry Link</h4>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  Executed run-hours sync back into the shared data layer to verify electrical usage & carbon footprints.
                </p>
              </div>
              <div className="text-[11px] font-mono text-sky-900 bg-sky-100/70 p-1.5 rounded-lg border border-sky-300 font-bold">
                Run-Hour Auditing Active
              </div>
            </div>

          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-r from-sky-50/70 via-white to-slate-50/70 border border-sky-200 flex items-start space-x-2.5 text-xs text-slate-700 shadow-2xs">
            <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <span>
              <strong>Cross-Module Linkage:</strong> Shift bookings dynamically update factory connected load and peak demand data inside the <strong>Sustainability Advisor</strong> for Time-of-Day (TOD) bill optimization.
            </span>
          </div>
        </div>
      )}

      {/* DIAGRAM 3: SUSTAINABILITY ADVISOR WORKFLOW */}
      {currentWorkflow === 'sustainability' && (
        <div className="space-y-6 animate-fade-in">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-teal-800 bg-teal-50 px-3 py-1 rounded-full border border-teal-200">
              Module 3 Workflow: Industrial Utility Billing to Green Finance Audit
            </span>
            <div className="flex items-center space-x-1.5 text-xs text-teal-700 font-mono">
              <span className="w-2 h-2 rounded-full bg-teal-500 animate-ping" />
              <span>SIDBI 4E Resilience Pipeline</span>
            </div>
          </div>

          {/* Animated SVG Pipeline Flow Bar */}
          <div className="hidden md:block relative h-2 overflow-hidden rounded-full bg-teal-50 border border-teal-200/60">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 600 6">
              <line x1="0" y1="3" x2="600" y2="3" stroke="#0D9488" strokeWidth="4" className="animate-flow-dash" />
            </svg>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            
            {/* Step 1 */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-slate-50/60 border border-gray-100 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-teal-100 text-teal-800 text-xs font-bold font-mono flex items-center justify-center">
                  01
                </span>
                <FileText className="w-4 h-4 text-teal-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">Utility Bill OCR Ingestion</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Extracts billed demand (kVA), kWh consumption, and power factor penalty from utility bills.
                </p>
              </div>
              <div className="text-[11px] font-mono text-teal-800 bg-teal-50 p-1.5 rounded-lg border border-teal-200">
                MSEDCL / State DISCOM OCR
              </div>
            </div>

            {/* Step 2 */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-slate-50/60 border border-gray-100 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-teal-100 text-teal-800 text-xs font-bold font-mono flex items-center justify-center">
                  02
                </span>
                <Sparkles className="w-4 h-4 text-teal-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">ESG Resilience Index</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Computes single composite 74/100 score weighing energy efficiency, idle run drag, and carbon avoided.
                </p>
              </div>
              <div className="text-[11px] font-mono text-slate-700 bg-white p-1.5 rounded-lg border border-slate-200">
                Weighted Algorithmic Index
              </div>
            </div>

            {/* Step 3 */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-slate-50/60 border border-gray-100 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-teal-100 text-teal-800 text-xs font-bold font-mono flex items-center justify-center">
                  03
                </span>
                <TrendingDown className="w-4 h-4 text-teal-600" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">Actionable Interventions</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Generates 3 concrete industrial recommendations (capacitor bank PF correction, off-peak shift, lubrication).
                </p>
              </div>
              <div className="text-[11px] font-mono text-emerald-800 bg-emerald-50 p-1.5 rounded-lg border border-emerald-200">
                ₹42,000 / mo Savings
              </div>
            </div>

            {/* Step 4 */}
            <div className="p-5 rounded-2xl bg-gradient-to-b from-white to-teal-50/20 border border-teal-300 flex flex-col justify-between space-y-3 card-lift shadow-xs">
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-teal-600 text-white text-xs font-bold font-mono flex items-center justify-center">
                  04
                </span>
                <ShieldCheck className="w-4 h-4 text-teal-700" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900">Exportable Green Audit</h4>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  Generates an exportable PDF audit complying with SIDBI 4E green finance guidelines for interest concessions.
                </p>
              </div>
              <div className="text-[11px] font-mono text-teal-900 bg-teal-100/70 p-1.5 rounded-lg border border-teal-300 font-bold">
                150 bps Loan Concession
              </div>
            </div>

          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-50/70 via-white to-slate-50/70 border border-teal-200 flex items-start space-x-2.5 text-xs text-slate-700 shadow-2xs">
            <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <span>
              <strong>Cross-Module Linkage:</strong> Incorporates procedural efficiency tips from <strong>Knowledge Capture</strong> and utilization telemetry from the <strong>Capacity Marketplace</strong> to dynamically recalculate carbon avoidance (14.8 Tons/yr).
            </span>
          </div>
        </div>
      )}

    </div>
  );
};
