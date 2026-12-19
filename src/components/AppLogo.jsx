import { LayoutGrid } from 'lucide-react';

// ExamGrid mark: a grid icon in a rounded square. No university logo.
const AppLogo = ({ size = 56, className = '' }) => (
  <div
    className={`inline-flex items-center justify-center rounded-xl bg-[#1e3a8a] text-white ${className}`}
    style={{ width: size, height: size }}
    aria-hidden="true"
  >
    <LayoutGrid style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={1.75} />
  </div>
);

export default AppLogo;
