import React, { useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Menu, Eye } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import AppLogo from '../components/AppLogo';
import { APP_NAME } from '../config';
import Home from './Home';
import ManageRooms from './ManageRooms';
import ExamSchedules from './ExamSchedules';
import AllocateSeats from './AllocateSeats';
import AllocateFaculty from './AllocateFaculty';
import AddUser from './AddUsers';
import SendNotifications from './SendMails';
import ExamDay from './ExamDay';

const AdminDashboard = ({ logout }) => {
  // On phones and tablets the sidebar is a slide-in menu; on large screens it is always shown.
  const [menuOpen, setMenuOpen] = useState(false);
  const readOnly = (() => {
    try { return !!JSON.parse(sessionStorage.getItem('authSession') || 'null')?.readOnly; } catch { return false; }
  })();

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
        {readOnly && (
          <div className="flex items-start gap-2 bg-amber-50 border-b border-amber-200 px-4 sm:px-8 py-2.5 text-sm text-amber-900">
            <Eye className="h-4 w-4 mt-0.5 shrink-0" />
            <span><strong>Demo mode, view only.</strong> Look around freely: buttons that would change data are turned off.</span>
          </div>
        )}
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/manage-rooms" element={<ManageRooms />} />
          <Route path="/exam-schedules" element={<ExamSchedules />} />
          <Route path="/allocate-seats" element={<AllocateSeats />} />
          <Route path="/allocate-faculty" element={<AllocateFaculty />} />
          <Route path="/add-user" element={<AddUser/>} />
          <Route path="/send-mails" element={<SendNotifications />} />
          <Route path="/exam-day" element={<ExamDay />} />
        </Routes>
      </div>
    </div>
  );
};

export default AdminDashboard;
