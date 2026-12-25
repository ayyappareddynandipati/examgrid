import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
  ArrowRight, ChevronDown, FileSpreadsheet, LayoutGrid, UserCheck, Radio,
  ShieldCheck, ClipboardCheck, GraduationCap, Shuffle, RefreshCw, Lock, QrCode, AlertTriangle,
  Menu, X, Github,
} from 'lucide-react';
import AppLogo from '../components/AppLogo';
import DemoLogin from '../components/DemoLogin';
import usePageTitle from '../hooks/usePageTitle';
import { APP_NAME, ORG_NAME, ORG_SUBTITLE, DEMO_MODE } from '../config';

const REPO_URL = 'https://github.com/ayyappareddynandipati/examgrid';
const API_DOCS_URL = `${REPO_URL}/blob/main/docs/API.md`;
const AUTHOR = {
  name: 'Ayyappa Reddy Nandipati',
  linkedin: 'https://www.linkedin.com/in/ayyappareddynandipati/',
  portfolio: 'https://ayyappareddy.vercel.app',
};

const SECTION_LINKS = [
  { href: '#how', label: 'How it works' },
  { href: '#roles', label: 'Roles' },
  { href: '#features', label: 'Features' },
];

const steps = [
  { icon: FileSpreadsheet, title: 'Upload Excel', text: 'Rooms, exam schedules, students and faculty in bulk, with templates included.' },
  { icon: LayoutGrid, title: 'Auto-seat students', text: 'Fills rooms by capacity, with mixed seating so neighbours write different papers.' },
  { icon: UserCheck, title: 'Assign invigilators', text: 'Smart Allocate picks faculty and lab staff for each room by its size.' },
  { icon: Radio, title: 'Go live', text: 'Attendance, malpractice and help requests reach the live board in seconds.' },
];

const roles = [
  { icon: ShieldCheck, title: 'Admin', items: ['Schedules, rooms and users', 'Seat and duty allocation', 'Live exam-day board', 'Emergency room swaps'] },
  { icon: ClipboardCheck, title: 'Invigilator', items: ['Assigned room and seat chart', 'Scan tickets, one-tap attendance', 'Report malpractice', 'Help button to the exam cell'] },
  { icon: GraduationCap, title: 'Student', items: ['Hall ticket with a QR code', 'Room, block and seat number', 'Invigilator name', 'Countdown to the exam'] },
];

const features = [
  { icon: QrCode, title: 'Hall ticket with a QR code', text: 'Students download it, and invigilators scan it at the exam hall.' },
  { icon: Shuffle, title: 'Mixed seating', text: 'Several exams share a room without same-paper neighbours.' },
  { icon: Radio, title: 'Live exam-day board', text: 'Every room, every alert, updated in seconds.' },
  { icon: RefreshCw, title: 'Emergency room swap', text: 'Move a whole room to a spare hall in one step.' },
  { icon: FileSpreadsheet, title: 'Excel import & export', text: 'Bulk uploads, seating sheets and duty reports.' },
  { icon: Lock, title: 'Role-based login', text: 'JWT sessions with per-role access rules.' },
];

// Example data for the hero preview only.
const demoRooms = [
  { no: 'G001', exam: 'CS301 · 30 students', staff: 'Invigilator A', help: true },
  { no: 'A101', exam: 'CS301 + CS302 · 30', staff: 'Invigilator B' },
  { no: 'A102', exam: 'CS302 · 28 students', staff: 'Invigilator C' },
  { no: 'B201', exam: 'EC301 · 36 students', staff: 'Invigilator D' },
  { no: 'B202', exam: 'EC302 · 30 students', staff: 'Invigilator E' },
  { no: 'L301', exam: 'ME301 · 30 students', staff: 'Invigilator F' },
];

const getSavedRole = () => {
  try {
    const saved = sessionStorage.getItem('authSession');
    return saved ? JSON.parse(saved)?.role || null : null;
  } catch {
    return null;
  }
};

const SignIn = ({ className = '', to = '/login', label = 'Sign in' }) => (
  <Link
    to={to}
    className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#1e3a8a] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1e40af] transition-colors ${className}`}
  >
    {label} <ArrowRight className="h-4 w-4" />
  </Link>
);

const SectionTitle = ({ eyebrow, title }) => (
  <>
    <p className="text-xs font-medium text-[#1d4ed8]">{eyebrow}</p>
    <h2 className="mt-2 mb-10 text-2xl sm:text-3xl font-medium tracking-tight text-[#111827]">{title}</h2>
  </>
);

