export const MIN_PASSWORD_LENGTH = 8;
const COMMON = new Set(['pass123', 'admin']);

/** The reason this password can't be used, or null when it is fine. */
export function passwordProblem(password, userId) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return `The password must have at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  const plain = password.trim().toLowerCase();
  if (COMMON.has(plain) || plain === String(userId).trim().toLowerCase()) {
    return 'Choose a password that is not the user ID or a common password';
  }
  return null;
}
