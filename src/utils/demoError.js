// The host sends these itself when the server behind it does not answer.
const NO_ANSWER = [502, 503, 504];

// The message for a demo login that failed: refused by the server, or no answer.
export function demoErrorMessage(error) {
  const status = error?.response?.status;
  return status && !NO_ANSWER.includes(status)
    ? 'This demo is not available right now. Please try another role.'
    : 'Could not start the demo. The server may be waking up: try again in a minute.';
}
