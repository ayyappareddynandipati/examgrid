import React, { useState, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

import Login from './components/Login';
import Landing from './pages/Landing';
import { loadDashboard } from './utils/dashboards';

const ChangePassword = lazy(() => import('./components/ChangePassword'));
const StudentDashboard = lazy(loadDashboard.student);
const AdminDashboard = lazy(loadDashboard.admin);
const InvigilatorDashboard = lazy(loadDashboard.invigilator);
const NotFound = lazy(() => import('./pages/NotFound'));

function App() {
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
    if (roleRequired && user.role !== roleRequired) return <Navigate to={`/dashboard/${user.role}`} replace />;
    return children;
  };

  const handleLogin = (userData) => {
    setUser(userData);
    sessionStorage.setItem('authSession', JSON.stringify(userData));
  };

  return (
    <Router>
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center" role="status" aria-label="Loading">
            <Loader2 className="h-7 w-7 animate-spin text-[#1e3a8a]" />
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
                <AdminDashboard logout={logout} onLogin={handleLogin} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/student"
            element={
              <ProtectedRoute roleRequired="student">
                <StudentDashboard logout={logout} onLogin={handleLogin} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/invigilator"
            element={
              <ProtectedRoute roleRequired="invigilator">
                <InvigilatorDashboard logout={logout} onLogin={handleLogin} />
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </Router>
  );
}

export default App;
