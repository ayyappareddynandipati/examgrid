/** A mistake in the data the user sent. Its message is safe to show. */
export class InputError extends Error {
  name = 'InputError';
}

/**
 * Answers a failed request. Mistakes in the sent data are explained (400).
 * Anything else gets a plain message (500), so database details stay in the
 * server log: log the error before calling this.
 */
export function sendError(res, error, message = 'Something went wrong. Please try again.') {
  if (error.name === 'InputError') return res.status(400).json({ message: error.message });
  if (error.name === 'CastError') return res.status(400).json({ message: `Invalid ${error.path}` });
  if (error.name === 'ValidationError') {
    const problems = Object.values(error.errors).map((e) => (e.name === 'CastError' ? `Invalid ${e.path}` : e.message));
    return res.status(400).json({ message: problems.join(', ') });
  }
  return res.status(500).json({ message });
}
