import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { Sidebar, ScreenId } from './components/Sidebar';
import { HomeScreen } from './screens/HomeScreen';
import { KnowledgeCaptureScreen } from './screens/KnowledgeCaptureScreen';
import { CapacityMarketplaceScreen } from './screens/CapacityMarketplaceScreen';
import { SustainabilityAdvisorScreen } from './screens/SustainabilityAdvisorScreen';
import { checkBackendHealth, getStats, resetGuides, resetJobs } from './utils/api';
import suvidhaLogo from './assets/suvidha-logo.svg';

const getInitialScreen = (): ScreenId => {
  if (typeof window === 'undefined') return 'home';
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path === '/marketplace' || hash === '#marketplace') return 'marketplace';
  if (path === '/sustainability' || hash === '#sustainability') return 'sustainability';
  if (path === '/knowledge' || hash === '#knowledge') return 'knowledge';
  return 'home';
};

export function App() {
  const [currentScreen, setCurrentScreen] = useState<ScreenId>(getInitialScreen);
  const [recordTaskPreFill, setRecordTaskPreFill] = useState<{ topic: string; machine?: string } | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [backendHealthy, setBackendHealthy] = useState(false);
  const [stats, setStats] = useState<any>(null);
  const [resetKey, setResetKey] = useState(0);
  const [currentRole, setCurrentRole] = useState<'senior' | 'operator'>('senior');

  const checkHealth = async () => {
    try {
      const data = await checkBackendHealth();
      setBackendHealthy(data.status === 'healthy');
      const storeStats = await getStats();
      setStats(storeStats);
    } catch {
      setBackendHealthy(false);
    }
  };

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentScreen(getInitialScreen());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (screen: ScreenId) => {
    setCurrentScreen(screen);
    const targetPath = screen === 'home' ? '/' : `/${screen}`;
    if (window.location.pathname.toLowerCase() !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetDemo = async () => {
    try {
      await resetGuides();
      await resetJobs();
      await checkHealth();
      setResetKey((prev) => prev + 1);
    } catch (err) {
      console.error('Failed to reset demo state:', err);
    }
  };

  return (
    <div className="min-h-screen bg-[#fafafa] text-gray-900 flex flex-col font-sans selection:bg-amber-500/20 selection:text-amber-900">
      
      {/* Persistent Top Header with SVG Logo and Senior/Operator Role Switch */}
      <Header
        onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
        sidebarCollapsed={sidebarCollapsed}
        backendHealthy={backendHealthy}
        onNavigateHome={() => navigateTo('home')}
        currentRole={currentRole}
        onRoleChange={setCurrentRole}
      />

      {/* Main Container with Sidebar + Screen Area */}
      <div className="flex flex-1 relative">
        
        {/* Persistent Collapsible Left Sidebar */}
        <Sidebar
          currentScreen={currentScreen}
          onNavigate={(screen) => navigateTo(screen)}
          collapsed={sidebarCollapsed}
          onResetDemo={handleResetDemo}
          currentRole={currentRole}
        />

        {/* Dynamic Screen View with dynamic left padding for sidebar */}
        <div
          className={`flex-1 flex flex-col transition-all duration-300 ease-in-out ${
            sidebarCollapsed ? 'ml-16' : 'ml-64'
          }`}
        >
          {/* Screen Route Entry */}
          <main 
            key={`${currentScreen}-${resetKey}`} 
            className="flex-1 p-4 sm:p-6 lg:p-8 animate-screen-enter"
          >
            {currentScreen === 'home' && (
              <HomeScreen
                onNavigate={(screen) => navigateTo(screen as ScreenId)}
                currentRole={currentRole}
              />
            )}

            {currentScreen === 'knowledge' && (
              <KnowledgeCaptureScreen
                currentRole={currentRole}
                initialTask={recordTaskPreFill?.topic}
                initialMachine={recordTaskPreFill?.machine}
              />
            )}

            {currentScreen === 'marketplace' && (
              <CapacityMarketplaceScreen
                onNavigate={(screen) => navigateTo(screen as ScreenId)}
                currentRole={currentRole}
              />
            )}

            {currentScreen === 'sustainability' && (
              <SustainabilityAdvisorScreen />
            )}
          </main>

          {/* Global Light Footer */}
          <footer className="border-t border-gray-100 bg-white py-6 text-xs text-slate-500 print:hidden">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <img 
                  src={suvidhaLogo} 
                  alt="SUVIDHA Logo" 
                  className="w-5 h-5 logo-spin-hover object-contain cursor-pointer" 
                />
                <div>
                  <span className="font-bold text-gray-900">SUVIDHA</span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span>AI-Driven Sustainability & Resilience Platform for SMEs</span>
                </div>
              </div>

              <div className="flex items-center space-x-4 font-mono text-[11px]">
                <span className="text-slate-400">© 2026 SUVIDHA Platform. All rights reserved.</span>
              </div>
            </div>
          </footer>
        </div>

      </div>

    </div>
  );
}

export default App;
