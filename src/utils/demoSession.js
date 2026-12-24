// The signed-in demo session, or null for a normal login. Demo pages open with
// an exam already chosen, because visitors do not know what to select.
export const demoSession = () => {
  try {
    const session = JSON.parse(sessionStorage.getItem('authSession') || 'null');
    return session?.readOnly ? session : null;
  } catch {
    return null;
  }
};
