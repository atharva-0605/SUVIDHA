import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { Loader2 } from 'lucide-react';
import { Header } from './components/Header';
import { Sidebar, ScreenId } from './components/Sidebar';
import { Footer } from './components/Footer';
import { LandingScreen } from './screens/LandingScreen';
import { AuthProvider, useAuth } from './context/AuthContext';
import { checkBackendHealth } from './utils/api';
import suvidhaLogo from './assets/suvidha-logo.svg';

// Route-level code splitting for faster initial paint and smaller entry bundle
const HomeScreen = lazy(() =>
  import('./screens/HomeScreen').then((m) => ({ default: m.HomeScreen }))
);
const KnowledgeCaptureScreen = lazy(() =>
  import('./screens/KnowledgeCaptureScreen').then((m) => ({ default: m.KnowledgeCaptureScreen }))
);
const CapacityMarketplaceScreen = lazy(() =>
  import('./screens/CapacityMarketplaceScreen').then((m) => ({ default: m.CapacityMarketplaceScreen }))
);
const SustainabilityAdvisorScreen = lazy(() =>
  import('./screens/SustainabilityAdvisorScreen').then((m) => ({ default: m.SustainabilityAdvisorScreen }))
);
const FactoryProfileScreen = lazy(() =>
  import('./screens/FactoryProfileScreen').then((m) => ({ default: m.FactoryProfileScreen }))
);
const EmployeeManagementScreen = lazy(() =>
  import('./screens/EmployeeManagementScreen').then((m) => ({ default: m.EmployeeManagementScreen }))
);
const LoginScreen = lazy(() =>
  import('./screens/LoginScreen').then((m) => ({ default: m.LoginScreen }))
);
const RegisterFactoryScreen = lazy(() =>
  import('./screens/RegisterFactoryScreen').then((m) => ({ default: m.RegisterFactoryScreen }))
);
const AcceptInvitationScreen = lazy(() =>
  import('./screens/AcceptInvitationScreen').then((m) => ({ default: m.AcceptInvitationScreen }))
);

const RouteFallback: React.FC<{ fullScreen?: boolean }> = ({ fullScreen = false }) => (
  <div
    className={`${
      fullScreen ? 'min-h-screen bg-[#f8fafc]' : 'min-h-[320px]'
    } flex flex-col items-center justify-center space-y-2.5 text-slate-500`}
  >
    <Loader2 className="w-5 h-5 animate-spin text-amber-600" />
    <span className="text-xs font-medium">Loading workspace...</span>
  </div>
);

type PublicPath = '/' | '/login' | '/register' | '/accept-invite';

function getCurrentPath(): string {
  if (typeof window === 'undefined') return '/';
  return window.location.pathname.toLowerCase();
}

function isPublicPath(path: string): path is PublicPath {
  return path === '/' || path === '/login' || path === '/register' || path === '/accept-invite';
}

function pathToScreen(path: string): ScreenId {
  const hash = typeof window !== 'undefined' ? window.location.hash.toLowerCase() : '';
  if (path === '/marketplace' || hash === '#marketplace') return 'marketplace';
  if (path === '/sustainability' || hash === '#sustainability') return 'sustainability';
  if (path === '/knowledge' || hash === '#knowledge') return 'knowledge';
  if (path === '/factory' || hash === '#factory') return 'factory';
  if (path === '/employees' || hash === '#employees') return 'employees';
  return 'home';
}

