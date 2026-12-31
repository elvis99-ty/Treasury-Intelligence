import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import API from './api/axios';
import Navbar from './components/Navbar';
import LandingPage from './pages/LandingPage';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import OnboardingWizard from './components/OnboardingWizard';
import LoadingScreen from './components/LoadingScreen';
import LaunchCountdownGate, { LAUNCH_TARGET_MS } from './components/LaunchCountdownGate';

const PREVIEW_STORAGE_KEY = 'ti_launch_preview';
const PREVIEW_PASSCODE = 'victech';

const resolveInitialLaunchState = () => {
  const params = new URLSearchParams(window.location.search);
  const previewParam = params.get('preview');
  const testParam = params.get('test');

  // Founder 10-second live unlock simulation: ?preview=victech&test=10
  if (previewParam === PREVIEW_PASSCODE && testParam && Number(testParam) > 0) {
    return {
      isLaunched: false,
      isPreviewBypass: false,
      testSeconds: Math.min(300, Math.max(3, Number(testParam))),
    };
  }

  // Exit preview mode: ?preview=off
  if (previewParam === 'off') {
    sessionStorage.removeItem(PREVIEW_STORAGE_KEY);
    params.delete('preview');
    const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
    return {
      isLaunched: Date.now() >= LAUNCH_TARGET_MS,
      isPreviewBypass: false,
      testSeconds: null,
    };
  }

  // Activate Super Admin preview bypass: ?preview=victech
  if (previewParam === PREVIEW_PASSCODE) {
    sessionStorage.setItem(PREVIEW_STORAGE_KEY, '1');
    params.delete('preview');
    const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
    return {
      isLaunched: true,
      isPreviewBypass: true,
      testSeconds: null,
    };
  }

  const alreadyLaunched = Date.now() >= LAUNCH_TARGET_MS;
  const savedPreview = sessionStorage.getItem(PREVIEW_STORAGE_KEY) === '1';

  return {
    isLaunched: alreadyLaunched || savedPreview,
    isPreviewBypass: !alreadyLaunched && savedPreview,
    testSeconds: null,
  };
};

function App() {
  const location = useLocation();
  const [launchState, setLaunchState] = useState(resolveInitialLaunchState);
  const [isVerifying, setIsVerifying] = useState(true);
  const [authState, setAuthState] = useState({
    isAuthenticated: false,
    isOnboarded: false,
    user: null
  });

  const handleLaunchUnlocked = useCallback(() => {
    setLaunchState({ isLaunched: true, isPreviewBypass: false, testSeconds: null });
  }, []);

  const handleReturnToCountdown = useCallback(() => {
    sessionStorage.removeItem(PREVIEW_STORAGE_KEY);
    setLaunchState({
      isLaunched: Date.now() >= LAUNCH_TARGET_MS,
      isPreviewBypass: false,
      testSeconds: null,
    });
  }, []);

  useEffect(() => {
    const verifyNodeStatus = async () => {
      // 1. Check local storage for existing session
      const storedData = localStorage.getItem('userInfo');
      
      if (!storedData) {
        setAuthState({ isAuthenticated: false, isOnboarded: false, user: null });
        setIsVerifying(false);
        return;
      }

      let userInfo;
      try {
        userInfo = JSON.parse(storedData);
      } catch (e) {
        localStorage.removeItem('userInfo');
        setAuthState({ isAuthenticated: false, isOnboarded: false, user: null });
        setIsVerifying(false);
        return;
      }

      if (!userInfo?.token) {
        setAuthState({ isAuthenticated: false, isOnboarded: false, user: null });
        setIsVerifying(false);
        return;
      }

      try {
        // 2. LIVE Check from Server to get the source of truth
        const { data } = await API.get('/user/dashboard-data');

        // 3. Update state based on REAL database values (isOnboarded is key here)
        setAuthState({
          isAuthenticated: true,
          isOnboarded: data.isOnboarded, 
          user: data
        });
      } catch (error) {
        console.error("Auth sync error:", error.response?.status);

        // Logout only on definitive auth failure (401/403)
        if (error.response?.status === 401 || error.response?.status === 403) {
          localStorage.removeItem('userInfo');
          setAuthState({ isAuthenticated: false, isOnboarded: false, user: null });
        }
        // If server is down (500), we don't wipe local storage, but we stop the loading state
      } finally {
        setIsVerifying(false);
      }
    };

    verifyNodeStatus();
  }, [location.pathname]); 

  const isTreasuryView = location.pathname.startsWith('/dashboard');
  const savedDashboardDark = localStorage.getItem('ti_theme') === 'dark';

  // Official Launch Countdown Gate (auto-unlocks at 12:00 AM WAT, 1 Jan 2027)
  if (!launchState.isLaunched) {
    return (
      <LaunchCountdownGate
        onUnlocked={handleLaunchUnlocked}
        testSeconds={launchState.testSeconds}
      />
    );
  }

  // Initializing View
  if (isVerifying) {
    return (
      <LoadingScreen
        message="Verifying Session..."
        submessage="Loading your Treasury Intelligence workspace..."
        isDarkMode={isTreasuryView && savedDashboardDark}
      />
    );
  }

  return (
    <div className={`min-h-screen selection:bg-blue-500/20 ${isTreasuryView && savedDashboardDark ? 'bg-slate-950' : 'bg-white'}`}>
      {/* Hide Navbar only when inside the Dashboard layout */}
      {!isTreasuryView && <Navbar />}
      
      <Routes>
        {/* Landing Page */}
        <Route path="/" element={
          authState.isAuthenticated ? (
            <Navigate to={authState.isOnboarded ? "/dashboard" : "/dashboard/setup"} replace />
          ) : (
            <LandingPage />
          )
        } />

        {/* Auth Route */}
        <Route path="/auth" element={
          authState.isAuthenticated ? (
            <Navigate to={authState.isOnboarded ? "/dashboard" : "/dashboard/setup"} replace />
          ) : <Register />
        } />

        {/* Main Dashboard - Protected */}
        <Route 
          path="/dashboard" 
          element={
            authState.isAuthenticated ? (
              authState.isOnboarded ? <Dashboard /> : <Navigate to="/dashboard/setup" replace />
            ) : <Navigate to="/auth" replace />
          } 
        />

        {/* Onboarding Wizard - Protected */}
        <Route 
          path="/dashboard/setup" 
          element={
            authState.isAuthenticated ? (
              authState.isOnboarded ? <Navigate to="/dashboard" replace /> : <OnboardingWizard />
            ) : <Navigate to="/auth" replace />
          } 
        />

        {/* Catch All Redirect */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* Subtle Super Admin Preview indicator before midnight launch */}
      {launchState.isPreviewBypass && Date.now() < LAUNCH_TARGET_MS && (
        <button
          type="button"
          onClick={handleReturnToCountdown}
          className="fixed bottom-4 right-4 z-[9990] inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-slate-900 text-white text-[11px] font-bold tracking-wide shadow-lg border border-slate-700 hover:bg-blue-600 transition-colors cursor-pointer"
          title="Return to public launch countdown gate"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Admin Preview • View Countdown</span>
        </button>
      )}
    </div>
  );
}

export default App;