import { useEffect } from 'react';
import { Eye } from 'lucide-react';
import { DEMO_LOGINS, DEMO_MODE } from '../config';
import useDemoLogin from '../hooks/useDemoLogin';
import { loadDashboard } from '../utils/dashboards';
import { demoSession } from '../utils/demoSession';
import DemoLoading from './DemoLoading';

const RoleSwitch = ({ role, onLogin }) => {
  const { busy, start } = useDemoLogin(onLogin);

  // Fetch the other dashboards' files now, so the first switch does not wait for them.
  useEffect(() => {
    DEMO_LOGINS.forEach((demo) => loadDashboard[demo.role]().catch(() => {}));
  }, []);

  return (
    <div className="flex flex-wrap md:shrink-0 items-center gap-1.5" role="group" aria-label="Switch demo role">
      {/* A quick switch keeps the page on screen; only a slow one shows the loading card. */}
      {busy && <DemoLoading role={busy} delay={1500} />}
      <span className="text-xs mr-1">{busy ? 'Switching…' : 'Switch role:'}</span>
      {DEMO_LOGINS.map((demo) => {
        const current = demo.role === role;
        return (
          <button
            key={demo.role}
            type="button"
            aria-pressed={current}
            disabled={!!busy}
            onClick={() => !current && start(demo)}
            className={`h-8 px-3 rounded-lg border text-xs font-medium transition-colors ${
              current ? 'bg-[#1e3a8a] border-[#1e3a8a] text-white' : 'bg-white border-amber-300 text-[#111827] hover:bg-amber-100'
            }`}
          >
            {demo.label}
          </button>
        );
      })}
    </div>
  );
};

// Shown to the public demo logins, which can look at everything but change nothing.
// "strip" spans the top of the admin pages; "card" sits inside the other dashboards.
const DemoBanner = ({ variant = 'card', onLogin }) => {
  const session = demoSession();
  if (!session) return null;
  const shape = variant === 'strip'
    ? 'border-b px-4 sm:px-8'
    : 'mb-6 rounded-lg border px-4';
  return (
    <div className={`flex flex-col md:flex-row md:items-center justify-between gap-2 bg-amber-50 border-amber-200 py-2.5 text-sm text-amber-900 ${shape}`}>
      <div className="flex items-start gap-2">
        <Eye className="h-4 w-4 mt-0.5 shrink-0" />
        <span>
          <strong>Demo, view only.</strong> {DEMO_LOGINS.find((demo) => demo.role === session.role)?.guide}{' '}
          Nothing you press can change the data.
        </span>
      </div>
      {DEMO_MODE && <RoleSwitch role={session.role} onLogin={onLogin} />}
    </div>
  );
};

export default DemoBanner;
