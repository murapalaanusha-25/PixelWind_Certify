import { Router, Response } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import Student from '../models/Student';
import Attendance from '../models/Attendance';
import Certificate from '../models/Certificate';

const router = Router();
router.use(authenticate, authorize('SUPER_ADMIN', 'ADMIN'));

router.get('/overview', async (_req, res: Response): Promise<void> => {
  try {
    const totalStudents = await Student.countDocuments();
    const totalCertificates = await Certificate.countDocuments();

    const allStudents = await Student.find();
    const totalFees = allStudents.reduce((s, st) => s + st.totalFees, 0);
    const totalCollected = allStudents.reduce((s, st) => s + st.paidAmount, 0);

    const allAttendance = await Attendance.find();
    const presentCount = allAttendance.filter(a => a.status === 'PRESENT' || a.status === 'LATE').length;
    const avgAttendance = allAttendance.length > 0 ? Math.round((presentCount / allAttendance.length) * 100) : 0;

    res.json({ totalStudents, totalCertificates, totalFees, totalCollected, avgAttendance });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.get('/student-growth', async (_req, res: Response): Promise<void> => {
  try {
    const students = await Student.find().select('createdAt');
    const months: Record<string, number> = {};
    students.forEach(s => {
      const key = new Date(s.createdAt).toLocaleString('default', { month: 'short', year: '2-digit' });
      months[key] = (months[key] || 0) + 1;
    });
    const data = Object.entries(months).map(([month, count]) => ({ month, count }));
    res.json(data);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.get('/fee-collection', async (_req, res: Response): Promise<void> => {
  try {
    const students = await Student.find().populate('batch', 'title');
    const byBatch: Record<string, { total: number; collected: number; due: number }> = {};
    students.forEach(s => {
      const batch = (s.batch as unknown as { title: string })?.title || 'Unknown';
      if (!byBatch[batch]) byBatch[batch] = { total: 0, collected: 0, due: 0 };
      byBatch[batch].total += s.totalFees;
      byBatch[batch].collected += s.paidAmount;
      byBatch[batch].due += s.totalFees - s.paidAmount;
    });
    const data = Object.entries(byBatch).map(([batch, v]) => ({ batch, ...v }));
    res.json(data);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.get('/attendance-stats', async (_req, res: Response): Promise<void> => {
  try {
    const records = await Attendance.find();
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

router.get('/certificates-issued', async (_req, res: Response): Promise<void> => {
  try {
    const certs = await Certificate.find().select('issuedAt courseName');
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
