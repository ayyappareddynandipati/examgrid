import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Home } from 'lucide-react';
import AppLogo from '../components/AppLogo';
import { APP_NAME, ORG_SUBTITLE } from '../config';
import usePageTitle from '../hooks/usePageTitle';

const getSavedRole = () => {
  try {
    const saved = sessionStorage.getItem('authSession');
    return saved ? JSON.parse(saved)?.role || null : null;
  } catch {
    return null;
  }
};

const NotFound = () => {
  usePageTitle('Page not found');
  const navigate = useNavigate();
  const savedRole = getSavedRole();
  const homePath = savedRole ? `/dashboard/${savedRole}` : '/';
  const homeLabel = savedRole ? 'Back to Dashboard' : 'Back to Home';

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#111827] flex flex-col">
      <header className="bg-white border-b border-gray-900/8">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 flex items-center">
          <Link to="/" className="flex items-center gap-3 text-inherit no-underline">
            <AppLogo size={36} />
            <div className="leading-tight">
              <div className="font-bold text-lg">{APP_NAME}</div>
              <div className="hidden sm:block text-xs text-gray-600">{ORG_SUBTITLE}</div>
            </div>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-16">
        <div className="max-w-md w-full rounded-2xl border border-gray-900/8 bg-white p-8 text-center shadow-sm">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#1e3a8a]">404 Error</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Page not found</h1>
          <p className="mt-3 text-sm leading-relaxed text-[#4b5565]">
            The page you are looking for doesn&apos;t exist or the URL may have been mistyped.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-900/15 px-4 py-2.5 text-sm font-semibold text-[#111827] hover:bg-gray-50 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" /> Go back
            </button>
            <Link
              to={homePath}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1e3a8a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1e40af] transition-colors"
            >
              <Home className="h-4 w-4" /> {homeLabel}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};

export default NotFound;
