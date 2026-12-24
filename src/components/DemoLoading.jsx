import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { DEMO_LOGINS } from '../config';

const SEATS = 18;

const waitMessage = (seconds) => {
  if (seconds < 5) return 'Signing you in. Nothing to type or select.';
  if (seconds < 20) return 'Waking up the free demo server. This happens after a quiet time.';
  return 'Almost there. The first start can take up to a minute, so please keep this page open.';
};

// Covers the page while a demo role opens: an exam hall whose seats fill up.
// "delay" (ms) keeps it hidden when the demo opens quickly.
const DemoLoading = ({ role, delay = 300 }) => {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - startedAt), 150);
    return () => clearInterval(id);
  }, []);

  const demo = DEMO_LOGINS.find((d) => d.role === role);
  if (!demo || elapsed < delay) return null;
  const filled = Math.floor(elapsed / 150) % (SEATS + 4);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0f172a]/90 p-4">
      <div role="status" className="w-full max-w-sm rounded-xl bg-white p-7 text-center">
        <div className="mx-auto mb-5 w-fit" aria-hidden="true">
          <div className="mx-auto mb-3 h-1.5 w-24 rounded bg-[#111827]" />
          <div className="grid grid-cols-6 gap-2">
            {Array.from({ length: SEATS }, (_, i) => (
              <span
                key={i}
                className={`h-5 w-5 rounded transition-colors duration-300 motion-reduce:transition-none ${i < filled ? 'bg-[#1e3a8a]' : 'bg-[#e2e6ee]'}`}
              />
            ))}
          </div>
        </div>
        <p className="text-lg font-semibold text-[#111827]">Opening the {demo.label} demo</p>
        <p className="mt-1 text-sm text-[#4b5565]">{demo.preview}</p>
        <p className="mt-4 text-xs text-[#5b6476]">{waitMessage(elapsed / 1000)}</p>
      </div>
    </div>,
    document.body,
  );
};

export default DemoLoading;
