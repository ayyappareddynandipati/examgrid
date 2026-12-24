import { ShieldCheck, ClipboardCheck, GraduationCap, Loader2 } from 'lucide-react';
import { DEMO_LOGINS } from '../config';
import useDemoLogin from '../hooks/useDemoLogin';
import DemoLoading from './DemoLoading';

const ICONS = { admin: ShieldCheck, invigilator: ClipboardCheck, student: GraduationCap };

// One-click sign-in with the public demo accounts. "dark" is for the landing
// page hero, "light" for the login card.
const DemoLogin = ({ onLogin, variant = 'light' }) => {
  const { busy, start } = useDemoLogin(onLogin);
  const dark = variant === 'dark';

  return (
    <div>
      {busy && <DemoLoading role={busy} />}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {DEMO_LOGINS.map((d) => {
          const Icon = ICONS[d.role];
          return (
            <button
              key={d.role}
              type="button"
              onClick={() => start(d)}
              disabled={!!busy}
              className={`flex items-center gap-3 rounded-lg px-4 py-3 text-left transition-colors disabled:opacity-60 ${
                dark
                  ? 'bg-white/5 border border-white/15 hover:bg-white/10 text-[#eef0f5]'
                  : 'bg-[#f5f7fa] border border-gray-900/8 hover:bg-[#eef1f6] text-[#111827]'
              }`}
            >
              {busy === d.role
                ? <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
                : <Icon className={`h-5 w-5 shrink-0 ${dark ? 'text-blue-300' : 'text-[#1e3a8a]'}`} strokeWidth={1.75} />}
              <span className="leading-tight">
                <span className="block text-sm font-semibold">{d.label}</span>
                <span className={`block text-xs ${dark ? 'text-[#a3a9b8]' : 'text-gray-600'}`}>{d.note}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className={`mt-3 text-xs ${dark ? 'text-[#a3a9b8]' : 'text-gray-600'}`}>
        Read-only preview with sample data — explore every dashboard without creating an account.
      </p>
      <p className={`mt-1.5 text-xs ${dark ? 'text-[#a3a9b8]' : 'text-gray-600'}`}>
        Demo data refreshes daily, so there is always an exam today.
      </p>
    </div>
  );
};

export default DemoLogin;
