import React, { useState, useEffect } from 'react';
import { Routes, Route, Link, useLocation, Navigate } from 'react-router-dom';
import API from './api/axios';
import Navbar from './components/Navbar';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import OnboardingWizard from './components/OnboardingWizard';

function App() {
  const location = useLocation();
  const [isVerifying, setIsVerifying] = useState(true);
  const [authState, setAuthState] = useState({
    isAuthenticated: false,
    isOnboarded: false,
    user: null
  });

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

  // Initializing Terminal View
  if (isVerifying) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center">
        <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-blue-500 font-mono text-[10px] tracking-[0.3em] uppercase animate-pulse">
          Authenticating Terminal...
        </p>
      </div>
    );
  }

  const isTreasuryView = location.pathname.startsWith('/dashboard');

  return (
    <div className="min-h-screen bg-slate-950 selection:bg-blue-500/30">
      {/* Hide Navbar only when inside the Dashboard layout */}
      {!isTreasuryView && <Navbar />}
      
      <Routes>
        {/* Landing Page */}
        <Route path="/" element={
          authState.isAuthenticated ? (
            <Navigate to={authState.isOnboarded ? "/dashboard" : "/dashboard/setup"} replace />
          ) : (
            <div className="pt-32 flex flex-col items-center justify-center text-center px-4">
              <h1 className="text-5xl md:text-7xl font-black text-white tracking-tighter leading-tight">
                Master Your <span className="text-blue-500">Capital.</span>
              </h1>
              <p className="mt-6 text-slate-400 max-w-xl text-lg">
                High-fidelity treasury management and fiscal ledger synchronization.
              </p>
              <div className="mt-10">
                <Link to="/auth" className="bg-white text-black px-10 py-4 rounded-full font-bold hover:bg-blue-500 hover:text-white transition-all shadow-xl shadow-white/5">
                  Initialize Treasury
                </Link>
              </div>
            </div>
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
    </div>
  );
}

export default App;