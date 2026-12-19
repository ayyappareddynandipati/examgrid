import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import './Login.css';
import AppLogo from './AppLogo';
import { APP_NAME, ORG_SUBTITLE } from '../config';
import { GraduationCap, UserCheck, Shield, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useToast } from '../pages/ToastProvider';
import { PropagateLoader } from 'react-spinners';

function ChangePassword() {
  const [role, setRole] = useState('student');
  const [userId, setUserId] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const { showToast } = useToast();
  const navigate = useNavigate();

  const roles = ['student', 'invigilator', 'admin'];

  const icons = {
    student: <GraduationCap size={20} strokeWidth={1.5} />,
    invigilator: <UserCheck size={20} strokeWidth={1.5} />,
    admin: <Shield size={20} strokeWidth={1.5} />,
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();

    if (!role || !userId || !currentPassword || !newPassword || !confirmPassword) {
      showToast('Please fill all fields', 'error');
      return;
    }

    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match', 'error');
      return;
    }

    if (newPassword === currentPassword) {
      showToast('New password must be different', 'error');
      return;
    }

    setLoading(true);

    try {
      const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/auth/change-password`, {
        role,
        userId,
        currentPassword,
        newPassword,
      });

      if (response.data.success) {
        showToast('Password updated', 'success');
        setTimeout(() => navigate('/login'), 1500);
      } else {
        showToast(response.data.msg || 'Failed to change password', 'error');
      }
    } catch (error) {
      showToast(
        error.response?.data?.msg || 'Failed to change password. Please try again.',
        'error'
      );
    } finally {
      setLoading(false);
    }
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
              type="button"
              className={role === r ? 'active' : ''}
              id="button-tag"
              onClick={() => {
                setRole(r);
                setUserId('');
              }}
              disabled={loading}
            >
              {r.charAt(0).toUpperCase() + r.slice(1)}
            </button>
          ))}
        </div>

        <div className="password-form-container">
          <div className="icon mx-auto">{icons[role]}</div>
          <h3 className="heading-3">
            Change {role} password
          </h3>

          <form onSubmit={handleChangePassword}>
            <input
              className="input-tag"
              type="text"
              placeholder="User ID"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              required
              disabled={loading}
            />

            <div className="password-input-container">
              <input
                className="input-tag"
                type={showCurrentPassword ? 'text' : 'password'}
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                disabled={loading}
              />
              <button
                type="button"
                className="toggle-password button-tag"
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                disabled={loading}
              >
                {showCurrentPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
              </button>
            </div>

            <div className="password-input-container">
              <input
                className="input-tag"
                type={showNewPassword ? 'text' : 'password'}
                placeholder="New password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                disabled={loading}
              />
              <button
                type="button"
                className="toggle-password button-tag"
                onClick={() => setShowNewPassword(!showNewPassword)}
                aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                disabled={loading}
              >
                {showNewPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
              </button>
            </div>

            <div className="password-input-container">
              <input
                className="input-tag"
                type={showConfirmPassword ? 'text' : 'password'}
                placeholder="Confirm new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={loading}
              />
              <button
                type="button"
                className="toggle-password button-tag"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                disabled={loading}
              >
                {showConfirmPassword ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
              </button>
            </div>

            {loading ? (
              <div className="loader-container">
                <PropagateLoader color="#1e3a8a" size={12} />
              </div>
            ) : (
              <button type="submit" className="login-button button-tag">
                Update password
              </button>
            )}
          </form>

          <button
            type="button"
            onClick={() => !loading && navigate('/login')}
            className="back-link button-tag"
            disabled={loading}
          >
            <ArrowLeft size={14} strokeWidth={1.5} />
            <span>Back to sign in</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default ChangePassword;