const Landing = ({ onLogin }) => {
  usePageTitle();
  const [menuOpen, setMenuOpen] = useState(false);
  const savedRole = getSavedRole();
  const dashboardPath = savedRole ? `/dashboard/${savedRole}` : '/login';
  const ctaLabel = savedRole ? 'Open Dashboard' : 'Sign in';

  // Wakes the server and its database while the visitor reads, so signing in is quick.
  useEffect(() => {
    axios.get(`${import.meta.env.VITE_API_URL}/api/warm`).catch(() => {}); // only a head start
  }, []);

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#111827]">
      {/* Top bar */}
      <header className="sticky top-0 z-20 bg-white border-b border-gray-900/8">
        <div className="mx-auto max-w-6xl px-5 max-[359px]:px-3 sm:px-8 h-16 flex items-center justify-between gap-4 max-[359px]:gap-2">
          <Link
            to="/"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-3 text-inherit no-underline"
            aria-label={`${APP_NAME} home`}
          >
            <AppLogo size={36} />
            <div className="leading-tight">
              <div className="font-bold text-lg">{APP_NAME}</div>
              <div className="hidden sm:block text-xs text-gray-600">{ORG_SUBTITLE}</div>
            </div>
          </Link>

          <div className="flex items-center gap-3 max-[359px]:gap-1 sm:gap-6">
            <nav aria-label="Page sections" className="hidden md:flex items-center gap-6 text-sm text-gray-600">
              {SECTION_LINKS.map((link) => (
                <a key={link.href} href={link.href} className="hover:text-[#111827] transition-colors">
                  {link.label}
                </a>
              ))}
            </nav>

            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Source code on GitHub"
              title="Source code on GitHub"
              className="hidden sm:inline-flex items-center justify-center rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-[#111827] transition-colors"
            >
              <Github className="h-5 w-5" />
            </a>

            <button
              type="button"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={menuOpen}
              aria-controls="landing-mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
              className="inline-flex md:hidden items-center justify-center rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-[#111827] transition-colors"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <SignIn className="px-4 py-2 !bg-[#111827] hover:!bg-[#1f2937]" to={dashboardPath} label={ctaLabel} />
          </div>
        </div>

        {menuOpen && (
          <nav
            id="landing-mobile-nav"
            aria-label="Page sections"
            className="md:hidden border-t border-gray-900/8 bg-white px-5 pb-3 pt-1 flex flex-col"
          >
            {SECTION_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="py-2.5 text-sm font-medium text-gray-700 hover:text-[#111827]"
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}
      </header>

      {/* Hero */}
      <section className="bg-[#0b0d14] text-[#eef0f5]">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-16 lg:py-24 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <span className="inline-block rounded-full border border-blue-300/35 px-3 py-1 text-xs text-blue-300 mb-6">
              {ORG_NAME ? `For the ${ORG_NAME} Examination Cell` : 'For university examination cells'}
            </span>
            <h1 className="text-4xl sm:text-5xl font-semibold leading-[1.08] tracking-tight">
              Smart seat allocation<br />& <span className="text-blue-400">live exam-day control</span>
            </h1>
            <p className="mt-6 mb-8 max-w-lg text-lg leading-relaxed text-[#a3a9b8]">
              Plan seating, assign invigilators and run every exam session from one dashboard, from the
              Excel upload to the last attendance mark.
            </p>
            <div className="flex flex-wrap gap-3">
              <SignIn to={dashboardPath} label={ctaLabel} />
              <a
                href="#how"
                className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-3 text-sm font-semibold hover:bg-white/5 transition-colors"
              >
                How it works <ChevronDown className="h-4 w-4" />
              </a>
            </div>
            {DEMO_MODE && (
              <div id="try-demo" className="mt-8 max-w-lg rounded-xl border border-white/10 bg-white/[0.03] p-4 scroll-mt-20">
                <p className="text-sm font-semibold mb-3">Try the live demo · no sign-up</p>
                <DemoLogin variant="dark" onLogin={onLogin} />
              </div>
            )}
          </div>

          {/* Example live board */}
          <div className="rounded-2xl bg-white p-5 text-[#111827] shadow-[0_30px_80px_rgba(0,0,0,0.45)]" aria-label="Example of the live exam-day board">
            <div className="flex items-center justify-between mb-4">
              <span className="font-semibold text-sm">Exam day · FN session</span>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Example</span>
            </div>
            <div className="grid grid-cols-4 gap-2 mb-4">
              {[['6', 'Rooms in use'], ['184', 'Students'], ['7', 'Absent'], ['1', 'Help request']].map(([n, l]) => (
                <div key={l} className="rounded-lg border border-gray-900/8 p-2.5">
                  <div className="text-xl font-bold">{n}</div>
                  <div className="text-[11px] text-gray-600">{l}</div>
                </div>
              ))}
            </div>
            <div className="mb-4 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <span className="flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" /> G001 · Need answer sheets</span>
              <span>just now</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {demoRooms.map((r) => (
                <div key={r.no} className="rounded-lg border border-gray-900/8 p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold">{r.no}</span>
                    <span className={r.help ? 'text-amber-700' : 'text-emerald-700'}>{r.help ? 'Help' : 'Running'}</span>
                  </div>
                  <p className="mt-1 text-gray-600">{r.exam}<br />{r.staff}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="py-20 scroll-mt-16">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <SectionTitle eyebrow="How it works" title="From spreadsheet to exam hall in four steps" />
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {steps.map((s, i) => (
              <div key={s.title} className="rounded-xl border border-gray-900/8 bg-white p-6">
                <div className="mb-4 flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-[#1e3a8a] text-sm font-bold text-white">{i + 1}</span>
                  <s.icon className="h-5 w-5 text-[#1e3a8a]" strokeWidth={1.75} />
                </div>
                <h3 className="mb-2 font-semibold">{s.title}</h3>
                <p className="text-sm leading-relaxed text-[#4b5565]">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Roles */}
      <section id="roles" className="bg-white py-20 scroll-mt-16">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <SectionTitle eyebrow="Built for every role" title="One system, three views" />
          <div className="grid md:grid-cols-3 gap-5">
            {roles.map((r) => (
              <div key={r.title} className="rounded-xl border border-gray-900/8 p-7">
                <div className="mb-4 grid h-11 w-11 place-items-center rounded-lg bg-blue-50 text-[#1e3a8a]">
                  <r.icon className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <h3 className="mb-3 text-lg font-semibold">{r.title}</h3>
                <ul className="space-y-1.5 text-sm text-[#4b5565]">
                  {r.items.map((it) => (
                    <li key={it}><span className="mr-1.5 text-gray-500">·</span>{it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features + CTA */}
      <section id="features" className="py-20 scroll-mt-16">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <SectionTitle eyebrow="Features" title="Everything the exam cell needs" />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((f) => (
              <div key={f.title} className="flex gap-4 rounded-xl border border-gray-900/8 bg-white p-5">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-blue-50 text-[#1e3a8a]">
                  <f.icon className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <div>
                  <h3 className="mb-1 font-semibold">{f.title}</h3>
                  <p className="text-sm text-[#4b5565]">{f.text}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-14 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 rounded-2xl bg-[#1d4ed8] p-8 sm:p-12 text-white">
            <div>
              <h2 className="text-2xl sm:text-3xl font-medium">Ready for exam day?</h2>
              <p className="mt-2 text-blue-100">Sign in as admin, invigilator or student.</p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              {DEMO_MODE && !savedRole && (
                <a
                  href="#try-demo"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/60 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
                >
                  Try the live demo
                </a>
              )}
              <Link
                to={dashboardPath}
                className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#1e3a8a] hover:bg-blue-50 transition-colors"
              >
                {ctaLabel} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-gray-900/8 bg-white py-8 text-sm text-gray-600">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 flex flex-col sm:flex-row justify-between gap-4">
          <div>
            <div>{APP_NAME} · {ORG_SUBTITLE}</div>
            <div className="mt-1">Built by {AUTHOR.name} · © {new Date().getFullYear()} · MIT License</div>
          </div>
          <nav aria-label="Project links" className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {[
              { label: 'GitHub', aria: 'Source code on GitHub', href: REPO_URL },
              { label: 'API docs', aria: 'API docs on GitHub', href: API_DOCS_URL },
              { label: 'LinkedIn', href: AUTHOR.linkedin },
              { label: 'Portfolio', href: AUTHOR.portfolio },
            ].map((link) => (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={link.aria}
                className="underline underline-offset-4 hover:text-[#111827] transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
