import React, { useState } from 'react';
import {
  Mic,
  Layers,
  Leaf,
  FileText,
  ShieldCheck,
  Bot,
  Search,
  CalendarCheck,
  ClipboardCheck,
  BarChart3,
  Sliders,
  Download,
  Sparkles,
} from 'lucide-react';

interface SharedDataLayerDiagramProps {
  activeWorkflow?: 'knowledge' | 'marketplace' | 'sustainability';
  onSelectWorkflow?: (workflow: 'knowledge' | 'marketplace' | 'sustainability') => void;
}

type WorkflowKey = 'knowledge' | 'marketplace' | 'sustainability';

interface WorkflowStep {
  num: string;
  title: string;
  description: string;
  tag: string;
  icon: React.ElementType;
}

const WORKFLOWS: Record<
  WorkflowKey,
  {
    label: string;
    subtitle: string;
    badge: string;
    accentLine: string;
    badgeClass: string;
    cardClass: string;
    numClass: string;
    iconBoxClass: string;
    iconClass: string;
    tagClass: string;
    tabActiveClass: string;
    tabIcon: React.ElementType;
    steps: WorkflowStep[];
  }
> = {
  knowledge: {
    label: 'Knowledge Hub',
    subtitle: 'Turn spoken shop-floor experience into clear, approved machine procedures.',
    badge: 'Knowledge Hub Workflow',
    accentLine: '#F59E0B',
    badgeClass: 'text-amber-800 bg-amber-50 border-amber-200',
    cardClass: 'bg-amber-50/35 border-amber-300 shadow-xs',
    numClass: 'bg-amber-500 text-white shadow-xs',
    iconBoxClass: 'bg-amber-50 border-amber-200/80',
    iconClass: 'text-amber-600',
    tagClass: 'text-amber-900 bg-amber-50 border-amber-200',
    tabActiveClass: 'bg-amber-500 text-white shadow-sm shadow-amber-500/25',
    tabIcon: Mic,
    steps: [
      {
        num: '01',
        title: 'Record Expert Knowledge',
        description:
          'Capture experienced worker tips by voice, audio upload, or typed notes in English, Hindi, or Marathi.',
        tag: 'Voice or Text',
        icon: Mic,
      },
      {
        num: '02',
        title: 'Create Machine Procedures',
        description:
          'Organize raw notes into clear steps, tools, safety warnings, and notes needing supervisor review.',
        tag: 'Organize Instructions',
        icon: FileText,
      },
      {
        num: '03',
        title: 'Review & Approve Procedures',
        description:
          'Seniors verify, edit, and approve procedures before preparing them for worker search and training.',
        tag: 'Senior Approval',
        icon: ShieldCheck,
      },
      {
        num: '04',
        title: 'Get AI Assistance',
        description:
          'Operators ask questions in simple language and receive answers grounded only in approved procedures.',
        tag: 'Verified Sources',
        icon: Bot,
      },
    ],
  },
  marketplace: {
    label: 'Capacity Marketplace',
    subtitle: 'Share spare machine hours and coordinate work orders with partner factories.',
    badge: 'Capacity Marketplace Workflow',
    accentLine: '#0284C7',
    badgeClass: 'text-sky-800 bg-sky-50 border-sky-200',
    cardClass: 'bg-sky-50/35 border-sky-300 shadow-xs',
    numClass: 'bg-sky-600 text-white shadow-xs',
    iconBoxClass: 'bg-sky-50 border-sky-200/80',
    iconClass: 'text-sky-600',
    tagClass: 'text-sky-900 bg-sky-50 border-sky-200',
    tabActiveClass: 'bg-sky-600 text-white shadow-sm shadow-sky-600/25',
    tabIcon: Layers,
    steps: [
      {
        num: '01',
        title: 'List Available Machines',
        description:
          'Add idle machines with hourly rates, capabilities, power ratings, and open time slots.',
        tag: 'Factory Listings',
        icon: Layers,
      },
      {
        num: '02',
        title: 'Find Suitable Machines',
        description:
          'Browse published machines from partner factories and check clear hourly price estimates.',
        tag: 'Catalog & Estimates',
        icon: Search,
      },
      {
        num: '03',
        title: 'Book Production Slots',
        description:
          'Request available dates with automatic overlap checks and clear booking approval states.',
        tag: 'Slot Booking',
        icon: CalendarCheck,
      },
      {
        num: '04',
        title: 'Track Jobs & Payments',
        description:
          'Follow job milestones from start to completion, reviews, and simulated payment release.',
        tag: 'Job Lifecycle',
        icon: ClipboardCheck,
      },
    ],
  },
  sustainability: {
    label: 'Sustainability Advisor',
    subtitle: 'Understand electricity use, explore potential savings, and export clear summaries.',
    badge: 'Sustainability Advisor Workflow',
    accentLine: '#0D9488',
    badgeClass: 'text-teal-800 bg-teal-50 border-teal-200',
    cardClass: 'bg-teal-50/35 border-teal-300 shadow-xs',
    numClass: 'bg-teal-600 text-white shadow-xs',
    iconBoxClass: 'bg-teal-50 border-teal-200/80',
    iconClass: 'text-teal-600',
    tagClass: 'text-teal-900 bg-teal-50 border-teal-200',
    tabActiveClass: 'bg-teal-600 text-white shadow-sm shadow-teal-600/25',
    tabIcon: Leaf,
    steps: [
      {
        num: '01',
        title: 'Scan Electricity Bills',
        description:
          'Upload a bill image or PDF to extract usage values for Senior review, or enter them manually.',
        tag: 'Review Before Saving',
        icon: FileText,
      },
      {
        num: '02',
        title: 'Understand Energy Usage',
        description:
          'See bill-based electricity footprints separately from estimated machine job energy.',
        tag: 'Clear Data Sources',
        icon: BarChart3,
      },
      {
        num: '03',
        title: 'Explore Energy Savings',
        description:
          'Try simple savings scenarios and review government schemes that may fit your factory profile.',
        tag: 'Savings & Schemes',
        icon: Sliders,
      },
      {
        num: '04',
        title: 'Download Sustainability Reports',
        description:
          'Export PDF or JSON summaries with actual saved records and transparent calculation notes.',
        tag: 'PDF & JSON',
        icon: Download,
      },
    ],
  },
};

