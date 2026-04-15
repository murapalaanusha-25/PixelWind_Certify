import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Notification from '../models/Notification';
import Student from '../models/Student';
import Admin from '../models/Admin';
import Attendance from '../models/Attendance';
import Certificate from '../models/Certificate';
import Enrollment from '../models/Enrollment';

const router = Router();
router.use(authenticate);

router.get('/', authorize('SUPER_ADMIN', 'ADMIN'), async (_req, res: Response): Promise<void> => {
  try {
    const notifications = await Notification.find()
      .populate('targetStudent', 'fullName studentId')
      .sort({ createdAt: -1 });
    res.json(notifications);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.post('/', authorize('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res: Response): Promise<void> => {
  const { title, message, targetType, targetStudentId, targetBatchId, targetCourseId } = req.body;
  if (!title || !message || !targetType) {
    res.status(400).json({ message: 'title, message, targetType required' });
    return;
  }
  try {
    let sentByName = req.user!.username;
    if (req.user!.role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: req.user!.id });
      sentByName = admin?.fullName || sentByName;
    }

    const prepareNote = (s: any) => ({
      title, 
      message, 
      targetType: 'INDIVIDUAL' as const,
      targetStudent: s._id,
      targetStudentId: s.studentId,
      sentBy: req.user!.id,
      sentByName,
    });

    if (targetType === 'INDIVIDUAL' && targetStudentId) {
      const student = await Student.findOne({ studentId: targetStudentId });
      if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
      await Notification.create(prepareNote(student));
    } else if (targetType === 'BATCH' && targetBatchId) {
      const enrollments = await Enrollment.find({ batchId: targetBatchId, status: 'ongoing' }).select('studentId');
      const studentIds = enrollments.map(e => e.studentId);
      const students = await Student.find({ studentId: { $in: studentIds } });
      if (students.length > 0) {
        await Notification.insertMany(students.map(s => prepareNote(s)));
      }
    } else if (targetType === 'COURSE' && targetCourseId) {
      const enrollments = await Enrollment.find({ courseId: targetCourseId, status: 'ongoing' }).select('studentId');
      const studentIds = enrollments.map(e => e.studentId);
      const students = await Student.find({ studentId: { $in: studentIds } });
      if (students.length > 0) {
        await Notification.insertMany(students.map(s => prepareNote(s)));
      }
    } else if (targetType === 'ALL') {
      await Notification.create({
        title, message, targetType: 'ALL',
        sentBy: req.user!.id,
        sentByName,
      });
    } else {
      res.status(400).json({ message: 'Invalid target configuration' });
      return;
    }

    res.status(201).json({ message: 'Notifications sent successfully' });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

// Send bulk reminders for pending fees or attendance shortage
router.post('/send-reminders', authorize('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res: Response): Promise<void> => {
  const { type } = req.body; // 'FEE_REMINDER' or 'ATTENDANCE_WARNING'
  try {
    let sentByName = req.user!.username;
    if (req.user!.role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: req.user!.id });
      sentByName = admin?.fullName || sentByName;
    }

    let notifications: any[] = [];

    if (type === 'FEE_REMINDER') {
      // Use aggregation to find students with unpaid balances in one go
      const debtors = await Enrollment.aggregate([
        { $match: { status: 'ongoing' } },
        {
          $lookup: {
            from: 'payments',
            localField: '_id',
            foreignField: 'enrollmentId',
            as: 'payments',
            pipeline: [{ $match: { status: 'paid' } }]
          }
        },
        { $addFields: { paid: { $sum: '$payments.amount' } } },
        { $project: { studentId: 1, due: { $subtract: ['$totalFees', '$paid'] } } },
        { $match: { due: { $gt: 0 } } },
        { $group: { _id: '$studentId', totalDue: { $sum: '$due' } } }
      ]);

      if (debtors.length > 0) {
        const profiles = await Student.find({ studentId: { $in: debtors.map(d => d._id) } });
        notifications = profiles.map(s => ({
          title: 'Fee Payment Pending',
          message: `Dear ${s.fullName}, you have an outstanding balance of INR ${debtors.find(d => d._id === s.studentId)?.totalDue} across your courses.`,
          targetType: 'INDIVIDUAL' as const,
          targetStudent: s._id,
          targetStudentId: s.studentId,
          sentBy: req.user!.id,
          sentByName,
        }));
      }
    } else if (type === 'ATTENDANCE_WARNING') {
      // Aggregation to find students with low attendance
      const warnings = await Attendance.aggregate([
        { $group: {
          _id: '$studentId',
          total: { $sum: 1 },
          present: { $sum: { $cond: [{ $in: ['$status', ['PRESENT', 'LATE']] }, 1, 0] } }
        }},
        { $addFields: { percentage: { $round: [{ $multiply: [{ $divide: ['$present', '$total'] }, 100] }, 0] } } },
        { $match: { percentage: { $lt: 75 } } }
      ]);

      if (warnings.length > 0) {
        const profiles = await Student.find({ studentId: { $in: warnings.map(w => w._id) } });
        notifications = profiles.map(s => ({
          title: 'Attendance Shortage Alert',
          message: `Your attendance is ${warnings.find(w => w._id === s.studentId)?.percentage}%. 75% is required for certificate eligibility.`,
          targetType: 'INDIVIDUAL' as const,
          targetStudent: s._id,
          targetStudentId: s.studentId,
          sentBy: req.user!.id,
          sentByName,
        }));
      }
    } else if (type === 'CERT_READY_REMINDER') {
      // Simply find certificates issued today and notify those specific students
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const certs = await Certificate.find({ issuedAt: { $gte: start } });
      
      notifications = certs.map(c => ({
        title: 'Certificate Ready',
        message: `Your certificate for ${c.courseName} has been issued today. Please visit your dashboard to view/download.`,
        targetType: 'INDIVIDUAL' as const,
        targetStudent: c.student,
        targetStudentId: c.studentId,
        sentBy: req.user!.id,
        sentByName,
      }));
    }

    if (notifications.length > 0) {
      await Notification.insertMany(notifications);
    }

    res.json({ message: `Successfully sent ${notifications.length} notifications.` });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

router.delete('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    await Notification.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
