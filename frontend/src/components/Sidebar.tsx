import React from 'react';
import { 
  Home, 
  Mic, 
  Layers, 
  Leaf, 
  RotateCcw,
} from 'lucide-react';

export type ScreenId = 'home' | 'knowledge' | 'marketplace' | 'sustainability';

interface SidebarProps {
  currentScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  collapsed: boolean;
  onResetDemo: () => void;
  currentRole?: 'senior' | 'operator';
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentScreen,
  onNavigate,
  collapsed,
  onResetDemo,
  currentRole = 'senior',
}) => {
  // Phase 1: All three primary modules visible in sidebar for both Senior & Operator
  const navItems = [
    {
      id: 'home' as const,
      label: 'Home / Overview',
      icon: Home,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'knowledge' as const,
      label: currentRole === 'senior' ? 'Input & Structuring' : 'AI Mentor & Knowledge Desk',
      icon: Mic,
      badge: currentRole === 'senior' ? 'Active' : 'AI Helpdesk',
      badgeColor: currentRole === 'senior' ? 'badge-fully-built' : 'bg-amber-50 text-amber-700 border-amber-200',
    },
    {
      id: 'marketplace' as const,
      label: currentRole === 'operator' ? 'Capacity Marketplace (Catalog)' : 'Capacity Marketplace',
      icon: Layers,
      badge: currentRole === 'operator' ? 'Catalog' : 'Fully Built',
      badgeColor: 'bg-sky-50 text-sky-700 border-sky-200 shadow-xs shadow-sky-500/10',
    },
    {
      id: 'sustainability' as const,
      label: 'Sustainability Advisor',
      icon: Leaf,
      badge: 'Fully Built',
      badgeColor: 'bg-teal-50 text-teal-700 border-teal-200 shadow-xs shadow-teal-500/10',
    },
  ];

  return (
    <aside
      className={`fixed top-16 left-0 bottom-0 z-30 bg-white border-r border-gray-100 animate-sidebar-enter transition-all duration-300 ease-in-out flex flex-col justify-between shadow-[2px_0_12px_rgba(0,0,0,0.02)] ${
        collapsed ? 'w-16' : 'w-64'
      }`}
    >
      {/* Top Navigation Links */}
      <div className="p-3 space-y-2 overflow-y-auto">
        <div className={`px-3 py-1.5 text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider ${collapsed ? 'hidden' : 'block'}`}>
          Navigation · {currentRole === 'senior' ? 'Senior Mode' : 'Operator Mode'}
        </div>

        <div className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentScreen === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center rounded-xl p-2.5 transition-all duration-200 ease-out text-left group relative cursor-pointer transform hover:translate-x-1 ${
                  isActive
                    ? 'bg-amber-500 text-white font-bold shadow-sm shadow-amber-500/25'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
                } ${collapsed ? 'justify-center' : 'justify-between'}`}
                title={collapsed ? item.label : undefined}
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <Icon className={`w-5 h-5 shrink-0 transition-transform duration-200 group-hover:scale-110 ${isActive ? 'text-white' : 'text-slate-500 group-hover:text-amber-600'}`} />
                  {!collapsed && (
                    <span className="text-sm truncate">
                      {item.label}
                    </span>
                  )}
                </div>

                {!collapsed && item.badge && (
                  <span
                    className={`px-2 py-0.5 text-[9px] font-bold uppercase rounded-full border shrink-0 transition-all ${
                      isActive ? 'bg-white/20 text-white border-white/30' : item.badgeColor
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Actions */}
      <div className="p-3 bg-gray-50/50 space-y-2">
        
        {/* Separator Line */}
        <div className="h-px bg-gray-200 my-1 mx-1" />

        {/* Reset Platform State */}
        <button
          onClick={onResetDemo}
          className={`w-full flex items-center rounded-xl p-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 border border-transparent hover:border-amber-200 transition-all duration-200 ease-out hover:translate-x-1 cursor-pointer ${
            collapsed ? 'justify-center' : 'space-x-2.5'
          }`}
          title="Reset Platform State (Wipes all in-memory guides and jobs to clean slate)"
        >
          <RotateCcw className="w-4 h-4 text-amber-600 shrink-0" />
          {!collapsed && <span>Reset Platform State</span>}
        </button>

        {!collapsed && (
          <div className="px-2 pt-1 text-[10px] text-slate-400 font-mono text-center">
            SUVIDHA v1.0 · Clean Slate
          </div>
        )}
      </div>
    </aside>
  );
};