const AppShell: React.FC = () => {
  const { user, factory, legacyRole, isAuthenticated, isLoading } = useAuth();
  const [pathname, setPathname] = useState<string>(getCurrentPath);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [backendHealthy, setBackendHealthy] = useState(false);
  const wasAuthenticatedRef = React.useRef(false);

  const pushPath = useCallback((target: string, replace = false) => {
    if (window.location.pathname.toLowerCase() !== target.toLowerCase()) {
      if (replace) {
        window.history.replaceState(null, '', target);
      } else {
        window.history.pushState(null, '', target);
      }
    }
    setPathname(target.toLowerCase());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateToScreen = useCallback((screen: ScreenId) => {
    const targetPath = screen === 'home' ? '/dashboard' : `/${screen}`;
    pushPath(targetPath);
  }, [pushPath]);

  useEffect(() => {
    const handlePopState = () => setPathname(getCurrentPath());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Redirect guards once session restoration finishes
  useEffect(() => {
    if (isLoading) return;
    if (isAuthenticated) {
      wasAuthenticatedRef.current = true;
      if (isPublicPath(pathname)) {
        pushPath('/dashboard', true);
      }
    } else if (wasAuthenticatedRef.current) {
      // Logout sends user cleanly to the public landing page
      wasAuthenticatedRef.current = false;
      pushPath('/', true);
    } else if (!isPublicPath(pathname)) {
      // Direct visit to a protected route while unauthenticated goes to /login
      pushPath('/login', true);
    }
  }, [isLoading, isAuthenticated, pathname, pushPath]);

  // Health polling only when mounted
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const data = await checkBackendHealth();
        if (active) setBackendHealthy(data.status === 'healthy');
      } catch {
        if (active) setBackendHealthy(false);
      }
    };
    void poll();
    const interval = setInterval(poll, 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#fafafa] flex flex-col items-center justify-center space-y-3">
        <img src={suvidhaLogo} alt="SUVIDHA" className="w-10 h-10 object-contain" />
        <div className="flex items-center space-x-2 text-xs text-slate-500 font-medium">
          <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
          <span>Restoring secure session...</span>
        </div>
      </div>
    );
  }

  // Unauthenticated Public Routes
  if (!isAuthenticated) {
    if (pathname === '/login') {
      return (
        <Suspense fallback={<RouteFallback fullScreen />}>
          <LoginScreen
            onNavigate={(target) => pushPath(target)}
            onSuccess={() => pushPath('/dashboard', true)}
          />
        </Suspense>
      );
    }
    if (pathname === '/register') {
      return (
        <Suspense fallback={<RouteFallback fullScreen />}>
          <RegisterFactoryScreen
            onNavigateLogin={() => pushPath('/login')}
            onSuccess={() => pushPath('/dashboard', true)}
          />
        </Suspense>
      );
    }
    if (pathname === '/accept-invite') {
      return (
        <Suspense fallback={<RouteFallback fullScreen />}>
          <AcceptInvitationScreen
            onNavigateLogin={() => pushPath('/login')}
            onSuccess={() => pushPath('/dashboard', true)}
          />
        </Suspense>
      );
    }
    return (
      <LandingScreen
        onSignIn={() => pushPath('/login')}
        onRegister={() => pushPath('/register')}
      />
    );
  }

  const currentScreen = pathToScreen(pathname);

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900 flex flex-col font-sans selection:bg-amber-500/20 selection:text-amber-900">
      <Header
        onToggleSidebar={() => setSidebarCollapsed(!sidebarCollapsed)}
        onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
        sidebarCollapsed={sidebarCollapsed}
        backendHealthy={backendHealthy}
        onNavigate={navigateToScreen}
      />

      <div className="flex flex-1 relative">
        <Sidebar
          currentScreen={currentScreen}
          onNavigate={navigateToScreen}
          collapsed={sidebarCollapsed}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          currentRole={legacyRole}
        />

        <div
          className={`flex-1 min-w-0 flex flex-col transition-all duration-200 ease-in-out ${
            sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-60'
          }`}
        >
          {/* Keyed by user + factory + screen so account switches clear all screen state */}
          <main
            key={`${currentScreen}-${user?.id || 'none'}-${factory?.id || 'none'}`}
            className="flex-1 p-4 sm:p-6 lg:p-7 animate-screen-enter"
          >
            <Suspense fallback={<RouteFallback />}>
              {currentScreen === 'home' && (
                <HomeScreen
                  onNavigate={(screen) => navigateToScreen(screen as ScreenId)}
                  currentRole={legacyRole}
                />
              )}

              {currentScreen === 'knowledge' && (
                <KnowledgeCaptureScreen currentRole={legacyRole} />
              )}

              {currentScreen === 'marketplace' && (
                <CapacityMarketplaceScreen
                  onNavigate={(screen) => navigateToScreen(screen as ScreenId)}
                  currentRole={legacyRole}
                />
              )}

              {currentScreen === 'sustainability' && (
                <SustainabilityAdvisorScreen
                  currentRole={legacyRole}
                  onNavigate={(screen) => navigateToScreen(screen as ScreenId)}
                />
              )}

              {currentScreen === 'factory' && <FactoryProfileScreen />}

              {currentScreen === 'employees' && <EmployeeManagementScreen />}
            </Suspense>
          </main>

          <Footer />
        </div>
      </div>
    </div>
  );
};

export function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}

export default App;
