import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Student from '../models/Student';
import Notification from '../models/Notification';
import Admin from '../models/Admin';
import Enrollment from '../models/Enrollment';
import Payment from '../models/Payment';

const router = Router();
router.use(authenticate, authorize('SUPER_ADMIN', 'ADMIN'));

router.get('/', async (req, res: Response): Promise<void> => {
  try {
    const { course, batch, feeStatus, date } = req.query;
    const enrollmentQuery: any = {};
    if (course) enrollmentQuery.courseId = course;
    if (batch) enrollmentQuery.batchId = batch;

    if (date) {
      const dateStr = date as string;
      let start: Date;
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        const [y, m, d] = dateStr.split('-').map(Number);
        start = new Date(y, m - 1, d);
      } else {
        start = new Date(dateStr);
      }
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);

      const dailyPayments = await Payment.find({
        status: 'paid',
        paymentDate: { $gte: start, $lt: end }
      }).populate('enrollmentId');
      enrollmentQuery._id = { $in: dailyPayments.map((p: any) => p.enrollmentId?._id) };
    }

    const enrollments = await Enrollment.find(enrollmentQuery)
      .populate('courseId', 'title fees')
      .populate('batchId', 'title startDate endDate');

    // Optimized bulk lookup to avoid N+1 performance issues
    const enrollmentIds = enrollments.map(e => e._id);
    const studentIds = enrollments.map(e => e.studentId);

    const [allPayments, allStudents] = await Promise.all([
      Payment.find({ enrollmentId: { $in: enrollmentIds }, status: 'paid' }),
      Student.find({ studentId: { $in: studentIds } }).select('fullName email studentId')
    ]);

    const paymentTotals = allPayments.reduce((acc, p) => {
      const eid = p.enrollmentId.toString();
      acc[eid] = (acc[eid] || 0) + p.amount;
      return acc;
    }, {} as Record<string, number>);

    const studentMap = new Map(allStudents.map(s => [s.studentId, s]));

    const enrollmentData = enrollments.map((e: any) => {
      const paidAmount = paymentTotals[e._id.toString()] || 0;
      const dueAmount = e.totalFees - paidAmount;
      const status = dueAmount <= 0 ? 'CLEARED' : 'DUE';
      const student = studentMap.get(e.studentId);

      return {
        ...e.toObject(),
        student,
        fullName: student?.fullName || 'Unknown',
        course: e.courseId,
        batch: e.batchId,
        paidAmount,
        dueAmount,
        feeStatus: status,
      };
    });

    // Filter by feeStatus if requested
    const filtered = feeStatus
      ? enrollmentData.filter((d: any) => d.feeStatus === feeStatus)
      : enrollmentData;

    res.json(filtered);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.post('/payment', async (req: AuthRequest, res: Response): Promise<void> => {
  const { enrollmentId, amount } = req.body;
  if (!enrollmentId) {
    res.status(400).json({ message: 'enrollmentId is required' });
    return;
  }
  try {
    if (!mongoose.Types.ObjectId.isValid(enrollmentId)) {
      res.status(400).json({ message: 'Invalid enrollment ID format' });
      return;
    }

    const enrollment = await Enrollment.findById(enrollmentId).populate('courseId');
    if (!enrollment) { res.status(404).json({ message: 'Enrollment not found' }); return; }

    // Allow installments: check total paid vs total required
    const previousPayments = await Payment.find({ enrollmentId, status: 'paid' });
    const totalPaidSoFar = previousPayments.reduce((sum, p) => sum + p.amount, 0);
    
    if (totalPaidSoFar >= enrollment.totalFees) {
      res.status(400).json({ message: 'Fees for this enrollment are already fully paid.' });
      return;
    }

    // Ensure numeric calculation to prevent string concatenation/comparison errors
    const requestedAmount = (amount !== undefined && amount !== "" && amount !== null) ? Number(amount) : undefined;
    const paymentAmount = requestedAmount ?? (enrollment.totalFees - totalPaidSoFar);
    
    if (paymentAmount <= 0) {
      res.status(400).json({ message: 'Payment amount must be greater than zero.' });
      return;
    }

    if (totalPaidSoFar + paymentAmount > enrollment.totalFees) {
      res.status(400).json({ message: `Payment exceeds balance. Outstanding: ${enrollment.totalFees - totalPaidSoFar}` });
      return;
    }

    const payment = await Payment.create({
      enrollmentId: new mongoose.Types.ObjectId(enrollmentId),
      amount: paymentAmount,
      status: 'paid',
      paymentDate: new Date()
    });

    res.json({ message: 'Payment successful', payment });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
