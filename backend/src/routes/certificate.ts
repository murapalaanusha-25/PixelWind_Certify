import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Certificate from '../models/Certificate';
import Student from '../models/Student';
import Attendance from '../models/Attendance';
import { v4 as uuidv4 } from 'uuid';
import Notification from '../models/Notification';
import Admin from '../models/Admin';
import Enrollment from '../models/Enrollment';
import Payment from '../models/Payment';

const router = Router();
router.use(authenticate);

// Get all certificates (admin/superadmin)
router.get('/', authorize('SUPER_ADMIN', 'ADMIN'), async (_req, res: Response): Promise<void> => {
  try {
    const certs = await Certificate.find().sort({ issuedAt: -1 });
    res.json(certs);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

// Issue certificate for a specific enrollment
router.post('/issue/:enrollmentId', authorize('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const enrollment = await Enrollment.findById(req.params.enrollmentId)
      .populate<{ batchId: { _id: any; title: string; startDate: Date; endDate: Date } }>('batchId', 'title startDate endDate')
      .populate<{ courseId: { _id: any; title: string } }>('courseId', 'title');

    if (!enrollment) { res.status(404).json({ message: 'Enrollment not found' }); return; }
    const student = await Student.findOne({ studentId: enrollment.studentId });
    if (!student) { res.status(404).json({ message: 'Student profile not found' }); return; }

    const batch = enrollment.batchId;
    const course = enrollment.courseId;

    // Check eligibility
    const today = new Date();
    const batchCompleted = today >= new Date(batch.endDate);
    
    const payments = await Payment.find({ enrollmentId: enrollment._id, status: 'paid' });
    const paidAmount = payments.reduce((sum, p) => sum + p.amount, 0);
    const dueAmount = enrollment.totalFees - paidAmount;
    const feesCleared = dueAmount === 0;

    const attendanceRecords = await Attendance.find({ student: student._id, batch: batch._id });
    const total = attendanceRecords.length;
    const present = attendanceRecords.filter(r => r.status === 'PRESENT' || r.status === 'LATE').length;
    const attendancePercentage = total > 0 ? Math.round((present / total) * 100) : 0;
    const attendanceOk = attendancePercentage >= 75;

    if (!batchCompleted || !feesCleared || !attendanceOk) {
      res.status(400).json({
        message: 'Student is not eligible for certificate',
        reasons: {
          batchCompleted,
          feesCleared,
          attendanceOk,
          attendancePercentage,
          dueAmount,
        },
      });
      return;
    }

    // Check if already issued for this batch
    const existing = await Certificate.findOne({ student: student._id, batch: batch._id });
    if (existing) {
      res.status(409).json({ message: 'Certificate already issued for this batch', certificate: existing });
      return;
    }

    const certId = `CERT-PW-${Date.now()}-${uuidv4().slice(0, 6).toUpperCase()}`;

    const certificate = await Certificate.create({
      certificateId: certId,
      student: student._id,
      studentId: student.studentId,
      studentName: student.fullName,
      course: course._id as string,
      courseName: course.title,
      batch: batch._id,
      batchTitle: batch.title,
      startDate: batch.startDate,
      completionDate: batch.endDate,
      attendancePercentage,
      issuedBy: req.user!.id,
    });

    // Notify student about the new certificate
    let sentByName = req.user!.username;
    if (req.user!.role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: req.user!.id });
      sentByName = admin?.fullName || sentByName;
    }

    await Notification.create({
      title: 'New Certificate Available',
      message: `Congratulations! Your certificate for ${course.title} has been issued. ID: ${certId}`,
      targetType: 'INDIVIDUAL',
      targetStudent: student._id,
      targetStudentId: student.studentId,
      sentBy: req.user!.id,
      sentByName,
    });

    res.status(201).json(certificate);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

// Get certificates for a specific student (admin use)
router.get('/student/:studentId', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    const student = await Student.findOne({ studentId: req.params.studentId });
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
    const certs = await Certificate.find({ student: student._id }).sort({ issuedAt: -1 });
    res.json(certs);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

// Check student eligibility (admin) - Use Enrollment ID
// Check student eligibility (admin) - ID passed is Enrollment ID
router.get('/eligibility/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    const enrollment = await Enrollment.findById(req.params.id)
      .populate<{ batchId: { _id: any; endDate: Date } }>('batchId', 'endDate');
    if (!enrollment) { res.status(404).json({ message: 'Enrollment not found' }); return; }

    const student = await Student.findOne({ studentId: enrollment.studentId });
    if (!student) { res.status(404).json({ message: 'Student profile not found' }); return; }

    const batch = enrollment.batchId;
    const today = new Date();
    const batchCompleted = today >= new Date(batch.endDate);
    
    const payments = await Payment.find({ enrollmentId: enrollment._id, status: 'paid' });
    const paidAmount = payments.reduce((sum, p) => sum + p.amount, 0);
    const dueAmount = enrollment.totalFees - paidAmount;
    const feesCleared = dueAmount <= 0;

    const attendanceRecords = await Attendance.find({ student: student._id, batch: batch._id });
    const total = attendanceRecords.length;
    const present = attendanceRecords.filter(r => r.status === 'PRESENT' || r.status === 'LATE').length;
    const attendancePercentage = total > 0 ? Math.round((present / total) * 100) : 0;
    const attendanceOk = attendancePercentage >= 75;

    res.json({
      eligible: batchCompleted && feesCleared && attendanceOk,
      batchCompleted, feesCleared, attendanceOk, attendancePercentage, dueAmount,
    });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
