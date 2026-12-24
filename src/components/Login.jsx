import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import AppLogo from './AppLogo';
import { APP_NAME, ORG_SUBTITLE, DEMO_MODE } from '../config';
import DemoLogin from './DemoLogin';
import { Form, Field } from './Form';
import usePageTitle from '../hooks/usePageTitle';
import { GraduationCap, UserCheck, Shield, Eye, EyeOff, AlertTriangle, ArrowLeft } from 'lucide-react';
import { useToast } from '../pages/ToastProvider';
import { PropagateLoader } from 'react-spinners';

const PREVIEW_ROOMS = [
  { no: 'G001', exam: 'CS301 · 30 students', staff: 'Invigilator A', help: true },
  { no: 'A101', exam: 'CS301 + CS302 · 30', staff: 'Invigilator B' },
  { no: 'A102', exam: 'CS302 · 28 students', staff: 'Invigilator C' },
  { no: 'B201', exam: 'EC301 · 36 students', staff: 'Invigilator D' },
];

const ROLES = [
  { id: 'student', label: 'Student', icon: GraduationCap },
  { id: 'invigilator', label: 'Invigilator', icon: UserCheck },
  { id: 'admin', label: 'Admin', icon: Shield },
];

const LABEL = 'block text-xs font-medium text-gray-700 mb-1.5';

function Login({ onLogin }) {
  usePageTitle('Sign in');
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [role, setRole] = useState('student');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setLoading(true);

    try {
      const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/auth/login`, {
        role,
        userId,
        password,
      });

      if (response.data.success && response.data.user.mustChangePassword) {
        // First login: the server allows nothing until the user chooses a password.
        navigate('/change-password', { state: { firstLogin: true, role, userId } });
      } else if (response.data.success) {
        const userData = {
          role,
          userId,
          name: response.data.user.name,
          token: response.data.token || null,
          readOnly: !!response.data.user.readOnly,
        };

        sessionStorage.setItem('authSession', JSON.stringify(userData));
        if (onLogin) onLogin(userData);

        showToast('Signed in', 'success');

        switch (role) {
          case 'student':
            navigate('/dashboard/student');
            break;
          case 'invigilator':
            navigate('/dashboard/invigilator');
            break;
          case 'admin':
            navigate('/dashboard/admin');
            break;
          default:
            navigate('/');
        }
      } else {
        showToast(response.data.msg || 'Sign in failed', 'error');
      }
    } catch (error) {
      showToast(error.response?.data?.msg || 'Sign in failed. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#f5f7fa] text-[#111827]">
      {/* Left: Sign-in form */}
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16 bg-white">
        <div className="mx-auto w-full max-w-md">
          <Link to="/" className="inline-flex items-center gap-3 text-inherit no-underline mb-8">
            <AppLogo size={36} />
            <div className="leading-tight">
              <div className="font-bold text-lg">{APP_NAME}</div>
              <div className="text-xs text-gray-600">{ORG_SUBTITLE}</div>
            </div>
          </Link>

          <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
          <p className="mt-1 text-sm text-gray-600">Choose your role and enter your credentials.</p>

          {/* Role selector */}
          <div className="mt-6 grid grid-cols-3 gap-2 rounded-xl bg-[#f5f7fa] p-1 border border-gray-900/8">
            {ROLES.map((r) => {
              const active = role === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setRole(r.id);
                    setUserId('');
                    setPassword('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs sm:text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#1e3a8a] text-white shadow-sm'
                      : 'text-gray-600 hover:text-[#111827]'
                  }`}
                >
                  <r.icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>{r.label}</span>
                </button>
              );
            })}
          </div>

          <Form key={role} onSubmit={handleLogin} className="mt-5 space-y-4">
            <Field name="userId" label="User ID" required labelClass={LABEL}>
              <input
                type="text"
                placeholder="Enter your User ID"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                disabled={loading}
                className="w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#1e3a8a] focus:ring-2 focus:ring-[#1e3a8a]/15 disabled:opacity-60"
              />
            </Field>

            <Field
              name="password"
              label="Password"
              required
              labelClass={LABEL}
              wrap={(input) => (
                <div className="relative">
                  {input}
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    disabled={loading}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              )}
            >
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                className="w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-[#1e3a8a] focus:ring-2 focus:ring-[#1e3a8a]/15 disabled:opacity-60"
              />
            </Field>

            {loading ? (
              <div className="flex justify-center py-3">
                <PropagateLoader color="#1e3a8a" size={12} />
              </div>
            ) : (
              <button
                type="submit"
                className="w-full rounded-lg bg-[#1e3a8a] py-2.5 text-sm font-semibold text-white hover:bg-[#1e40af] transition-colors"
              >
                Sign in
              </button>
            )}
          </Form>

          {DEMO_MODE && (
            <div className="mt-6 border-t border-gray-900/8 pt-5">
              <p className="text-sm font-semibold text-[#111827] mb-3">Try the live demo · no sign-up</p>
              <DemoLogin onLogin={onLogin} />
            </div>
          )}

          <div className="mt-6 flex items-center justify-between text-xs text-gray-600">
            <Link to="/" className="inline-flex items-center gap-1 hover:text-[#111827] transition-colors">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to home
            </Link>
            <button
              type="button"
              onClick={() => !loading && navigate('/change-password')}
              className="hover:text-[#111827] underline underline-offset-4 transition-colors"
            >
              Change password
            </button>
          </div>
        </div>
      </div>

      {/* Right: Dark live-board preview panel */}
      <div className="hidden lg:flex flex-col justify-center bg-[#0b0d14] text-[#eef0f5] px-12 xl:px-16">
        <div className="mx-auto w-full max-w-lg">
          <span className="inline-block rounded-full border border-blue-300/35 px-3 py-1 text-xs text-blue-300 mb-5">
            Live exam-day preview
          </span>
          <h2 className="text-3xl font-bold leading-tight tracking-tight">
            One control board for every hall and invigilator.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#a3a9b8]">
            Track seat allocations, live attendance, and room help requests in real time.
          </p>

          <div className="mt-8 rounded-2xl bg-white p-5 text-[#111827] shadow-[0_30px_80px_rgba(0,0,0,0.45)]">
            <div className="flex items-center justify-between mb-4">
              <span className="font-semibold text-sm">Exam day · FN session</span>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Preview</span>
            </div>
            <div className="mb-4 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" /> G001 · Need answer sheets
              </span>
              <span>just now</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {PREVIEW_ROOMS.map((r) => (
                <div key={r.no} className="rounded-lg border border-gray-900/8 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold">{r.no}</span>
                    <span className={r.help ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
                      {r.help ? 'Help' : 'Running'}
                    </span>
                  </div>
                  <p className="mt-1 text-gray-600">
                    {r.exam}
                    <br />
                    {r.staff}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;
