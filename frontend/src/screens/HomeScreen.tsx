import React, { useState, useEffect } from 'react';
import {
  Mic,
  Layers,
  Leaf,
  ArrowRight,
  BookOpen,
  Briefcase,
  Zap,
  Loader2,
  Building2,
} from 'lucide-react';
import { SharedDataLayerDiagram } from '../components/SharedDataLayerDiagram';
import {
  getGuides,
  getAllJobs,
  getMachineListings,
  getSustainabilityMetrics,
  ApiError,
} from '../utils/api';
import { ScreenId } from '../components/Sidebar';
import { useAuth } from '../context/AuthContext';

interface HomeScreenProps {
  onNavigate: (screen: ScreenId) => void;
  currentRole?: 'senior' | 'operator';
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNavigate,
  currentRole = 'senior',
}) => {
  const { user, factory } = useAuth();
  const isSenior = currentRole === 'senior';

  const [selectedWorkflow, setSelectedWorkflow] = useState<'knowledge' | 'marketplace' | 'sustainability'>('knowledge');
  const [loading, setLoading] = useState(true);
  const [verifiedGuides, setVerifiedGuides] = useState<number | null>(null);
  const [totalGuides, setTotalGuides] = useState<number | null>(null);
  const [listingsCount, setListingsCount] = useState<number | null>(null);
  const [jobsCount, setJobsCount] = useState<number | null>(null);
  const [latestKwh, setLatestKwh] = useState<number | null>(null);
  const [latestPeriod, setLatestPeriod] = useState<string | null>(null);
  const [scope2Kg, setScope2Kg] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const tasks: Promise<void>[] = [
      getGuides()
        .then((data) => {
          if (!active) return;
          const all = Array.isArray(data?.guides) ? data.guides : [];
          setTotalGuides(all.length);
          setVerifiedGuides(all.filter((g) => g.status === 'verified').length);
        })
        .catch(() => {
          if (active) {
            setTotalGuides(null);
            setVerifiedGuides(null);
          }
        }),
      getMachineListings()
        .then((data) => {
          if (!active) return;
          setListingsCount(Array.isArray(data?.listings) ? data.listings.length : 0);
        })
        .catch(() => {
          if (active) setListingsCount(null);
        }),
    ];

    if (isSenior) {
      tasks.push(
        getAllJobs()
          .then((data) => {
            if (active) setJobsCount(Array.isArray(data?.jobs) ? data.jobs.length : 0);
          })
          .catch((err) => {
            if (active && !(err instanceof ApiError && err.status === 403)) {
              setJobsCount(null);
            }
          }),
        getSustainabilityMetrics()
          .then((data) => {
            if (!active) return;
            const m = data?.latestMetric;
            setLatestKwh(m?.kwhConsumed ?? null);
            setLatestPeriod(m?.periodLabel ?? null);
            setScope2Kg(m?.scope2Co2Kg ?? null);
          })
          .catch(() => {
            if (active) {
              setLatestKwh(null);
              setLatestPeriod(null);
              setScope2Kg(null);
            }
          })
      );
    } else {
      setJobsCount(null);
      setLatestKwh(null);
      setLatestPeriod(null);
      setScope2Kg(null);
    }

    Promise.allSettled(tasks).finally(() => {
      if (active) setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [isSenior]);

  const kpiCards = [
    {
      label: 'Approved Procedures',
      value: loading ? '...' : verifiedGuides !== null ? String(verifiedGuides) : 'Unavailable',
      sub:
        !loading && totalGuides !== null
          ? `${totalGuides} total record${totalGuides === 1 ? '' : 's'}`
          : 'Ready for shop-floor use',
      icon: BookOpen,
      iconTone: 'bg-amber-50 text-amber-700 border-amber-200/80',
      action: () => onNavigate('knowledge'),
    },
    {
      label: 'Machine Listings',
      value: loading ? '...' : listingsCount !== null ? String(listingsCount) : 'Unavailable',
      sub: 'Own & published peer capacity',
      icon: Layers,
      iconTone: 'bg-sky-50 text-sky-700 border-sky-200/80',
      action: () => onNavigate('marketplace'),
    },
    {
      label: 'Marketplace Jobs',
      value: !isSenior ? 'Senior Only' : loading ? '...' : jobsCount !== null ? String(jobsCount) : 'Unavailable',
      sub: !isSenior ? 'Financial records restricted' : 'Tracked lifecycle work orders',
      icon: Briefcase,
      iconTone: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
      action: () => onNavigate('marketplace'),
    },
    {
      label: 'Latest Electricity Bill',
      value: !isSenior
        ? 'Senior Only'
        : loading
        ? '...'
        : latestKwh !== null
        ? `${Number(latestKwh).toLocaleString()} kWh`
        : 'Not recorded',
      sub: !isSenior
        ? 'Utility spend restricted'
        : scope2Kg !== null && latestPeriod
        ? `${latestPeriod} · ${(scope2Kg / 1000).toFixed(2)} tCO₂e`
        : 'Save a bill to see emissions',
      icon: Zap,
      iconTone: 'bg-teal-50 text-teal-700 border-teal-200/80',
      action: () => onNavigate('sustainability'),
    },
  ];

  const modules = [
    {
      key: 'knowledge' as const,
      title: 'AI Knowledge Hub',
      eyebrow: 'Procedures & Shop-Floor Help',
      description: isSenior
        ? 'Record expert knowledge, create machine procedures, and approve guides for your team.'
        : 'Ask the AI Assistant about approved procedures, practice with quizzes, and run machine sound checks.',
      icon: Mic,
      cta: isSenior ? 'Open Knowledge Hub' : 'Open AI Assistant',
      accentRing: 'border-amber-400 ring-2 ring-amber-400/20',
      iconBox: 'bg-amber-50 border-amber-200/80 text-amber-700',
      btn: 'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/20',
      linkText: 'text-amber-700',
    },
    {
      key: 'marketplace' as const,
      title: 'Capacity Marketplace',
      eyebrow: 'Shared Machine Slots',
      description: isSenior
        ? 'Share available machines, book production slots, and manage job progress.'
        : 'Browse available machines across partner factories and view their key specifications.',
      icon: Layers,
      cta: isSenior ? 'Open Marketplace' : 'Browse Machines',
      accentRing: 'border-sky-400 ring-2 ring-sky-400/20',
      iconBox: 'bg-sky-50 border-sky-200/80 text-sky-700',
      btn: 'bg-sky-600 hover:bg-sky-700 text-white shadow-sky-600/20',
      linkText: 'text-sky-700',
    },
    {
      key: 'sustainability' as const,
      title: 'Sustainability Advisor',
      eyebrow: 'Energy, Savings & Schemes',
      description: isSenior
        ? 'Track electricity usage, estimate emissions, explore energy savings, and discover relevant government schemes.'
        : 'View simple EU export and carbon reporting guidance for your factory.',
      icon: Leaf,
      cta: 'Open Advisor',
      accentRing: 'border-teal-400 ring-2 ring-teal-400/20',
      iconBox: 'bg-teal-50 border-teal-200/80 text-teal-700',
      btn: 'bg-teal-600 hover:bg-teal-700 text-white shadow-teal-600/20',
      linkText: 'text-teal-700',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fade-in">
      {/* Compact Executive Welcome Banner */}
      <section className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
              <Building2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="truncate">{factory?.name || 'Factory Workspace'}</span>
            </span>
            {factory?.location && (
              <>
                <span className="text-slate-300">·</span>
                <span className="truncate">{factory.location}</span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-slate-900">
            Welcome back{user?.fullName ? `, ${user.fullName.split(' ')[0]}` : ''}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Live overview of verified procedures, machine capacity, and utility metrics for your factory.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('knowledge')}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-sm shadow-amber-500/20 transition-all inline-flex items-center gap-1.5 cursor-pointer btn-scale"
          >
            <span>{isSenior ? 'Record Knowledge' : 'Ask AI Assistant'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('marketplace')}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold transition-all cursor-pointer"
          >
            Browse Machines
          </button>
        </div>
      </section>

      {/* Real-Data KPI Row (zero ghost metrics) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.action}
              className="text-left p-5 rounded-2xl bg-white border border-slate-200/80 hover:border-slate-300 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] card-lift cursor-pointer flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  {kpi.label}
                </span>
                <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${kpi.iconTone}`}>
                  {loading && kpi.value === '...' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Icon className="w-4 h-4" />
                  )}
                </span>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-slate-900 tracking-tight tabular-nums leading-tight">
                  {kpi.value}
                </div>
                <p className="text-[11px] text-slate-500 mt-1 truncate">{kpi.sub}</p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Three Core Module Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">Core Platform Modules</h2>
            <p className="text-xs text-slate-500">Select a module card to see how it works below.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          {modules.map((mod) => {
            const Icon = mod.icon;
            const isSelected = selectedWorkflow === mod.key;
            return (
              <div
                key={mod.key}
                onClick={() => setSelectedWorkflow(mod.key)}
                className={`p-5 sm:p-6 rounded-2xl bg-white border flex flex-col justify-between gap-5 cursor-pointer card-lift h-full ${
                  isSelected
                    ? `${mod.accentRing} shadow-md`
                    : 'border-slate-200/80 hover:border-slate-300 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]'
                }`}
              >
                <div className="space-y-3">
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${mod.iconBox}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <div className={`text-[10px] font-mono font-bold uppercase tracking-wider ${mod.linkText}`}>
                      {mod.eyebrow}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{mod.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{mod.description}</p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-semibold inline-flex items-center gap-1 ${mod.linkText}`}>
                    <span>{isSelected ? 'Viewing steps' : 'See steps'}</span>
                    <ArrowRight className="w-3 h-3" />
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onNavigate(mod.key);
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-xs transition-all cursor-pointer btn-scale ${mod.btn}`}
                  >
                    {mod.cta}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Shared Data Flow Diagram */}
      <section>
        <SharedDataLayerDiagram
          activeWorkflow={selectedWorkflow}
          onSelectWorkflow={setSelectedWorkflow}
        />
      </section>
    </div>
  );
};
