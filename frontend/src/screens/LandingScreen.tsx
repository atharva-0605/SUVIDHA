import React from 'react';
import {
  ArrowRight,
  Mic,
  Layers,
  Leaf,
  BookOpen,
  Gauge,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import suvidhaLogo from '../assets/suvidha-logo.svg';
import { Footer } from '../components/Footer';

interface LandingScreenProps {
  onSignIn: () => void;
  onRegister: () => void;
}

const BENEFITS = [
  {
    title: 'Never lose valuable knowledge',
    description:
      "Preserve experienced workers' knowledge and help new employees learn.",
    icon: BookOpen,
    cardTone: 'bg-amber-50/45 border-amber-200/75 hover:border-amber-300',
    iconTone: 'bg-amber-100/90 text-amber-700 border-amber-200/80',
  },
  {
    title: 'Make every machine count',
    description:
      'Reduce idle machine time and access shared manufacturing capacity.',
    icon: Gauge,
    cardTone: 'bg-sky-50/45 border-sky-200/75 hover:border-sky-300',
    iconTone: 'bg-sky-100/90 text-sky-700 border-sky-200/80',
  },
  {
    title: 'Understand your energy costs',
    description: 'Track electricity usage and identify potential savings.',
    icon: Zap,
    cardTone: 'bg-teal-50/45 border-teal-200/75 hover:border-teal-300',
    iconTone: 'bg-teal-100/90 text-teal-700 border-teal-200/80',
  },
  {
    title: 'Work together securely',
    description:
      'Manage separate access and permissions for Seniors and Operators.',
    icon: ShieldCheck,
    cardTone: 'bg-slate-50/90 border-slate-200/90 hover:border-slate-300',
    iconTone: 'bg-white text-slate-700 border-slate-200',
  },
];

const CORE_MODULES = [
  {
    title: 'AI Knowledge Hub',
    subtitle: 'Procedures & Training',
    description:
      'Record expert knowledge, create approved machine procedures and train workers.',
    icon: Mic,
    iconBg: 'bg-amber-50 border-amber-200/80',
    iconColor: 'text-amber-700',
    accentBorder: 'border-t-[3px] border-t-amber-500 hover:border-amber-300',
    subtitleColor: 'text-amber-700',
    dotColor: 'bg-amber-500',
  },
  {
    title: 'Capacity Marketplace',
    subtitle: 'Shared Production',
    description:
      'List available machines, book production slots and track jobs.',
    icon: Layers,
    iconBg: 'bg-sky-50 border-sky-200/80',
    iconColor: 'text-sky-700',
    accentBorder: 'border-t-[3px] border-t-sky-500 hover:border-sky-300',
    subtitleColor: 'text-sky-700',
    dotColor: 'bg-sky-500',
  },
  {
    title: 'Sustainability Advisor',
    subtitle: 'Energy & Emissions',
    description:
      'Track electricity usage, estimate emissions and explore potential savings.',
    icon: Leaf,
    iconBg: 'bg-teal-50 border-teal-200/80',
    iconColor: 'text-teal-700',
    accentBorder: 'border-t-[3px] border-t-teal-500 hover:border-teal-300',
    subtitleColor: 'text-teal-700',
    dotColor: 'bg-teal-500',
  },
];

export const LandingScreen: React.FC<LandingScreenProps> = ({
  onSignIn,
  onRegister,
}) => {
  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col font-sans selection:bg-amber-500/20 selection:text-amber-900 relative overflow-x-clip">
      {/* Subtle Industrial Grid Pattern + Soft Ambient Gradients */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-20 opacity-[0.45]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage:
            'radial-gradient(ellipse 90% 65% at 50% 10%, #000 50%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 90% 65% at 50% 10%, #000 50%, transparent 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 right-[-6rem] w-[30rem] h-[30rem] rounded-full bg-amber-200/25 blur-3xl -z-10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-48 left-[-8rem] w-[26rem] h-[26rem] rounded-full bg-sky-200/20 blur-3xl -z-10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-10 right-[18%] w-72 h-72 rounded-full bg-teal-100/25 blur-3xl -z-10"
      />

      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/75 bg-white/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5 shrink-0">
            <img
              src={suvidhaLogo}
              alt="SUVIDHA Logo"
              className="w-8 h-8 object-contain logo-spin-hover"
            />
            <span className="text-xl font-black tracking-tight text-slate-950 leading-none">
              SUVIDHA
            </span>
          </div>

          <div className="flex items-center space-x-2 sm:space-x-2.5">
            <button
              type="button"
              onClick={onSignIn}
              className="px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 border border-transparent hover:border-slate-200/80 transition-all duration-200 cursor-pointer whitespace-nowrap"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onRegister}
              className="px-4 sm:px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-orange-600 text-white text-xs sm:text-sm font-bold shadow-sm shadow-amber-500/25 hover:shadow-md hover:shadow-amber-500/30 transition-all duration-200 cursor-pointer btn-scale whitespace-nowrap"
            >
              Register Factory
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full">
        {/* Two-Column Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6 pb-4 sm:pb-5">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,52fr)_minmax(0,48fr)] gap-6 lg:gap-9 xl:gap-12 items-center">
            {/* Left Column — Platform Introduction */}
            <div className="space-y-3.5 lg:space-y-4 animate-fade-in min-w-0">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/95 border border-amber-200/90 shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-amber-800">
                  Built for Indian MSMEs
                </span>
              </div>

              <div className="space-y-2.5">
                <h1 className="text-[2.25rem] sm:text-[2.9rem] xl:text-[3.4rem] font-extrabold tracking-[-0.03em] leading-[1.05]">
                  <span className="block text-[#0f172a] sm:whitespace-nowrap">
                    Smarter Factories.
                  </span>
                  <span className="block mt-0.5 bg-gradient-to-r from-amber-600 via-amber-500 to-orange-500 bg-clip-text text-transparent sm:whitespace-nowrap">
                    Stronger MSMEs.
                  </span>
                </h1>

                <p className="text-base sm:text-lg font-semibold text-slate-800 tracking-tight">
                  Your factory. One connected workspace.
                </p>

                <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed max-w-[540px]">
                  Simplify everyday factory operations, empower your workforce and
                  build a more efficient, sustainable business with SUVIDHA.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={onRegister}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-orange-600 text-white text-sm font-bold shadow-md shadow-amber-500/25 hover:shadow-lg hover:shadow-amber-500/30 transition-all duration-200 inline-flex items-center justify-center space-x-2 cursor-pointer btn-scale whitespace-nowrap"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-6 py-3 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 hover:border-slate-300 text-sm font-bold shadow-2xs transition-all duration-200 inline-flex items-center justify-center cursor-pointer btn-scale whitespace-nowrap"
                >
                  Sign In
                </button>
              </div>
            </div>

            {/* Right Column — Platform Benefits */}
            <div
              className="p-4 sm:p-5 rounded-2xl bg-white/95 border border-slate-200/85 shadow-[0_12px_36px_-16px_rgba(15,23,42,0.12)] space-y-3 animate-fade-in min-w-0"
              style={{ animationDelay: '70ms' }}
            >
              <div className="space-y-0.5">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  Why SUVIDHA
                </span>
                <h2 className="text-base sm:text-[1.15rem] font-extrabold text-slate-900 tracking-tight leading-snug">
                  Built to solve everyday factory challenges.
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 items-stretch">
                {BENEFITS.map((benefit, idx) => {
                  const Icon = benefit.icon;
                  return (
                    <div
                      key={benefit.title}
                      className={`p-3 sm:p-3.5 rounded-xl border ${benefit.cardTone} transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm flex flex-col space-y-2 h-full`}
                      style={{ animationDelay: `${100 + idx * 45}ms` }}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg border ${benefit.iconTone} flex items-center justify-center shrink-0 shadow-2xs`}
                      >
                        <Icon className="w-[17px] h-[17px]" />
                      </div>
                      <div className="space-y-0.5">
                        <h3 className="text-[13px] font-bold text-slate-900 leading-snug">
                          {benefit.title}
                        </h3>
                        <p className="text-[11.5px] text-slate-600 leading-snug">
                          {benefit.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Core Platform Modules */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-0 pb-6 sm:pb-7">
          <div className="border-t border-slate-200/80 pt-5 sm:pt-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1.5">
              <div className="space-y-0.5">
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-amber-700">
                  Core Platform Modules
                </span>
                <h2 className="text-xl sm:text-[1.55rem] font-extrabold text-slate-950 tracking-tight leading-tight">
                  Three powerful tools. One unified platform.
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
              {CORE_MODULES.map((mod, idx) => {
                const Icon = mod.icon;
                return (
                  <article
                    key={mod.title}
                    className={`p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/85 ${mod.accentBorder} shadow-[0_4px_18px_-6px_rgba(15,23,42,0.06)] flex flex-col space-y-3 h-full card-lift animate-fade-in`}
                    style={{ animationDelay: `${120 + idx * 60}ms` }}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div
                        className={`w-10 h-10 rounded-xl border ${mod.iconBg} flex items-center justify-center shrink-0`}
                      >
                        <Icon className={`w-[18px] h-[18px] ${mod.iconColor}`} />
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider ${mod.subtitleColor}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${mod.dotColor}`} />
                        {mod.subtitle}
                      </span>
                    </div>

                    <div className="space-y-1 flex-1">
                      <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                        {mod.title}
                      </h3>
                      <p className="text-xs sm:text-[13.5px] text-slate-600 leading-relaxed">
                        {mod.description}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Existing Shared Footer */}
      <Footer compact />
    </div>
  );
};
