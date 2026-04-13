import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import Admin from '../models/Admin';
import Student from '../models/Student';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

router.post('/login', async (req: Request, res: Response): Promise<void> => {
  const { email, password, role } = req.body;
  if (!email || !password || !role) {
    res.status(400).json({ message: 'Email, password and role are required' });
    return;
  }
  try {
    const user = await User.findOne({ email: email.toLowerCase(), role });
    if (!user) {
      res.status(401).json({ message: 'Invalid credentials' });
      return;
    }
    if (!user.isActive) {
      res.status(401).json({ message: 'Account is deactivated' });
      return;
    }
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      res.status(401).json({ message: 'Invalid credentials' });
      return;
    }

    let profileData: Record<string, unknown> = {};
    if (role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: user._id });
      profileData = { employeeId: admin?.employeeId, fullName: admin?.fullName };
    } else if (role === 'STUDENT') {
      const student = await Student.findOne({ userId: user._id });
      profileData = { studentId: student?.studentId, fullName: student?.fullName };
    } else if (role === 'SUPER_ADMIN') {
      profileData = { fullName: user.username, employeeId: 'SA-001' };
    }

    const token = jwt.sign(
      {
        id: user._id,
        role: user.role,
        username: user.username,
        employeeId: profileData.employeeId,
        studentId: profileData.studentId,
        isFirstLogin: user.isFirstLogin,
      },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        isFirstLogin: user.isFirstLogin,
        ...profileData,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

router.post('/change-password', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) {
    res.status(400).json({ message: 'Password must be at least 6 characters' });
    return;
  }
  try {
    const user = await User.findById(req.user!.id);
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    user.password = newPassword;
    user.isFirstLogin = false;
    await user.save();
    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

router.get('/me', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.user!.id).select('-password');
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    let profileData: Record<string, unknown> = {};
    if (user.role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: user._id });
      profileData = { employeeId: admin?.employeeId, fullName: admin?.fullName, phone: admin?.phone };
    } else if (user.role === 'STUDENT') {
      const student = await Student.findOne({ userId: user._id })
        .populate('course', 'title')
        .populate('batch', 'title startDate endDate');
      profileData = {
        studentId: student?.studentId,
        fullName: student?.fullName,
        phone: student?.phone,
        course: student?.course,
        batch: student?.batch,
        totalFees: student?.totalFees,
        paidAmount: student?.paidAmount,
        dueAmount: (student?.totalFees || 0) - (student?.paidAmount || 0),
      };
    } else {
      profileData = { fullName: user.username, employeeId: 'SA-001' };
    }
    res.json({ ...user.toObject(), ...profileData });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

export default router;
