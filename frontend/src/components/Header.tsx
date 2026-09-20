import React from 'react';
import { PanelLeft, PanelLeftClose, ShieldCheck, User } from 'lucide-react';
import suvidhaLogo from '../assets/suvidha-logo.svg';

interface HeaderProps {
  onToggleSidebar: () => void;
  sidebarCollapsed: boolean;
  backendHealthy: boolean;
  onNavigateHome?: () => void;
  currentRole?: 'senior' | 'operator';
  onRoleChange?: (role: 'senior' | 'operator') => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleSidebar,
  sidebarCollapsed,
  backendHealthy,
  onNavigateHome,
  currentRole = 'senior',
  onRoleChange,
}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-gray-100 bg-white/90 backdrop-blur-md shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      <div className="w-full px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          
          {/* Left: Sidebar Toggle + Brand Identity with Symbol immediately left of SUVIDHA */}
          <div className="flex items-center space-x-3 sm:space-x-4">
            <button
              onClick={onToggleSidebar}
              className="p-2 rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-all duration-300 ease-in-out cursor-pointer btn-scale"
              title={sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {sidebarCollapsed ? (
                <PanelLeft className="w-5 h-5 text-amber-600" />
              ) : (
                <PanelLeftClose className="w-5 h-5 text-slate-600" />
              )}
            </button>

            {/* Clickable Brand Logo */}
            <button
              onClick={onNavigateHome}
              className="flex items-center text-left focus:outline-hidden group cursor-pointer"
              title="SUVIDHA - Return to Home"
            >
              <img 
                src={suvidhaLogo} 
                alt="SUVIDHA Symbol" 
                className="w-8 h-8 mr-2 logo-spin-hover object-contain shrink-0"
              />
              <div className="flex flex-col justify-center">
                <span className="text-xl font-black tracking-tight text-gray-900 font-sans group-hover:text-amber-800 transition-colors leading-none">
                  SUVIDHA
                </span>
                <p className="text-[11px] text-slate-500 font-medium tracking-tight mt-0.5">
                  Shared Industrial Intelligence Platform
                </p>
              </div>
            </button>
          </div>

          {/* Right: Controls, Role Toggle & API Status Indicator */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            
            {/* Role Switcher Pill */}
            {onRoleChange && (
              <div className="flex items-center bg-slate-100 p-0.5 rounded-full border border-slate-200 text-xs font-semibold">
                <button
                  onClick={() => onRoleChange('senior')}
                  className={`px-2.5 sm:px-3 py-1 rounded-full transition-all flex items-center space-x-1 cursor-pointer ${
                    currentRole === 'senior'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Senior Supervisor with procedure approval & verification authorization"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="text-[11px]">Senior</span>
                </button>
                <button
                  onClick={() => onRoleChange('operator')}
                  className={`px-2.5 sm:px-3 py-1 rounded-full transition-all flex items-center space-x-1 cursor-pointer ${
                    currentRole === 'operator'
                      ? 'bg-slate-800 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Junior Operator using AI Mentor for shop floor procedural guidance"
                >
                  <User className="w-3.5 h-3.5" />
                  <span className="text-[11px]">Operator</span>
                </button>
              </div>
            )}





            {/* API Connection Health Badge */}
            <div className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-slate-50 border border-slate-200/80 text-xs font-medium text-slate-700 shadow-xs">
              <span className={`w-2 h-2 rounded-full ${backendHealthy ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span className="hidden lg:inline font-semibold text-slate-700 text-[11px]">
                {backendHealthy ? 'API Online' : 'Offline'}
              </span>
            </div>
          </div>

        </div>
      </div>
    </header>
  );
};
