import React, { useState, useEffect } from 'react';
import { 
  Mic, 
  Layers, 
  Leaf, 
  ArrowRight, 
  ShieldCheck,
  CheckCircle2,
  Clock,
  Zap,
  Info
} from 'lucide-react';
import { SharedDataLayerDiagram } from '../components/SharedDataLayerDiagram';
import suvidhaLogo from '../assets/suvidha-logo.svg';
import { getGuides, getAllJobs } from '../utils/api';
import { ScreenId } from '../components/Sidebar';

interface HomeScreenProps {
  onNavigate: (screen: ScreenId) => void;
  currentRole?: 'senior' | 'operator';
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ 
  onNavigate, 
  currentRole = 'senior',
}) => {
  const [selectedWorkflow, setSelectedWorkflow] = useState<'knowledge' | 'marketplace' | 'sustainability'>('knowledge');
  const [guidesCount, setGuidesCount] = useState<number>(0);
  const [jobsCount, setJobsCount] = useState<number>(0);

  useEffect(() => {
    getGuides()
      .then((data) => {
        const verified = (data.guides || []).filter((g) => g.status === 'verified');
        setGuidesCount(verified.length);
      })
      .catch((err) => console.warn('Could not fetch guides count:', err));

    getAllJobs()
      .then((data) => {
        setJobsCount((data.jobs || []).length);
      })
      .catch((err) => console.warn('Could not fetch jobs count:', err));
  }, []);

  const handleModuleCardClick = (module: 'knowledge' | 'marketplace' | 'sustainability') => {
    setSelectedWorkflow(module);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-16 animate-fade-in">
      
      {/* Hero Section with Generous Spacing and Premium Typography */}
      <section className="text-center max-w-4xl mx-auto pt-6 sm:pt-10">
        
        {/* Large Breathing Heading with Integrated SUVIDHA Symbol */}
        <div className="flex items-center justify-center mb-6 animate-hero-title">
          <img 
            src={suvidhaLogo} 
            alt="SUVIDHA Symbol" 
            className="w-12 h-12 sm:w-16 sm:h-16 lg:w-20 lg:h-20 mr-4 sm:mr-6 object-contain shrink-0 logo-spin-hover"
          />
          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-gray-950 font-sans leading-none">
            SUVIDHA
          </h1>
        </div>

        {/* Tagline */}
        <p className="text-xl sm:text-2xl font-bold text-amber-700 mb-8 max-w-3xl mx-auto leading-relaxed animate-hero-subtitle">
          One platform. One shared brain. Three ways to help every MSME survive and grow.
        </p>

        {/* Framing Paragraph with Generous Spacing & Depth */}
        <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-b from-white to-slate-50/70 border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] max-w-3xl mx-auto text-left sm:text-center mb-10 animate-hero-desc">
          <p className="text-base sm:text-lg text-slate-700 leading-relaxed font-normal">
            "Most Industry 4.0 tools solve one MSME problem in isolation. Suvidha unifies workforce knowledge, machine capacity, and sustainability reporting into a single interoperable platform — because in a real factory, these problems are never separate."
          </p>
        </div>

        {/* Actionable Buttons with Fully Rounded Contemporary Aesthetic & Press Feedback */}
        <div className="flex flex-wrap items-center justify-center gap-4 animate-hero-cta">
          {currentRole === 'senior' ? (
            <button
              onClick={() => onNavigate('knowledge')}
              className="px-8 py-3.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-md shadow-amber-500/25 transition-all duration-300 ease-in-out flex items-center space-x-2.5 cursor-pointer btn-scale cta-btn-amber"
            >
              <span>Launch Input & Structuring</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
            </button>
          ) : (
            <>
              <button
                onClick={() => onNavigate('knowledge')}
                className="px-8 py-3.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-md shadow-amber-500/25 transition-all duration-300 ease-in-out flex items-center space-x-2.5 cursor-pointer btn-scale cta-btn-amber"
              >
                <span>Ask AI Mentor & Request Info</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
              <button
                onClick={() => onNavigate('marketplace')}
                className="px-8 py-3.5 rounded-full bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-md shadow-sky-600/25 transition-all duration-300 ease-in-out flex items-center space-x-2.5 cursor-pointer btn-scale"
              >
                <span>Browse Capacity (Catalog)</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </>
          )}
        </div>

      </section>

      {/* Three Main Module Cards */}
      <section className="space-y-4">
        <div className="text-center max-w-xl mx-auto">
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-700">
            Integrated Solution Modules
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-gray-900 mt-1 tracking-tight">
            Core Production Capabilities
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Click any card to inspect its specific interactive workflow diagram below:
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
          
          {/* Card 1: Input & Structuring (renamed from Knowledge Capture) */}
          <div 
            onClick={() => handleModuleCardClick('knowledge')}
            className={`p-7 rounded-3xl cursor-pointer flex flex-col justify-between border card-lift animate-stagger-1 ${
              selectedWorkflow === 'knowledge'
                ? 'bg-gradient-to-b from-white to-amber-50/30 border-amber-500 shadow-lg shadow-amber-500/10 ring-2 ring-amber-400/20'
                : 'bg-gradient-to-b from-white via-white to-slate-50/60 border-gray-100 hover:border-amber-300 shadow-[0_4px_16px_-2px_rgba(0,0,0,0.04)]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
                  <Mic className="w-6 h-6 text-amber-700" />
                </div>
                <span className="px-3 py-1 text-[10px] font-bold uppercase rounded-full badge-fully-built flex items-center space-x-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Fully Built</span>
                </span>
              </div>

              <div className="text-[11px] font-mono font-bold text-amber-700 uppercase tracking-wider mb-1">
                {currentRole === 'senior' ? 'Tacit Knowledge Structuring & Ingestion' : 'AI Mentor & Operator Helpdesk'}
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">
                {currentRole === 'senior' ? 'Input & Structuring' : 'AI Mentor & Knowledge Desk'}
              </h3>
              <p className="text-sm font-semibold text-amber-900 mb-3 leading-snug">
                {currentRole === 'senior'
                  ? '"Turn a senior worker\'s voice note into a living AI mentor"'
                  : '"Instant SOP assistance & knowledge request desk"'}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed mb-6">
                {currentRole === 'senior'
                  ? 'Ingests raw shop-floor voice notes, extracts strict engineering JSON schemas, chunks step-by-step, and manages the draft verification queue.'
                  : 'Chat with the Grounded AI Mentor with source citations and safety guardrails, or submit structured knowledge needs to senior supervisors.'}
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold text-amber-700 flex items-center space-x-1">
                <span>Inspect Workflow</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate('knowledge');
                }}
                className="px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-all duration-300 ease-in-out cursor-pointer shadow-xs btn-scale"
              >
                {currentRole === 'senior' ? 'Launch Module' : 'Ask AI Mentor'}
              </button>
            </div>
          </div>

          {/* Card 2: Capacity Marketplace */}
          <div 
            onClick={() => handleModuleCardClick('marketplace')}
            className={`p-7 rounded-3xl cursor-pointer flex flex-col justify-between border card-lift animate-stagger-2 ${
              selectedWorkflow === 'marketplace'
                ? 'bg-gradient-to-b from-white to-sky-50/30 border-sky-500 shadow-lg shadow-sky-500/10 ring-2 ring-sky-400/20'
                : 'bg-gradient-to-b from-white via-white to-slate-50/60 border-gray-100 hover:border-sky-300 shadow-[0_4px_16px_-2px_rgba(0,0,0,0.04)]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200/80 flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
                  <Layers className="w-6 h-6 text-sky-700" />
                </div>
                <span className="px-3 py-1 text-[10px] font-bold uppercase rounded-full bg-sky-50 text-sky-700 border border-sky-200 shadow-xs shadow-sky-500/10 flex items-center space-x-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                  <span>Fully Built</span>
                </span>
              </div>

              <div className="text-[11px] font-mono font-bold text-sky-700 uppercase tracking-wider mb-1">
                Collaborative Capacity Exchange
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">
                Capacity Marketplace
              </h3>
              <p className="text-sm font-semibold text-sky-900 mb-3 leading-snug">
                "Share idle machine hours instead of buying new equipment"
              </p>
              <p className="text-xs text-slate-600 leading-relaxed mb-6">
                Connects regional MSMEs across CNC, VMC, press, and laser equipment with capability and distance matching. Real-time run-hours automatically link into the shared data layer.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold text-sky-700 flex items-center space-x-1">
                <span>Inspect Workflow</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate('marketplace');
                }}
                className="px-4 py-2 rounded-full bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-all duration-300 ease-in-out cursor-pointer shadow-xs btn-scale"
              >
                Browse Machines
              </button>
            </div>
          </div>

          {/* Card 3: Sustainability Advisor */}
          <div 
            onClick={() => handleModuleCardClick('sustainability')}
            className={`p-7 rounded-3xl cursor-pointer flex flex-col justify-between border card-lift animate-stagger-3 ${
              selectedWorkflow === 'sustainability'
                ? 'bg-gradient-to-b from-white to-teal-50/30 border-teal-500 shadow-lg shadow-teal-500/10 ring-2 ring-teal-400/20'
                : 'bg-gradient-to-b from-white via-white to-slate-50/60 border-gray-100 hover:border-teal-300 shadow-[0_4px_16px_-2px_rgba(0,0,0,0.04)]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200/80 flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
                  <Leaf className="w-6 h-6 text-teal-700" />
                </div>
                <span className="px-3 py-1 text-[10px] font-bold uppercase rounded-full bg-teal-50 text-teal-700 border border-teal-200 shadow-xs shadow-teal-500/10 flex items-center space-x-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                  <span>Fully Built</span>
                </span>
              </div>

              <div className="text-[11px] font-mono font-bold text-teal-700 uppercase tracking-wider mb-1">
                Automated ESG & Energy Resilience
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">
                Sustainability Advisor
              </h3>
              <p className="text-sm font-semibold text-teal-900 mb-3 leading-snug">
                "One score. One report. Green finance-ready."
              </p>
              <p className="text-xs text-slate-600 leading-relaxed mb-6">
                Transforms industrial utility bills into an actionable 74/100 ESG resilience score, Time-of-Day tariff optimizations, and an exportable SIDBI 4E green finance report.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold text-teal-700 flex items-center space-x-1">
                <span>Inspect Workflow</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate('sustainability');
                }}
                className="px-4 py-2 rounded-full bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-all duration-300 ease-in-out cursor-pointer shadow-xs btn-scale"
              >
                View Dashboard
              </button>
            </div>
          </div>

        </div>
      </section>

      {/* Clean Factory Status & Live Intelligence Overview (Zero Ghost Values) */}
      <section className="p-6 sm:p-8 rounded-3xl bg-white border border-gray-100 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)] space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-amber-700 font-mono text-xs uppercase tracking-wider font-bold">
              <ShieldCheck className="w-4 h-4 text-amber-600" />
              <span>Plant Intelligence & Data Integrity</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black tracking-tight text-gray-900">
              Live Factory Telemetry & Operations State
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              Real-time synchronization across tacit knowledge indexing, regional machine subcontracting, and sustainability metrics.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          
          {/* Card 1: Verified Procedures */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[10px] text-slate-400 font-mono uppercase font-semibold">Verified Procedures</span>
              <div className="text-2xl font-black font-mono text-gray-900 mt-1">
                {guidesCount > 0 ? `${guidesCount} Verified` : '0 Active'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {guidesCount > 0 
                  ? 'Indexed with 65% grounded RAG safety guardrail.'
                  : 'Awaiting first entry. Ingest shop-floor notes to structure knowledge.'
                }
              </p>
            </div>
            {currentRole === 'senior' ? (
              <button
                onClick={() => onNavigate('knowledge')}
                className="text-xs font-bold text-amber-700 hover:text-amber-800 flex items-center space-x-1 cursor-pointer w-fit"
              >
                <span>Record first note</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                onClick={() => onNavigate('knowledge')}
                className="text-xs font-bold text-amber-700 hover:text-amber-800 flex items-center space-x-1 cursor-pointer w-fit"
              >
                <span>Ask AI Mentor or Request Guide</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Card 2: Subcontracted Jobs */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[10px] text-slate-400 font-mono uppercase font-semibold">Active Subcontract Jobs</span>
              <div className="text-2xl font-black font-mono text-gray-900 mt-1">
                {jobsCount > 0 ? `${jobsCount} In Progress` : '0 Active'}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {jobsCount > 0
                  ? 'Tracked across 5-stage milestone progression with UPI escrow.'
                  : 'No active jobs. Book available machine hours to initiate tracking.'
                }
              </p>
            </div>
            <button
              onClick={() => onNavigate('marketplace')}
              className="text-xs font-bold text-sky-700 hover:text-sky-800 flex items-center space-x-1 cursor-pointer w-fit"
            >
              <span>Explore machines</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 3: Energy & Carbon Tracking */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between space-y-3">
            <div>
              <span className="text-[10px] text-slate-400 font-mono uppercase font-semibold">Carbon Accounting</span>
              <div className="text-2xl font-black font-mono text-gray-900 mt-1">
                CEA Calibrated
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Standard grid emission factor (0.716 kg CO₂/kWh) calibrated for Indian industrial zones.
              </p>
            </div>
            <button
              onClick={() => onNavigate('sustainability')}
              className="text-xs font-bold text-teal-700 hover:text-teal-800 flex items-center space-x-1 cursor-pointer w-fit"
            >
              <span>Inspect ESG advisor</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center space-x-2 text-[11px] text-slate-400 pt-1 font-mono">
          <Info className="w-4 h-4 text-slate-400 shrink-0" />
          <span>SUVIDHA Unified Factory Brain · Shared Data Layer Architecture Active</span>
        </div>
      </section>

      {/* Dedicated Workflow Diagrams */}
      <section>
        <SharedDataLayerDiagram
          activeWorkflow={selectedWorkflow}
          onSelectWorkflow={setSelectedWorkflow}
        />
      </section>

    </div>
  );
};
