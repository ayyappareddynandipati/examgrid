import React, { lazy, Suspense, useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Menu } from 'lucide-react';
import DemoBanner from '../components/DemoBanner';
import Sidebar from '../components/Sidebar';
import AppLogo from '../components/AppLogo';
import NotFoundCard from '../components/NotFoundCard';
import usePageTitle from '../hooks/usePageTitle';
import { APP_NAME } from '../config';
import Home from './Home';

// Home is the first page, so it comes with the dashboard. The others load when opened.
const ManageRooms = lazy(() => import('./ManageRooms'));
const ExamSchedules = lazy(() => import('./ExamSchedules'));
const AllocateSeats = lazy(() => import('./AllocateSeats'));
const AllocateFaculty = lazy(() => import('./AllocateFaculty'));
const AddUser = lazy(() => import('./AddUsers'));
const SendNotifications = lazy(() => import('./SendMails'));
const ExamDay = lazy(() => import('./ExamDay'));

const AdminDashboard = ({ logout, onLogin }) => {
  usePageTitle('Admin Dashboard');
  // On phones and tablets the sidebar is a slide-in menu; on large screens it is always shown.
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[#f5f7fa]">
      <Sidebar logout={logout} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="flex-1 min-w-0 lg:ml-64">
        <div className="lg:hidden sticky top-0 z-30 flex items-center gap-3 h-14 px-4 bg-[#0f172a] text-[#eef0f5]">
          <button
            onClick={() => setMenuOpen(true)}
            className="p-2 -ml-2 rounded-lg hover:bg-white/10"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <AppLogo size={28} />
          <span className="font-semibold">{APP_NAME}</span>
        </div>
        <DemoBanner variant="strip" onLogin={onLogin} />
        <Suspense fallback={<p role="status" className="p-8 text-sm text-[#5b6476]">Loading…</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/manage-rooms" element={<ManageRooms />} />
            <Route path="/exam-schedules" element={<ExamSchedules />} />
            <Route path="/allocate-seats" element={<AllocateSeats />} />
            <Route path="/allocate-faculty" element={<AllocateFaculty />} />
            <Route path="/add-user" element={<AddUser/>} />
            <Route path="/send-mails" element={<SendNotifications />} />
            <Route path="/exam-day" element={<ExamDay />} />
            <Route path="*" element={<div className="flex justify-center px-5 py-16"><NotFoundCard /></div>} />
          </Routes>
        </Suspense>
      </div>
    </div>
  );
};

export default AdminDashboard;
