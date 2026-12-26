import React, { useState, useRef, useEffect } from 'react';
import {
  PanelLeft,
  PanelLeftClose,
  ShieldCheck,
  User,
  LogOut,
  Building2,
  Users,
  ChevronDown,
} from 'lucide-react';
import suvidhaLogo from '../assets/suvidha-logo.svg';
import { useAuth } from '../context/AuthContext';
import { ScreenId } from './Sidebar';

interface HeaderProps {
  onToggleSidebar: () => void;
  onToggleMobileMenu?: () => void;
  sidebarCollapsed: boolean;
  backendHealthy: boolean;
  onNavigate?: (screen: ScreenId) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleSidebar,
  onToggleMobileMenu,
  sidebarCollapsed,
  backendHealthy,
  onNavigate,
}) => {
  const { user, factory, role, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSignOut = async () => {
    setMenuOpen(false);
    await logout();
  };

  const isSenior = role === 'SENIOR';

  return (
    <header className="sticky top-0 z-40 border-b border-gray-100 bg-white/90 backdrop-blur-md shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
      <div className="w-full px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">

          {/* Left: Sidebar Toggle + Brand Identity */}
          <div className="flex items-center space-x-2.5 sm:space-x-3.5 min-w-0">
            <button
              type="button"
              onClick={onToggleMobileMenu}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Open navigation menu"
            >
              <PanelLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onToggleSidebar}
              className="hidden lg:inline-flex p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              aria-label={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            >
              {sidebarCollapsed ? (
                <PanelLeft className="w-5 h-5 text-amber-600" />
              ) : (
                <PanelLeftClose className="w-5 h-5 text-slate-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate?.('home')}
              className="flex items-center text-left focus:outline-hidden group cursor-pointer min-w-0"
              title="SUVIDHA - Return to Overview"
            >
              <img
                src={suvidhaLogo}
                alt="SUVIDHA"
                className="w-8 h-8 mr-2.5 logo-spin-hover object-contain shrink-0"
              />
              <div className="flex flex-col justify-center min-w-0">
                <span className="text-lg font-black tracking-tight text-slate-900 group-hover:text-amber-700 transition-colors leading-none">
                  SUVIDHA
                </span>
                <p className="text-[11px] text-slate-500 font-medium tracking-tight mt-0.5 hidden sm:block truncate">
                  {factory?.name || 'Industrial Intelligence Platform'}
                </p>
              </div>
            </button>
          </div>

          {/* Right: System Status + Authenticated Profile Menu */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            <div className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-slate-50 border border-slate-200/80 text-xs font-medium text-slate-700 shadow-xs">
              <span className={`w-2 h-2 rounded-full ${backendHealthy ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span className="hidden lg:inline font-semibold text-slate-700 text-[11px]">
                {backendHealthy ? 'System Online' : 'Offline'}
              </span>
            </div>

            {user && (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex items-center space-x-2 pl-2 pr-3 py-1.5 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-all cursor-pointer"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                >
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 ${
                      isSenior ? 'bg-amber-600' : 'bg-slate-800'
                    }`}
                  >
                    {isSenior ? <ShieldCheck className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                  </span>
                  <div className="hidden sm:flex flex-col items-start text-left max-w-[160px]">
                    <span className="text-xs font-bold text-gray-900 leading-tight truncate w-full">
                      {user.fullName}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 leading-tight truncate w-full">
                      {role} · {factory?.name}
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-64 bg-white border border-gray-200 rounded-2xl shadow-lg py-2 z-50 animate-fade-in"
                  >
                    <div className="px-4 py-2.5 border-b border-slate-100 space-y-1">
                      <p className="text-xs font-bold text-gray-900 truncate">{user.fullName}</p>
                      <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                      <div className="pt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isSenior
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {isSenior ? <ShieldCheck className="w-3 h-3" /> : <User className="w-3 h-3" />}
                          <span>{role}</span>
                        </span>
                        <span className="text-[10px] text-slate-500 truncate max-w-[140px]">
                          {factory?.name}
                        </span>
                      </div>
                    </div>

                    <div className="py-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate?.('factory');
                        }}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center space-x-2 cursor-pointer"
                      >
                        <Building2 className="w-4 h-4 text-slate-400" />
                        <span>Factory Profile</span>
                      </button>

                      {isSenior && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onNavigate?.('employees');
                          }}
                          className="w-full px-4 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center space-x-2 cursor-pointer"
                        >
                          <Users className="w-4 h-4 text-slate-400" />
                          <span>Employee Management</span>
                        </button>
                      )}
                    </div>

                    <div className="border-t border-slate-100 pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleSignOut}
                        className="w-full px-4 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center space-x-2 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 text-rose-600" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

        </div>
      </div>
    </header>
  );
};
