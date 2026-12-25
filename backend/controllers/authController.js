import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { getModelByRole, Student, Invigilator, Admin } from '../models/index.js';
import { passwordProblem } from '../utils/passwordRules.js';

dotenv.config();

// role comes from the collection the user was found in, not from the request.
// 8h covers a full exam day (FN + AN sessions).
const generateToken = (user, role) => {
  return jwt.sign(
    {
      userId: user.userId,
      name: user.name,
      role,
      ...(user.readOnly ? { readOnly: true } : {}),
      ...(user.mustChangePassword ? { mustChangePassword: true } : {})
    },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
};

// Unknown IDs are checked against this, so they take as long as a wrong password.
const NO_USER_HASH = bcrypt.hashSync('no such user', 10);
const WRONG_LOGIN = 'Wrong user ID or password';
const isText = (value) => typeof value === 'string' && value !== '';

/** The user if the ID and password are right, otherwise null. */
async function findByPassword(Model, userId, password) {
  const user = await Model.findOne({ userId });
  const isMatch = await bcrypt.compare(password, user?.password ?? NO_USER_HASH);
  return user && isMatch ? user : null;
}

export const login = async (req, res) => {
  try {
    const { role, userId, password } = req.body;
    if (!isText(userId) || !isText(password)) {
      return res.status(400).json({ success: false, msg: 'User ID and password are required' });
    }

    const Model = getModelByRole(role);
    if (!Model) {
      return res.status(400).json({ success: false, msg: 'Invalid role' });
    }

    const user = await findByPassword(Model, userId, password);
    if (!user) return res.status(401).json({ success: false, msg: WRONG_LOGIN });
    await req.clearAttempts();

    const token = generateToken(user, role);

    // The frontend sends this back as "Authorization: Bearer <token>".
    res.json({
      success: true,
      token,
      user: {
        name: user.name,
        userId: user.userId,
        role,
        readOnly: !!user.readOnly,
        mustChangePassword: !!user.mustChangePassword
      }
    });

  } catch (err) {
    console.error("Login Error:", err);
    res.status(500).json({ success: false, msg: 'Server error' });
  }
};

export const addUser = async (req, res) => {
  try {
    const { role, userId, name, password } = req.body;

    const Model = getModelByRole(role);
    if (!Model) {
      return res.status(400).json({ success: false, msg: 'Invalid role' });
    }

    const problem = passwordProblem(password, userId);
    if (problem) return res.status(400).json({ success: false, msg: problem });

    const hashed = await bcrypt.hash(password, 10);
    const newUser = new Model({
      userId,
      name,
      password: hashed,
      role,
      mustChangePassword: true
    });

    await newUser.save();
    res.json({ success: true, msg: 'User added successfully' });
  } catch (err) {
    if (err.code === 11000) {
      
      if (err.keyValue && err.keyValue.userId) {
        return res.status(400).json({ success: false, msg: 'User ID already exists' });
      }
     
      return res.status(400).json({ success: false, msg: 'Duplicate value for a unique field' });
    }

    console.error('Add user error:', err);
    res.status(500).json({ success: false, msg: 'Server error' });
  }
};



export const changePassword = async (req, res) => {
  const { role, userId, currentPassword, newPassword } = req.body;

  if (![role, userId, currentPassword, newPassword].every(isText)) {
    return res.status(400).json({
      success: false,
      msg: 'All fields are required'
    });
  }

  const Model = getModelByRole(role);
  if (!Model) {
    return res.status(400).json({
      success: false,
      msg: 'Invalid role specified'
    });
  }

  try {
    const user = await findByPassword(Model, userId, currentPassword);
    if (!user) return res.status(401).json({ success: false, msg: WRONG_LOGIN });
    await req.clearAttempts();

    if (user.demo) {
      return res.status(403).json({
        success: false,
        msg: 'Demo account passwords cannot be changed'
      });
    }

    const problem = newPassword === currentPassword
      ? 'The new password must be different from the current one'
      : passwordProblem(newPassword, userId);
    if (problem) return res.status(400).json({ success: false, msg: problem });

    user.mustChangePassword = false;
    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    return res.json({
      success: true,
      msg: 'Password changed successfully'
    });

  } catch (error) {
    console.error('Password change error:', error);
    return res.status(500).json({
      success: false,
      msg: 'Server error during password change'
    });
  }
};

export const logout = (req, res) => {
  res.clearCookie('authToken');
  res.json({ success: true, msg: 'Logged out successfully' });
};

export const addMultipleUsers = async (req, res) => {
  try {
    const { users } = req.body;

    if (!Array.isArray(users)) return res.status(400).json({ msg: 'Invalid data' });

    const results = [];

    for (const user of users) {
      let { role, userId, name, password } = user;

      role = role?.toLowerCase(); 
      if (!role || !userId || !name || !password) {
        results.push({ userId: userId || 'N/A', status: 'Failed', msg: 'Missing required fields' });
        continue;
      }

      const Model = getModelByRole(role);
      if (!Model) {
        results.push({ userId, status: 'Failed', msg: 'Invalid role' });
        continue;
      }

      try {
        const existing = await Model.findOne({ userId });
        if (existing) {
          results.push({ userId, status: 'Skipped', msg: 'User already exists' });
          continue;
        }

        const problem = passwordProblem(password, userId);
        if (problem) {
          results.push({ userId, status: 'Failed', msg: problem });
          continue;
        }

        const hashed = await bcrypt.hash(password, 10);
        const newUser = new Model({ userId, name, password: hashed, role, mustChangePassword: true });
        await newUser.save();
        results.push({ userId, status: 'Success' });

      } catch {
        results.push({ userId, status: 'Failed', msg: 'Could not save this user' });
      }
    }

    res.json({ success: true, msg: 'Bulk insertion completed', results });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, msg: 'Server error' });
  }
};


export const exportUsers = async (req, res) => {
  const role = req.query.role;
  // Anyone can open the public demo, so it lists only the demo accounts.
  const visible = req.user.readOnly ? { demo: true } : {};

  try {
    let users = [];

    if (role && role !== 'all') {
      const Model = getModelByRole(role);
      if (!Model) {
        return res.status(400).json({ msg: 'Invalid role specified' });
      }
      users = await Model.find(visible, '-password').lean();
    } else {
      const [students, invigilators, admins] = await Promise.all([
        Student.find(visible, '-password').lean(),
        Invigilator.find(visible, '-password').lean(),
        Admin.find(visible, '-password').lean()
      ]);

      const withRole = (data, role) => data.map(user => ({ ...user, role }));

      users = [
        ...withRole(students, 'student'),
        ...withRole(invigilators, 'invigilator'),
        ...withRole(admins, 'admin'),
      ];
    }

    res.json({ users });
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ msg: 'Failed to fetch users' });
  }
};
