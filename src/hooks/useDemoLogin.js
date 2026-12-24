import { startTransition, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { DEMO_PASSWORD } from '../config';
import { useToast } from '../pages/ToastProvider';
import { loadDashboard } from '../utils/dashboards';
import { demoErrorMessage } from '../utils/demoError';

// Demo sign-ins already made in this tab, so going back to a role does not sign
// in again. Kept well under the 8 hours a token lasts; a page reload clears it.
const REUSE_MS = 60 * 60 * 1000;
const signedIn = new Map();

const signIn = async ({ role, userId }) => {
  const saved = signedIn.get(role);
  if (saved && Date.now() - saved.at < REUSE_MS) return saved.session;
  const { data } = await axios.post(
    `${import.meta.env.VITE_API_URL}/api/auth/login`,
    { role, userId, password: DEMO_PASSWORD },
    { timeout: 90000 },
  );
  const session = { role, userId, name: data.user.name, token: data.token, readOnly: !!data.user.readOnly };
  signedIn.set(role, { session, at: Date.now() });
  return session;
};

// Signs in with a public demo account and opens its dashboard.
// "busy" is the role being signed in, or null.
export default function useDemoLogin(onLogin) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(null);

  const start = async (demo) => {
    if (busy) return;
    setBusy(demo.role);
    try {
      const [session] = await Promise.all([signIn(demo), loadDashboard[demo.role]()]);
      sessionStorage.setItem('authSession', JSON.stringify(session));
      // A transition keeps the current page on screen until the next one is ready.
      // "busy" ends inside it, so a second role cannot be pressed before that:
      // the first page would then load its data with the second role's login.
      startTransition(() => {
        onLogin?.(session);
        navigate(`/dashboard/${demo.role}`);
        setBusy(null);
      });
    } catch (error) {
      setBusy(null);
      showToast(demoErrorMessage(error), 'error');
    }
  };

  return { busy, start };
}
