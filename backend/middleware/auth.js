import jwt from 'jsonwebtoken';

// Reads "Authorization: Bearer <token>" and puts { userId, name, role } on req.user.
export const authenticate = (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ success: false, msg: 'Please log in' });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ success: false, msg: 'Session expired, please log in again' });
  }

  // A first password must be replaced (POST /api/auth/change-password) before anything else.
  if (req.user.mustChangePassword) {
    const msg = 'Change your first password to continue';
    return res.status(403).json({ success: false, mustChangePassword: true, msg, message: msg });
  }

  if (req.user.readOnly &&!isReadRequest(req)) {
    const msg = 'This is a read-only demo. Changes are turned off.';
    return res.status(403).json({ success: false, readOnly: true, msg, message: msg });
  }
  next();
};

// What a read-only login may call: every GET, plus POSTs that only read.
const READ_ONLY_POSTS = new Set(['/api/send-mails/counts', '/api/attendance/scan']);
const isReadRequest = (req) =>
  ['GET', 'HEAD', 'OPTIONS'].includes(req.method) || READ_ONLY_POSTS.has(req.originalUrl.split('?')[0]);

// Allows only the given roles. Use after authenticate.
export const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, msg: 'You do not have access to this' });
  }
  next();
};

// Any logged-in user may read (GET); only admins may create, change or delete.
export const adminForWrites = (req, res, next) => {
  if (req.method === 'GET' || req.user?.role === 'admin') return next();
  return res.status(403).json({ success: false, msg: 'Only admins can change this' });
};

// An invigilator may only act as themselves; admins may act for anyone.
// Checks req.params.facultyId and req.body.facultyId when present.
export const selfOrAdmin = (req, res, next) => {
  if (req.user?.role === 'admin') return next();
  const claimed = req.params.facultyId ?? req.body?.facultyId;
  if (claimed !== undefined && String(claimed) !== String(req.user?.userId)) {
    return res.status(403).json({ success: false, msg: 'You can only access your own duties' });
  }
  next();
};

// Students may only read the list endpoint (GET /); the controller then
// returns only their own data. Other roles pass through.
export const studentListOnly = (req, res, next) => {
  if (req.user?.role !== 'student') return next();
  if (req.method === 'GET' && (req.path === '/' || req.path === '')) return next();
  return res.status(403).json({ success: false, msg: 'You do not have access to this' });
};
