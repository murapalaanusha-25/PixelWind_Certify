import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import User from '../models/User';
import Admin from '../models/Admin';
import Student from '../models/Student';
import Enrollment from '../models/Enrollment';
import Payment from '../models/Payment';
import { authenticate, AuthRequest } from '../middleware/auth';
import { sendPasswordResetEmail, sendPasswordResetConfirmationEmail } from '../utils/emailService';

const router = Router();

interface ProfileData {
  employeeId?: string | null;
  studentId?: string | null;
  fullName?: string;
  phone?: string;
  course?: any;
  batch?: any;
  activeEnrollments?: any[];
  totalDueAmount?: number;
  primaryDueAmount?: number;
}

router.post('/login', async (req: Request, res: Response): Promise<void> => {
  const { email, password, role } = req.body;
  if (!email || !password || !role) {
    res.status(400).json({ message: 'Email, password and role are required' });
    return;
  }
  const normalizedEmail = email.toLowerCase().trim();
  try {
    const user = await User.findOne({ email: normalizedEmail, role });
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

    // Optimized: Use findByIdAndUpdate for metadata updates to avoid triggering 
    // full document validation or middleware unnecessarily.
    await User.findByIdAndUpdate(user._id, { $set: { lastLogin: new Date() } });

    let profileData: ProfileData = {};
    if (role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: user._id });
      profileData = { employeeId: admin?.employeeId, fullName: admin?.fullName };
    } else if (role === 'STUDENT') {
      const studentProfile = await Student.findOne({ userId: user._id });
      if (!studentProfile) {
        res.status(404).json({ message: 'Student profile not found' });
        return;
      }
      const enrollments = await Enrollment.find({ studentId: studentProfile.studentId })
        .sort({ createdAt: -1 })
        .populate('courseId', 'title')
        .populate('batchId', 'title startDate endDate');
      
      const transformedEnrollments = await Promise.all(enrollments.map(async (e) => {
        const payments = await Payment.find({ enrollmentId: e._id, status: 'paid' });
        const paid = payments.reduce((sum: number, p: any) => sum + p.amount, 0);
        const obj = e.toObject();
        return {
          ...obj,
          course: obj.courseId,
          batch: obj.batchId,
          paidAmount: paid,
          dueAmount: (e.totalFees || 0) - paid
        };
      }));

      const primary = transformedEnrollments[0];
      profileData = { 
        studentId: studentProfile.studentId, 
        fullName: studentProfile.fullName,
        course: primary?.course,
        batch: primary?.batch,
        totalDueAmount: transformedEnrollments.reduce((sum, e) => sum + (e.dueAmount || 0), 0),
        primaryDueAmount: primary?.dueAmount || 0,
        activeEnrollments: transformedEnrollments
      };
    } else if (role === 'SUPER_ADMIN') {
      profileData = { fullName: user.username, employeeId: 'SA-001' };
    }

    const token = jwt.sign(
      {
        id: user._id,
        role: user.role,
        username: user.username,
        employeeId: profileData.employeeId || null,
        studentId: profileData.studentId || null,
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
    let profileData: ProfileData = {};
    if (user.role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: user._id });
      profileData = { employeeId: admin?.employeeId, fullName: admin?.fullName, phone: admin?.phone };
    } else if (user.role === 'STUDENT') {
      const studentProfile = await Student.findOne({ userId: user._id });
      if (!studentProfile) {
        res.status(404).json({ message: 'Student profile not found' });
        return;
      }
      const enrollments = await Enrollment.find({ studentId: studentProfile.studentId })
        .sort({ createdAt: -1 })
        .populate('courseId', 'title')
        .populate('batchId', 'title startDate endDate');
      
      // Requirement: Calculate actual due amount by subtracting payments
      const transformedEnrollments = await Promise.all(enrollments.map(async (e) => {
        const payments = await Payment.find({ enrollmentId: e._id, status: 'paid' });
        const paid = payments.reduce((sum: number, p: any) => sum + p.amount, 0);
        const obj = e.toObject();
        return {
          ...obj,
          course: obj.courseId,
          batch: obj.batchId,
          paidAmount: paid,
          dueAmount: (e.totalFees || 0) - paid
        };
      }));

      const primary = transformedEnrollments[0];
      profileData = {
        studentId: studentProfile.studentId,
        fullName: studentProfile.fullName,
        phone: studentProfile.phone,
        course: primary?.course,
        batch: primary?.batch,
        // Fix: Sum actual due amounts
        totalDueAmount: transformedEnrollments.reduce((sum, e) => sum + (e.dueAmount || 0), 0),
        primaryDueAmount: primary?.dueAmount || 0,
        activeEnrollments: transformedEnrollments
      };
    } else {
      profileData = { fullName: user.username, employeeId: 'SA-001' };
    }
    res.json({ ...user.toObject(), ...profileData });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

router.get('/enrollments', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (req.user!.role !== 'STUDENT') {
      res.status(403).json({ message: 'Only students can access this' });
      return;
    }
    const student = await Student.findOne({ userId: req.user!.id });
    const enrollments = await Enrollment.find({ studentId: student?.studentId })
      .populate('courseId', 'title description duration')
      .populate('batchId', 'title startDate endDate')
      .sort({ createdAt: -1 });
    
    // Map internal courseId/batchId to course/batch objects for frontend compatibility
    const transformed = enrollments.map(e => {
      const obj = e.toObject();
      return {
        ...obj,
        course: obj.courseId,
        batch: obj.batchId
      };
    });
    
    res.json(transformed);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

router.post('/forgot-password', async (req: Request, res: Response): Promise<void> => {
  const { email, role } = req.body;
  if (!email || !role) {
    res.status(400).json({ message: 'Email and role are required' });
    return;
  }
  const normalizedEmail = email.toLowerCase().trim();
  try {
    const user = await User.findOne({ email: normalizedEmail, role });
    if (!user) {
      // Don't reveal if user exists or not for security
      res.json({ message: 'If email exists, password reset link has been sent' });
      return;
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now

    user.resetPasswordToken = resetTokenHash;
    user.resetPasswordExpires = resetExpires;
    await user.save();

    // Get user's full name
    let fullName = user.username;
    if (user.role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: user._id });
      fullName = admin?.fullName || user.username;
    } else if (user.role === 'STUDENT') {
      const student = await Student.findOne({ userId: user._id });
      fullName = student?.fullName || user.username;
    }

    // Send email
    await sendPasswordResetEmail(user.email, resetToken, fullName);

    res.json({ message: 'If email exists, password reset link has been sent' });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ message: 'Server error', error: err });
  }
});

router.post('/reset-password', async (req: Request, res: Response): Promise<void> => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) {
    res.status(400).json({ message: 'Token and new password are required' });
    return;
  }
  if (newPassword.length < 6) {
    res.status(400).json({ message: 'Password must be at least 6 characters' });
    return;
  }
  try {
    const resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      resetPasswordToken: resetTokenHash,
      resetPasswordExpires: { $gt: new Date() },
    });

    if (!user) {
      res.status(400).json({ message: 'Invalid or expired reset token' });
      return;
    }

    // Update password
    user.password = newPassword;
    user.isFirstLogin = false; // Clear first login flag after manual reset
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    // Get user's full name for confirmation email
    let fullName = user.username;
    if (user.role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: user._id });
      fullName = admin?.fullName || user.username;
    } else if (user.role === 'STUDENT') {
      const student = await Student.findOne({ userId: user._id });
      fullName = student?.fullName || user.username;
    }

    // Send confirmation email
    await sendPasswordResetConfirmationEmail(user.email, fullName);

    res.json({ message: 'Password has been reset successfully. Please login with your new password.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ message: 'Server error', error: err });
  }
});

export default router;
