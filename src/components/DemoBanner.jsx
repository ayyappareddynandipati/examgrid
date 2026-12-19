import { Eye } from 'lucide-react';

const readOnlySession = () => {
  try {
    return !!JSON.parse(sessionStorage.getItem('authSession') || 'null')?.readOnly;
  } catch {
    return false;
  }
};

// Shown to the public demo logins, which can look at everything but change nothing.
// "strip" spans the top of the admin pages; "card" sits inside the other dashboards.
const DemoBanner = ({ variant = 'card' }) => {
  if (!readOnlySession()) return null;
  const shape = variant === 'strip'
    ? 'border-b px-4 sm:px-8'
    : 'mb-6 rounded-lg border px-4';
  return (
    <div className={`flex items-start gap-2 bg-amber-50 border-amber-200 py-2.5 text-sm text-amber-900 ${shape}`}>
      <Eye className="h-4 w-4 mt-0.5 shrink-0" />
      <span><strong>Demo mode, view only.</strong> Look around freely: buttons that would change data are turned off.</span>
    </div>
  );
};

export default DemoBanner;
