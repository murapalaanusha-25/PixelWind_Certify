import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Student from '../models/Student';
import Attendance from '../models/Attendance';
import Certificate from '../models/Certificate';
import Notification from '../models/Notification';
import Module from '../models/Module';
import Enrollment from '../models/Enrollment';
import Payment from '../models/Payment';

const router = Router();
router.use(authenticate, authorize('STUDENT'));

// Get own profile
router.get('/profile', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const student = await Student.findOne({ userId: req.user!.id });
    if (!student) { res.status(404).json({ message: 'Student profile not found' }); return; }

    const enrollments = await Enrollment.find({ studentId: student.studentId })
      .populate('courseId', 'title description')
      .populate('batchId', 'title startDate endDate')
      .sort({ createdAt: -1 });
    
    if (enrollments.length === 0) { res.status(404).json({ message: 'No active enrollments found' }); return; }
    
    // Calculate academic and financial status per enrollment for the dashboard cards
    const dashboardData = await Promise.all(enrollments.map(async (e: any) => {
      const [attendanceRecords, payments] = await Promise.all([
        Attendance.find({ studentId: e.studentId, batch: e.batchId?._id }),
        Payment.find({ enrollmentId: e._id, status: 'paid' })
      ]);

      const totalAttendance = attendanceRecords.length;
      const presentAttendance = attendanceRecords.filter(r => r.status === 'PRESENT' || r.status === 'LATE').length;
      const attendancePercentage = totalAttendance > 0 ? Math.round((presentAttendance / totalAttendance) * 100) : 0;

      const paidAmount = payments.reduce((sum, p) => sum + p.amount, 0);
      const dueAmount = (e.totalFees || 0) - paidAmount;

      return {
        ...e.toObject(),
        course: e.courseId,
        batch: e.batchId,
        attendance: {
          percentage: attendancePercentage,
          total: totalAttendance,
          present: presentAttendance
        },
        fees: {
          totalFees: e.totalFees || 0,
          paidAmount,
          dueAmount,
          status: dueAmount <= 0 ? 'CLEARED' : 'PENDING'
        }
      };
    }));

    res.json({ 
      ...student.toObject(), 
      primaryEnrollment: dashboardData[0], 
      activeEnrollments: dashboardData 
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Get own attendance
router.get('/attendance', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { enrollmentId } = req.query;

    const studentProfile = await Student.findOne({ userId: req.user!.id });
    if (!studentProfile) { res.status(404).json({ message: 'Profile not found' }); return; }

    const enrollmentQuery: any = { studentId: studentProfile.studentId };
    if (enrollmentId) enrollmentQuery._id = enrollmentId;

    const enrollments = await Enrollment.find(enrollmentQuery)
      .populate('courseId', 'title')
      .populate('batchId', 'title startDate endDate')
      .sort({ createdAt: -1 });
    
    const attendanceData = await Promise.all(enrollments.map(async (e: any) => {
      const records = await Attendance.find({ studentId: e.studentId, batch: e.batchId }).sort({ attendanceDate: -1 });
      const total = records.length;
      const present = records.filter(r => r.status === 'PRESENT' || r.status === 'LATE').length;
      const percentage = total > 0 ? Math.round((present / total) * 100) : 0;
      return { 
        enrollmentId: e._id, 
        course: e.courseId, 
        batch: e.batchId,
        percentage, 
        total, 
        present, 
        records 
      };
    }));

    // If specific enrollment requested, return object, else return array
    res.json(enrollmentId ? attendanceData[0] : attendanceData);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Get own fees
router.get('/fees', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const studentProfile = await Student.findOne({ userId: req.user!.id });
    if (!studentProfile) { res.status(404).json({ message: 'Profile not found' }); return; }

    const enrollments = await Enrollment.find({ studentId: studentProfile.studentId })
      .populate('courseId', 'title')
      .populate('batchId', 'title');
    
    const feesData = await Promise.all(enrollments.map(async (e: any) => {
      const payments = await Payment.find({ enrollmentId: e._id, status: 'paid' }).sort({ paymentDate: -1 });
      const paid = payments.reduce((sum, p) => sum + p.amount, 0);
      return {
        enrollmentId: e._id,
        course: e.courseId,
        batch: e.batchId,
        totalFees: e.totalFees,
        paidAmount: paid,
        dueAmount: e.totalFees - paid,
        payments
      };
    }));

    res.json(feesData);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Get own certificates
router.get('/certificates', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const studentProfiles = await Student.find({ userId: req.user!.id }).select('_id');
    const profileIds = studentProfiles.map(p => p._id);
    
    const certs = await Certificate.find({ student: { $in: profileIds } }).sort({ issuedAt: -1 });
    res.json(certs);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Get own notifications
router.get('/notifications', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const studentProfiles = await Student.find({ userId: req.user!.id }).select('_id');
    const profileIds = studentProfiles.map(p => p._id);

    const notifications = await Notification.find({
      $or: [
        { targetType: 'ALL' }, 
        { targetStudent: { $in: profileIds } }
      ],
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
    const { courseId } = req.query;
    const studentProfile = await Student.findOne({ userId: req.user!.id });
    if (!studentProfile) { res.status(404).json({ message: 'Profile not found' }); return; }

    // Blind Spot Fix: Return a flat array of modules to prevent frontend .map() crashes.
    // If no courseId is provided, fetch modules for ALL active enrollments.
    const enrollmentQuery: any = { studentId: studentProfile.studentId, status: 'ongoing' };
    if (courseId) enrollmentQuery.courseId = courseId;

    const enrollments = await Enrollment.find(enrollmentQuery);
    const courseIds = enrollments.map(e => e.courseId);

    if (courseIds.length === 0) {
      res.json([]);
      return;
    }

    const modules = await Module.find({ course: { $in: courseIds }, isActive: true })
      .populate('course', 'title')
      .populate('batch', 'title')
      .populate('uploadedBy', 'username');

    res.json(modules);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Check eligibility
router.get('/eligibility', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const studentProfile = await Student.findOne({ userId: req.user!.id });
    if (!studentProfile) { res.status(404).json({ message: 'Profile not found' }); return; }

    const enrollments = await Enrollment.find({ studentId: studentProfile?.studentId })
      .sort({ createdAt: -1 })
      .populate('courseId', 'title')
      .populate<{ batchId: { _id: any; title: string; endDate: Date } }>('batchId', 'title endDate');

    const eligibilityResults = await Promise.all(enrollments.map(async (e: any) => {
      const batch = e.batchId as unknown as { title: string; endDate: Date };
      const today = new Date();
      const batchCompleted = today >= new Date(batch.endDate);

      const payments = await Payment.find({ enrollmentId: e._id, status: 'paid' });
      const paid = payments.reduce((sum, p) => sum + p.amount, 0);
      const dueAmount = e.totalFees - paid;
      const feesCleared = dueAmount <= 0;

      const attendanceRecords = await Attendance.find({ studentId: e.studentId, batch: e.batchId });
      const total = attendanceRecords.length;
      const present = attendanceRecords.filter(r => r.status === 'PRESENT' || r.status === 'LATE').length;
      const attendancePercentage = total > 0 ? Math.round((present / total) * 100) : 0;
      const attendanceOk = attendancePercentage >= 75;

      return {
        enrollmentId: e._id,
        course: e.courseId,
        batch: e.batchId,
        eligible: batchCompleted && feesCleared && attendanceOk,
        batchCompleted,
        feesCleared,
        attendanceOk,
        attendancePercentage,
        dueAmount,
      };
    }));

    res.json(eligibilityResults);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

export default router;
