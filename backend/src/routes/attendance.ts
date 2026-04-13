import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Attendance from '../models/Attendance';
import Student from '../models/Student';
import Admin from '../models/Admin';

const router = Router();
router.use(authenticate);

// Get attendance (admin/superadmin)
router.get('/', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    const { studentId, date, batch } = req.query;
    const filter: Record<string, unknown> = {};
    if (studentId) filter.studentId = studentId;
    if (date) {
      const d = new Date(date as string);
      const next = new Date(d); next.setDate(next.getDate() + 1);
      filter.attendanceDate = { $gte: d, $lt: next };
    }
    if (batch) filter.batch = batch;
    const records = await Attendance.find(filter)
      .populate('student', 'fullName studentId')
      .populate('batch', 'title')
      .sort({ attendanceDate: -1 });
    res.json(records);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

// Get attendance for a specific student (admin)
router.get('/student/:studentId', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    const records = await Attendance.find({ studentId: req.params.studentId }).sort({ attendanceDate: -1 });
    const total = records.length;
    const present = records.filter(r => r.status === 'PRESENT' || r.status === 'LATE').length;
    const percentage = total > 0 ? Math.round((present / total) * 100) : 0;
    res.json({ records, total, present, percentage });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

// Mark attendance
router.post('/', authorize('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res: Response): Promise<void> => {
  const { studentId, batchId, date, status } = req.body;
  if (!studentId || !batchId || !date || !status) {
    res.status(400).json({ message: 'studentId, batchId, date, status are required' });
    return;
  }
  try {
    const student = await Student.findOne({ studentId });
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }

    let markedByEmployeeId = 'SA-001';
    let markedByUsername = req.user!.username;
    if (req.user!.role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: req.user!.id });
      markedByEmployeeId = admin?.employeeId || 'EMP-ADMIN';
      markedByUsername = admin?.fullName || req.user!.username;
    }

    const attendanceDate = new Date(date);
    attendanceDate.setHours(0, 0, 0, 0);

    const record = await Attendance.create({
      student: student._id,
      studentId: student.studentId,
      batch: batchId,
      attendanceDate,
      status,
      markedByUsername,
      markedByEmployeeId,
      markedByRole: req.user!.role,
      markedBy: req.user!.id,
      markedAt: new Date(),
    });

    res.status(201).json(record);
  } catch (err: unknown) {
    if ((err as { code?: number }).code === 11000) {
      res.status(409).json({ message: 'Attendance already marked for this student on this date' });
      return;
    }
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Update attendance
router.put('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    const record = await Attendance.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    if (!record) { res.status(404).json({ message: 'Record not found' }); return; }
    res.json(record);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
