import React from 'react';
import suvidhaLogo from '../assets/suvidha-logo.svg';

interface FooterProps {
  compact?: boolean;
}

export const Footer: React.FC<FooterProps> = ({ compact = false }) => (
  <footer
    className={`border-t border-gray-100 bg-white/90 text-xs text-slate-500 print:hidden ${
      compact ? 'py-4' : 'py-5'
    }`}
  >
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-center sm:text-left">
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
        <img
          src={suvidhaLogo}
          alt="SUVIDHA Logo"
          className="w-5 h-5 object-contain logo-spin-hover shrink-0"
        />
        <span className="font-bold text-gray-900">SUVIDHA</span>
        <span className="text-slate-300">·</span>
        <span>Shared Industrial Intelligence Platform</span>
      </div>
      <span className="text-[11px] text-slate-400">All rights reserved.</span>
    </div>
  </footer>
);
