import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { APP_NAME, ORG_NAME } from '../config';
import {
  Home,
  Building2,
  Calendar,
  Users,
  UserCheck,
  LayoutGrid,
  LogOut,
  UserPlus,
  Mail,
  Radio,
  X,
} from 'lucide-react';

const Sidebar = ({ logout: onLogout, open = false, onClose = () => {} }) => {
  const navigate = useNavigate();

  const navItems = [
    { path: '/dashboard/admin/', name: 'Overview', icon: Home },
    { path: '/dashboard/admin/exam-day', name: 'Exam day (live)', icon: Radio },
    { path: '/dashboard/admin/manage-rooms', name: 'Rooms', icon: Building2 },
    { path: '/dashboard/admin/exam-schedules', name: 'Exam schedules', icon: Calendar },
    { path: '/dashboard/admin/allocate-seats', name: 'Seat allocation', icon: Users },
    { path: '/dashboard/admin/allocate-faculty', name: 'Faculty duty', icon: UserCheck },
    { path: '/dashboard/admin/add-user', name: 'Users', icon: UserPlus },
    { path: '/dashboard/admin/send-mails', name: 'Notifications', icon: Mail },
  ];

  const logout = () => {
    if (onLogout) {
      onLogout();
    } else {
      sessionStorage.removeItem('authSession');
    }
    navigate('/login');
  };

  return (
    <>
    {open && (
      <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={onClose} aria-hidden="true" />
    )}
    <aside
      className={`fixed left-0 top-0 h-full w-64 bg-[#0f172a] text-[#eef0f5] border-r border-white/10 z-50 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
        open ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="px-4 py-5 border-b border-white/10">
        <div className="flex items-center gap-3">
          <button onClick={onClose} className="lg:hidden order-last ml-auto p-1.5 rounded-lg hover:bg-white/10" aria-label="Close menu">
            <X className="h-4 w-4" />
          </button>
          <div className="w-9 h-9 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center shrink-0">
            <LayoutGrid className="h-[18px] w-[18px] text-[#eef0f5]" strokeWidth={1.5} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] font-semibold leading-tight text-[#eef0f5] truncate">
              {APP_NAME}
            </h1>
            <p className="text-xs text-[#a3a9b8] mt-0.5 truncate">
              {ORG_NAME || 'Exam cell'}
            </p>
          </div>
        </div>
      </div>

      <nav className="mt-4 px-3 flex-1">
        <p className="px-3 mb-2 text-xs text-[#7a8296]">Administration</p>
        <ul className="space-y-1">
          {navItems.map((item) => (
            <li key={item.path}>
              <NavLink
                to={item.path}
                end
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 h-9 px-3 rounded-lg text-sm transition-colors duration-150 ${
                    isActive
                      ? 'bg-white/10 text-white font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                      : 'text-[#a3a9b8] hover:bg-white/5 hover:text-[#eef0f5]'
                  }`
                }
              >
                <span className="w-5 flex items-center justify-center shrink-0">
                  <item.icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
                </span>
                <span className="truncate">{item.name}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="p-4 border-t border-white/10 flex justify-between items-center">
        <span className="text-xs text-[#7a8296]">Exam Cell</span>
        <button
          onClick={logout}
          className="flex items-center gap-2 px-2.5 h-8 text-xs text-[#a3a9b8] hover:text-white hover:bg-white/10 rounded-lg transition-colors duration-150"
          title="Sign out"
        >
          <LogOut className="h-4 w-4" strokeWidth={1.5} />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
    </>
  );
};

export default Sidebar;
