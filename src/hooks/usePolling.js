import { useEffect } from 'react';

/**
 * Runs `refresh` every `ms`. While the tab is in the background it pauses, and
 * refreshes once when the visitor comes back. Pass { pause: false } for a page
 * that must keep watching, such as one that sounds an alarm.
 */
export default function usePolling(refresh, ms, { pause = true } = {}) {
  useEffect(() => {
    const id = setInterval(() => {
      if (!pause || !document.hidden) refresh();
    }, ms);
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh, ms, pause]);
}
