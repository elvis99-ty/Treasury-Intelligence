import React, { useState, useEffect } from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import API from './api/axios';
import Navbar from './components/Navbar';
import LandingPage from './pages/LandingPage';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import OnboardingWizard from './components/OnboardingWizard';
import LoadingScreen from './components/LoadingScreen';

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

  const isTreasuryView = location.pathname.startsWith('/dashboard');
  const savedDashboardDark = localStorage.getItem('ti_theme') === 'dark';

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
    </div>
  );
}

export default App;