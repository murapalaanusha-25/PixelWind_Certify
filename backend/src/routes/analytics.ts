import { Router, Response, Request } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import Student from '../models/Student';
import Attendance from '../models/Attendance';
import Certificate from '../models/Certificate';
import Notification from '../models/Notification';
import Enrollment from '../models/Enrollment';
import Payment from '../models/Payment';
import Batch from '../models/Batch';
import Course from '../models/Course';
import mongoose from 'mongoose';

const router = Router();
router.use(authenticate, authorize('SUPER_ADMIN', 'ADMIN'));

// Helper to create a consistent UTC date range for a given YYYY-MM-DD string
// This ensures filters work regardless of the server's local timezone.
const getUTCDateRange = (dateStr: string) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  const end = new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
  return { start, end };
};

router.get('/overview', async (req: Request, res: Response): Promise<void> => {
  try {
    const { course, batch, date } = req.query;

    let dateRange: { start: Date; end: Date } | null = null;
    if (date && typeof date === 'string') {
      dateRange = getUTCDateRange(date);
    }

    const enrollmentFilter: any = {};
    if (course) enrollmentFilter.courseId = course as string;
    if (batch && mongoose.Types.ObjectId.isValid(batch as string)) {
      enrollmentFilter.batchId = new mongoose.Types.ObjectId(batch as string);
    }

    const attendanceFilter: any = {};
    if (batch && mongoose.Types.ObjectId.isValid(batch as string)) attendanceFilter.batch = new mongoose.Types.ObjectId(batch as string);
    else if (course) {
      const batches = await Batch.find({ courseId: course }).distinct('_id');
      attendanceFilter.batch = { $in: batches };
    }
    if (dateRange) {
      attendanceFilter.attendanceDate = { $gte: dateRange.start, $lt: dateRange.end };
    }

    const paymentFilter: any = { status: 'paid' };
    if (course || batch) {
      const eids = await Enrollment.find(enrollmentFilter).distinct('_id');
      paymentFilter.enrollmentId = { $in: eids };
    }
    if (dateRange) {
      paymentFilter.paymentDate = { $gte: dateRange.start, $lt: dateRange.end };
      enrollmentFilter.enrolledAt = { $gte: dateRange.start, $lt: dateRange.end };
    }

    // Count unique student IDs to ensure someone enrolled in 3 courses 
    // is only counted as 1 student in the overview stats.
    const studentMatch: any = {};
    if (course || batch) {
      const enrolledSids = await Enrollment.find(enrollmentFilter).distinct('studentId');
      studentMatch.studentId = { $in: enrolledSids };
    }
    if (dateRange) {
      studentMatch.createdAt = { $gte: dateRange.start, $lt: dateRange.end };
    }

    const uniqueStudents = await Student.distinct('studentId', studentMatch);
    const totalStudents = uniqueStudents.length;

    const certFilter: any = {};
    if (course) {
      const courseDoc = await Course.findById(course);
      if (courseDoc) certFilter.courseName = courseDoc.title;
      else certFilter.courseName = "__NONE__"; // Ensure 0 count if course not found
    }
    if (dateRange) {
      certFilter.issuedAt = { $gte: dateRange.start, $lt: dateRange.end };
    }

    const totalCertificates = await Certificate.countDocuments(certFilter);

    // Performance: Use aggregation for large datasets instead of fetching all records into memory
    const [feeStats, paymentStats, attendanceStats] = await Promise.all([
      Enrollment.aggregate([{ $match: enrollmentFilter }, { $group: { _id: null, total: { $sum: "$totalFees" } } }]),
      Payment.aggregate([{ $match: paymentFilter }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
      Attendance.aggregate([{ $match: attendanceFilter }, { $group: { _id: null, total: { $sum: 1 }, present: { $sum: { $cond: [{ $in: ["$status", ["PRESENT", "LATE"]] }, 1, 0] } } } }])
    ]);

    const totalFees = feeStats[0]?.total || 0;
    const totalCollected = paymentStats[0]?.total || 0;
    const attendance = attendanceStats[0] || { total: 0, present: 0 };
    const avgAttendance = attendance.total > 0 ? Math.round((attendance.present / attendance.total) * 100) : 0;

    // Summary of fees collected today (parsed from payment notifications)
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(); endOfDay.setHours(23, 59, 59, 999);
    
    const todayPaymentFilter = { 
      ...paymentFilter, 
      paymentDate: { $gte: startOfDay, $lte: endOfDay } 
    };

    const todayPayments = await Payment.find({
      ...todayPaymentFilter
    });
    const totalCollectedToday = todayPayments.reduce((sum: number, p: any) => sum + p.amount, 0);

    res.json({ totalStudents, totalCertificates, totalFees, totalCollected, totalCollectedToday, avgAttendance });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

// Detailed report of fees paid today
router.get('/fees-today', async (_req, res: Response): Promise<void> => {
  try {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(); end.setHours(23, 59, 59, 999);

    const paymentsToday = await Payment.find({
      status: 'paid',
      paymentDate: { $gte: start, $lte: end }
    }).populate({
      path: 'enrollmentId',
      populate: [
        { path: 'courseId', select: 'title' },
        { path: 'batchId', select: 'title' }
      ]
    });

    // Map student names using the studentId string stored in Enrollments
    const studentIds = paymentsToday.map((p: any) => (p.enrollmentId as any).studentId);
    const students = await Student.find({ studentId: { $in: studentIds } });
    const studentMap = Object.fromEntries(students.map(s => [s.studentId, s.fullName]));

    const payments = paymentsToday.map((p: any) => ({
      studentName: studentMap[(p.enrollmentId as any).studentId] || 'Unknown',
      studentId: (p.enrollmentId as any).studentId,
      courseName: p.enrollmentId?.courseId?.title || 'Unknown',
      batchTitle: p.enrollmentId?.batchId?.title || 'Unknown',
      amount: p.amount,
      time: p.paymentDate
    }));

    res.json({ total: payments.reduce((s: number, p: any) => s + p.amount, 0), count: payments.length, payments });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.get('/student-growth', async (req: Request, res: Response): Promise<void> => {
  try {
    const { course, batch } = req.query;
    const match: any = {};
    if (course || batch) {
      const enrolledSids = await Enrollment.find(course ? { courseId: course } : { batchId: batch }).distinct('studentId');
      match.studentId = { $in: enrolledSids };
    }

    // Use aggregation to get the first appearance of each unique student
    const students = await Student.aggregate([
      { $match: match },
      { $group: { _id: '$studentId', createdAt: { $first: '$createdAt' } } }
    ]);

    const months: Record<string, number> = {};
    students.forEach(s => {
      const key = new Date(s.createdAt).toLocaleString('default', { month: 'short', year: '2-digit' });
      months[key] = (months[key] || 0) + 1;
    });
    const data = Object.entries(months).map(([month, count]) => ({ month, count }));
    res.json(data);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.get('/fee-collection', async (req: Request, res: Response): Promise<void> => {
  try {
    const { course, batch } = req.query;
    const filter: any = {};
    if (course) filter.courseId = course;
    if (batch) filter.batchId = batch;

    const enrollments = await Enrollment.find(filter).populate('batchId', 'title');
    const allPayments = await Payment.find({ status: 'paid' });

    const paymentMap: Record<string, number> = {};
    allPayments.forEach((p: any) => {
      const eid = p.enrollmentId.toString();
      paymentMap[eid] = (paymentMap[eid] || 0) + p.amount;
    });

    const byBatch: Record<string, { total: number; collected: number; due: number }> = {};

    enrollments.forEach((e: any) => {
      const batchTitle = (e.batchId as any)?.title || 'Unknown';
      if (!byBatch[batchTitle]) byBatch[batchTitle] = { total: 0, collected: 0, due: 0 };
      
      const collected = paymentMap[e._id.toString()] || 0;
      byBatch[batchTitle].total += e.totalFees;
      byBatch[batchTitle].collected += collected;
      byBatch[batchTitle].due += (e.totalFees - collected);
    });
    const data = Object.entries(byBatch).map(([batch, v]) => ({ batch, ...v }));
    res.json(data);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.get('/attendance-stats', async (req: Request, res: Response): Promise<void> => {
  try {
    const { course, batch, date } = req.query;
    const attendanceFilter: any = {};
    if (batch) attendanceFilter.batch = batch;
    else if (course) {
      const batches = await Batch.find({ courseId: course }).distinct('_id');
      attendanceFilter.batch = { $in: batches };
    }
    if (date && typeof date === 'string') {
      const range = getUTCDateRange(date);
      attendanceFilter.attendanceDate = { $gte: range.start, $lt: range.end };
    }

    const records = await Attendance.find(attendanceFilter);
    const present = records.filter(r => r.status === 'PRESENT').length;
    const late = records.filter(r => r.status === 'LATE').length;
    const absent = records.filter(r => r.status === 'ABSENT').length;
    res.json([
      { name: 'Present', value: present },
      { name: 'Late', value: late },
      { name: 'Absent', value: absent },
    ]);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.get('/certificates-issued', async (req: Request, res: Response): Promise<void> => {
  try {
    const { course } = req.query;
    const certFilter: any = {};
    if (course) certFilter.courseName = (await Course.findById(course))?.title;

    const certs = await Certificate.find(certFilter).select('issuedAt courseName');
    const months: Record<string, number> = {};
    certs.forEach(c => {
      const key = new Date(c.issuedAt).toLocaleString('default', { month: 'short', year: '2-digit' });
      months[key] = (months[key] || 0) + 1;
    });
    const data = Object.entries(months).map(([month, count]) => ({ month, count }));
    res.json(data);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
