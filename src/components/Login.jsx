import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import './Login.css';
import AppLogo from './AppLogo';
import { APP_NAME, ORG_SUBTITLE, DEMO_MODE } from '../config';
import DemoLogin from './DemoLogin';
import { GraduationCap, UserCheck, Shield, Eye, EyeOff } from 'lucide-react';
import { useToast } from '../pages/ToastProvider';
import { PropagateLoader } from 'react-spinners';

function Login({ onLogin }) {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [role, setRole] = useState('student');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!userId || !password) {
      showToast('Please enter both user ID and password', 'error');
      return;
    }

    setLoading(true);

    try {
      const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/auth/login`, {
        role,
        userId,
        password,
      });

      if (response.data.success) {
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

  const roles = ['student', 'invigilator', 'admin'];

  const icons = {
    student: <GraduationCap size={20} strokeWidth={1.5} />,
    invigilator: <UserCheck size={20} strokeWidth={1.5} />,
    admin: <Shield size={20} strokeWidth={1.5} />,
  };

  const getTranslateValue = () => {
    const index = roles.indexOf(role);
    return `translateX(-${index * 33.3333}%)`;
  };

  return (
    <div className="auth-page-container">
      <div className="login-container">
        <div className="logo-container">
          <AppLogo />
        </div>

        <div className="app-name">{APP_NAME}<div className="app-org">{ORG_SUBTITLE}</div></div>

        <div className="role-buttons">
          {roles.map((r) => (
            <button
              key={r}
              id="button-tag"
              type="button"
              className={role === r ? 'active' : ''}
              onClick={() => {
                setRole(r);
                setUserId('');
                setPassword('');
              }}
              disabled={loading}
            >
              {r.charAt(0).toUpperCase() + r.slice(1)}
            </button>
          ))}
        </div>

        <div className="slider">
          <div className="slides" style={{ transform: getTranslateValue() }}>
            {roles.map((r) => (
              <div className="slide" key={r}>
                <div className="icon">{icons[r]}</div>
                <h3 className="heading-3">{r.charAt(0).toUpperCase() + r.slice(1)} sign in</h3>
                <input
                  className="input-tag"
                  type="text"
                  placeholder="User ID"
                  value={role === r ? userId : ''}
                  onChange={(e) => role === r && setUserId(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !loading && handleLogin()}
                  disabled={loading}
                />
                <div className="password-input-container">
                  <input
                    className="input-tag"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Password"
                    value={role === r ? password : ''}
                    onChange={(e) => role === r && setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !loading && handleLogin()}
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="toggle-password button-tag"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    disabled={loading}
                  >
                    {showPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
                  </button>
                </div>

                {loading ? (
                  <div className="loader-container">
                    <PropagateLoader color="#1e3a8a" size={12} />
                  </div>
                ) : (
                  <button type="button" className="login-button button-tag" onClick={handleLogin}>
                    Sign in
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {DEMO_MODE && (
          <div className="mt-6 mb-4 border-t border-gray-900/8 pt-5 text-left">
            <p className="text-sm font-semibold text-[#111827] mb-3">Or try the live demo</p>
            <DemoLogin onLogin={onLogin} />
          </div>
        )}

        <div className="flex justify-center gap-6">
          <p onClick={() => !loading && navigate('/')} className="change-password-link">
            ← Back to home
          </p>
          <p onClick={() => !loading && navigate('/change-password')} className="change-password-link">
            Change password
          </p>
        </div>
      </div>
    </div>
  );
}

export default Login;
