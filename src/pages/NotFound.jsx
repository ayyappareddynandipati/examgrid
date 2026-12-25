import { Link } from 'react-router-dom';
import AppLogo from '../components/AppLogo';
import NotFoundCard from '../components/NotFoundCard';
import { APP_NAME, ORG_SUBTITLE } from '../config';
import usePageTitle from '../hooks/usePageTitle';

const NotFound = () => {
  usePageTitle('Page not found');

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
        <NotFoundCard />
      </main>
    </div>
  );
};

export default NotFound;
