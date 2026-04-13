import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Student from '../models/Student';
import Attendance from '../models/Attendance';
import Certificate from '../models/Certificate';
import Notification from '../models/Notification';
import Module from '../models/Module';

const router = Router();
router.use(authenticate, authorize('STUDENT'));

// Get own profile
router.get('/profile', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const student = await Student.findOne({ userId: req.user!.id })
      .populate('course', 'title description')
      .populate('batch', 'title startDate endDate');
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
    res.json(student);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Get own attendance
router.get('/attendance', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const student = await Student.findOne({ userId: req.user!.id });
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
    const records = await Attendance.find({ student: student._id }).sort({ attendanceDate: -1 });
    const total = records.length;
    const present = records.filter(r => r.status === 'PRESENT' || r.status === 'LATE').length;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;
    res.json({ records, total, present, percentage });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Get own fees
router.get('/fees', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const student = await Student.findOne({ userId: req.user!.id });
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
    res.json({
      totalFees: student.totalFees,
      paidAmount: student.paidAmount,
      dueAmount: student.totalFees - student.paidAmount,
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Get own certificates
router.get('/certificates', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const student = await Student.findOne({ userId: req.user!.id });
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
    const certs = await Certificate.find({ student: student._id }).sort({ issuedAt: -1 });
    res.json(certs);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Get own notifications
router.get('/notifications', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const student = await Student.findOne({ userId: req.user!.id });
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
    const notifications = await Notification.find({
      $or: [{ targetType: 'ALL' }, { targetStudent: student._id }],
    }).sort({ createdAt: -1 });
    res.json(notifications);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Mark notification as read
router.post('/notifications/:id/read', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await Notification.findByIdAndUpdate(req.params.id, {
      $addToSet: { readBy: req.user!.id },
    });
    res.json({ message: 'Marked as read' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Get modules for student's course
router.get('/modules', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const student = await Student.findOne({ userId: req.user!.id });
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
    const modules = await Module.find({ course: student.course, isActive: true })
      .populate('uploadedBy', 'username');
    res.json(modules);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Check eligibility
router.get('/eligibility', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const student = await Student.findOne({ userId: req.user!.id }).populate<{ batch: { endDate: Date } }>('batch', 'endDate');
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }

    const batch = student.batch as unknown as { endDate: Date };
    const today = new Date();
    const batchCompleted = today >= new Date(batch.endDate);

    const dueAmount = student.totalFees - student.paidAmount;
    const feesCleared = dueAmount === 0;

    const attendanceRecords = await Attendance.find({ student: student._id });
    const total = attendanceRecords.length;
    const present = attendanceRecords.filter(r => r.status === 'PRESENT' || r.status === 'LATE').length;
    const attendancePercentage = total > 0 ? Math.round((present / total) * 100) : 0;
    const attendanceOk = attendancePercentage >= 75;

    const eligible = batchCompleted && feesCleared && attendanceOk;

    res.json({
      eligible,
      batchCompleted,
      feesCleared,
      attendanceOk,
      attendancePercentage,
      dueAmount,
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

export default router;
