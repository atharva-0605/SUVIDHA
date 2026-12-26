import React from 'react';
import {
  Home,
  Mic,
  Layers,
  Leaf,
  Building2,
  Users,
  X,
} from 'lucide-react';

export type ScreenId =
  | 'home'
  | 'knowledge'
  | 'marketplace'
  | 'sustainability'
  | 'factory'
  | 'employees';

interface SidebarProps {
  currentScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  collapsed: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  currentRole?: 'senior' | 'operator';
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentScreen,
  onNavigate,
  collapsed,
  mobileOpen = false,
  onCloseMobile,
  currentRole = 'operator',
}) => {
  const isSenior = currentRole === 'senior';

  const moduleItems = [
    {
      id: 'home' as const,
      label: 'Overview',
      icon: Home,
      activeClass: 'bg-amber-500 text-white shadow-sm shadow-amber-500/25',
      hoverIcon: 'group-hover:text-amber-600',
    },
    {
      id: 'knowledge' as const,
      label: isSenior ? 'Knowledge Hub' : 'AI Assistant & Hub',
      icon: Mic,
      activeClass: 'bg-amber-500 text-white shadow-sm shadow-amber-500/25',
      hoverIcon: 'group-hover:text-amber-600',
    },
    {
      id: 'marketplace' as const,
      label: 'Capacity Marketplace',
      icon: Layers,
      activeClass: 'bg-sky-600 text-white shadow-sm shadow-sky-600/25',
      hoverIcon: 'group-hover:text-sky-600',
    },
    {
      id: 'sustainability' as const,
      label: 'Sustainability Advisor',
      icon: Leaf,
      activeClass: 'bg-teal-600 text-white shadow-sm shadow-teal-600/25',
      hoverIcon: 'group-hover:text-teal-600',
    },
  ];

  const managementItems = [
    {
      id: 'factory' as const,
      label: 'Factory Profile',
      icon: Building2,
      activeClass: 'bg-slate-900 text-white shadow-sm',
      hoverIcon: 'group-hover:text-slate-900',
    },
    ...(isSenior
      ? [
          {
            id: 'employees' as const,
            label: 'Employees',
            icon: Users,
            activeClass: 'bg-slate-900 text-white shadow-sm',
            hoverIcon: 'group-hover:text-slate-900',
          },
        ]
      : []),
  ];

  const handleSelect = (id: ScreenId) => {
    onNavigate(id);
    onCloseMobile?.();
  };

  const renderItem = (
    item: { id: ScreenId; label: string; icon: any; activeClass: string; hoverIcon: string },
    isMobileDrawer = false
  ) => {
    const Icon = item.icon;
    const isActive = currentScreen === item.id;
    const showLabel = isMobileDrawer || !collapsed;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelect(item.id)}
        className={`w-full flex items-center rounded-xl px-3 py-2.5 transition-all duration-150 text-left group cursor-pointer ${
          isActive
            ? `${item.activeClass} font-semibold`
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 font-medium'
        } ${showLabel ? 'space-x-3' : 'justify-center'}`}
        title={!showLabel ? item.label : undefined}
        aria-current={isActive ? 'page' : undefined}
      >
        <Icon
          className={`w-[18px] h-[18px] shrink-0 transition-colors ${
            isActive ? 'text-white' : `text-slate-400 ${item.hoverIcon}`
          }`}
        />
        {showLabel && <span className="text-[13px] truncate">{item.label}</span>}
      </button>
    );
  };

  const navContent = (isMobileDrawer: boolean) => (
    <>
      <div className="p-3 space-y-5 overflow-y-auto flex-1">
        {isMobileDrawer && (
          <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-100">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 font-mono">
              Navigation
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="space-y-1">
          {(isMobileDrawer || !collapsed) && (
            <div className="px-3 pb-1 text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
              Workspace
            </div>
          )}
          {moduleItems.map((item) => renderItem(item, isMobileDrawer))}
        </div>

        <div className="space-y-1 pt-3 border-t border-slate-100">
          {(isMobileDrawer || !collapsed) && (
            <div className="px-3 pb-1 text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">
              Administration
            </div>
          )}
          {managementItems.map((item) => renderItem(item, isMobileDrawer))}
        </div>
      </div>

      {(isMobileDrawer || !collapsed) && (
        <div className="p-3 border-t border-slate-100 bg-slate-50/70">
          <div className="flex items-center justify-between px-2 py-1 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">Role</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                isSenior
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              {isSenior ? 'Senior' : 'Operator'}
            </span>
          </div>
        </div>
      )}
    </>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex fixed top-16 left-0 bottom-0 z-30 bg-white border-r border-slate-200/80 transition-all duration-200 ease-in-out flex-col justify-between ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        {navContent(false)}
      </aside>

      {/* Mobile / Tablet Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px] animate-fade-in"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] bg-white h-full shadow-2xl border-r border-slate-200 flex flex-col justify-between z-10 animate-sidebar-enter">
            {navContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