export const SharedDataLayerDiagram: React.FC<SharedDataLayerDiagramProps> = ({
  activeWorkflow = 'knowledge',
  onSelectWorkflow,
}) => {
  const [internalWorkflow, setInternalWorkflow] = useState<WorkflowKey>('knowledge');
  const currentWorkflow: WorkflowKey = activeWorkflow || internalWorkflow;

  const setWorkflow = (wf: WorkflowKey) => {
    setInternalWorkflow(wf);
    onSelectWorkflow?.(wf);
  };

  const config = WORKFLOWS[currentWorkflow];

  return (
    <div className="w-full p-5 sm:p-7 rounded-3xl bg-white border border-slate-200/80 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.05)]">
      {/* Header & Horizontal 3-Workflow Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 mb-6 border-b border-slate-100">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-1.5 text-amber-700 text-[11px] uppercase tracking-wider font-bold">
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>Platform Guide</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            How SUVIDHA Works
          </h3>
          <p className="text-xs sm:text-sm text-slate-500">
            Choose a module to see the four simple steps your team follows.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 bg-slate-100/90 p-1.5 rounded-2xl sm:rounded-full border border-slate-200/80 shrink-0 w-full lg:w-auto">
          {(['knowledge', 'marketplace', 'sustainability'] as WorkflowKey[]).map((key) => {
            const wf = WORKFLOWS[key];
            const Icon = wf.tabIcon;
            const active = currentWorkflow === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setWorkflow(key)}
                className={`px-3.5 py-2 rounded-xl sm:rounded-full text-xs font-bold transition-all duration-200 flex items-center justify-center space-x-1.5 cursor-pointer whitespace-nowrap btn-scale ${
                  active
                    ? wf.tabActiveClass
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{wf.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Workflow 4-Step Cards */}
      <div className="space-y-5 animate-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`text-xs font-bold px-3 py-1 rounded-full border ${config.badgeClass}`}>
            {config.badge}
          </span>
          <span className="text-xs text-slate-500">{config.subtitle}</span>
        </div>

        {/* Subtle Progress Line */}
        <div className="hidden md:block relative h-1.5 overflow-hidden rounded-full bg-slate-100">
          <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 600 6">
            <line
              x1="0"
              y1="3"
              x2="600"
              y2="3"
              stroke={config.accentLine}
              strokeWidth="4"
              className="animate-flow-dash"
            />
          </svg>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
          {config.steps.map((step) => {
            const StepIcon = step.icon;
            return (
              <div
                key={step.num}
                className={`p-5 rounded-2xl border flex flex-col justify-between gap-4 card-lift h-full ${config.cardClass}`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className={`w-7 h-7 rounded-full text-xs font-bold font-mono flex items-center justify-center ${config.numClass}`}
                    >
                      {step.num}
                    </span>
                    <span
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${config.iconBoxClass}`}
                    >
                      <StepIcon className={`w-4 h-4 ${config.iconClass}`} />
                    </span>
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{step.title}</h4>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                </div>

                <div className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border text-center ${config.tagClass}`}>
                  {step.tag}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
