import { useEffect } from 'react';
import { APP_NAME } from '../config';

/** Sets the browser tab title for the current page, e.g. "Sign in · ExamGrid". */
export default function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : `${APP_NAME} — Smart seat allocation & live exam-day control`;
  }, [title]);
}
