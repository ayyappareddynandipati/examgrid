import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import './Login.css';
import AppLogo from './AppLogo';
import { Form, Field } from './Form';
import { APP_NAME, ORG_SUBTITLE } from '../config';
import { GraduationCap, UserCheck, Shield, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useToast } from '../pages/ToastProvider';
import { PropagateLoader } from 'react-spinners';

const MIN_PASSWORD_LENGTH = 8; // same as backend/utils/passwordRules.js

function ChangePassword() {
  // Set when the login page sends a user here to replace their first password.
  const { firstLogin = false, role: loginRole, userId: loginId } = useLocation().state || {};
  const [role, setRole] = useState(loginRole || 'student');
  const [userId, setUserId] = useState(loginId || '');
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

  const withToggle = (shown, setShown) => (input) => (
    <div className="password-input-container">
      {input}
      <button
        type="button"
        className="toggle-password button-tag"
        onClick={() => setShown(!shown)}
        aria-label={shown ? 'Hide password' : 'Show password'}
        disabled={loading}
      >
        {shown ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
      </button>
    </div>
  );

  const handleChangePassword = async () => {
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
        showToast('Password updated. Sign in with the new one.', 'success');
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
          {firstLogin && (
            <p className="mb-4 text-sm text-[#4b5565]">
              This is your first sign-in. Choose your own password to continue.
            </p>
          )}

          <Form key={role} onSubmit={handleChangePassword}>
            <Field name="userId" required>
              <input
                className="input-tag"
                type="text"
                aria-label="User ID"
                placeholder="User ID *"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                disabled={loading}
              />
            </Field>

            <Field name="currentPassword" required wrap={withToggle(showCurrentPassword, setShowCurrentPassword)}>
              <input
                className="input-tag"
                type={showCurrentPassword ? 'text' : 'password'}
                aria-label="Current password"
                placeholder="Current password *"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={loading}
              />
            </Field>

            <Field name="newPassword" required wrap={withToggle(showNewPassword, setShowNewPassword)}>
              <input
                className="input-tag"
                type={showNewPassword ? 'text' : 'password'}
                aria-label="New password"
                placeholder={`New password * (${MIN_PASSWORD_LENGTH}+ characters)`}
                minLength={MIN_PASSWORD_LENGTH}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={loading}
              />
            </Field>

            <Field name="confirmPassword" required wrap={withToggle(showConfirmPassword, setShowConfirmPassword)}>
              <input
                className="input-tag"
                type={showConfirmPassword ? 'text' : 'password'}
                aria-label="Confirm new password"
                placeholder="Confirm new password *"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={loading}
              />
            </Field>

            {loading ? (
              <div className="loader-container">
                <PropagateLoader color="#1e3a8a" size={12} />
              </div>
            ) : (
              <button type="submit" className="login-button button-tag">
                Update password
              </button>
            )}
          </Form>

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
