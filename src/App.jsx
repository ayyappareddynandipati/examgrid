import React, { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';

import Login from './components/Login';
import SplashPage from './pages/splash';
import Landing from './pages/Landing';

const ChangePassword = lazy(() => import('./components/ChangePassword'));
const StudentDashboard = lazy(() => import('./pages/StudentDashboard'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const InvigilatorDashboard = lazy(() => import('./pages/InvigilatorDashboard'));

function App() {
  // Show the splash only on the first visit in this browser tab, not on every refresh.
  const [showSplash, setShowSplash] = useState(() => !sessionStorage.getItem('splashShown'));

  useEffect(() => {
    if (!showSplash) return;
    sessionStorage.setItem('splashShown', '1');
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 1800);

    return () => clearTimeout(timer);
  }, [showSplash]);

  const [user, setUser] = useState(() => {
    const saved = sessionStorage.getItem('authSession');
    return saved ? JSON.parse(saved) : null;
  });

  const logout = () => {
    sessionStorage.removeItem('authSession');
    setUser(null);
  };

  const ProtectedRoute = ({ roleRequired, children }) => {
    if (!user) return <Navigate to="/login" replace />;
    if (roleRequired && user.role !== roleRequired) return <Navigate to="/login" replace />;
    return children;
  };

  const handleLogin = (userData) => {
    setUser(userData);
    sessionStorage.setItem('authSession', JSON.stringify(userData));
  };

  if (showSplash) {
    return <SplashPage />;
  }

  return (
    <Router>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center text-sm text-[#4b5565]">
            Loading view...
          </div>
        }
      >
        <Routes>
          <Route
            path="/"
            element={user ? <Navigate to={`/dashboard/${user.role}`} replace /> : <Landing onLogin={handleLogin} />}
          />
          <Route path="/login" element={<Login onLogin={handleLogin} />} />
          <Route path="/change-password" element={<ChangePassword />} />

          <Route
            path="/dashboard/admin/*"
            element={
              <ProtectedRoute roleRequired="admin">
                <AdminDashboard logout={logout} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/student"
            element={
              <ProtectedRoute roleRequired="student">
                <StudentDashboard logout={logout} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/invigilator"
            element={
              <ProtectedRoute roleRequired="invigilator">
                <InvigilatorDashboard logout={logout} />
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Router>
  );
}

export default App;
