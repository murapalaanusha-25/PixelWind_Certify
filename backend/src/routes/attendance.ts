import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Attendance, { AttendanceStatus } from '../models/Attendance';
import Student from '../models/Student';
import Admin from '../models/Admin';
import Batch from '../models/Batch';
import Enrollment from '../models/Enrollment';

const router = Router();
router.use(authenticate);

// Helper to normalize date to midnight local time to ensure consistency across routes
const normalizeDate = (dateStr: string): Date => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0);
  }
  const date = new Date(dateStr);
  date.setHours(0, 0, 0, 0);
  return date;
};

// Get attendance (admin/superadmin)
router.get('/', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    const { studentId, date, batchId, courseId, status } = req.query;
    const filter: Record<string, unknown> = {};
    if (studentId) filter.studentId = studentId;
    if (status) filter.status = status;
    if (date) {
      const start = normalizeDate(date as string);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      
      filter.attendanceDate = { $gte: start, $lt: end };
    }
    if (batchId) filter.batch = batchId;
    if (courseId) {
      // Filter attendance records by all batches belonging to the selected courseId
      const batches = await Batch.find({ courseId }).select('_id');
      filter.batch = { $in: batches.map((b: any) => b._id) };
    }

    const records = await Attendance.find(filter)
      .populate('student', 'fullName studentId')
      .populate({
        path: 'batch',
        select: 'title courseId',
        populate: { path: 'courseId', select: 'title' }
      })
      .sort({ attendanceDate: -1 });
    res.json(records);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

// Get attendance for a specific student (admin)
router.get('/student/:studentId', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    const records = await Attendance.find({ studentId: req.params.studentId })
      .populate('batch', 'title')
      .sort({ attendanceDate: -1 });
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
    // Blind Spot Fix: Check Enrollment instead of Student profile field
    const enrollment = await Enrollment.findOne({ studentId, batchId });
    if (!enrollment) { res.status(404).json({ message: 'Student is not enrolled in this batch' }); return; }

    const studentProfile = await Student.findOne({ studentId });
    if (!studentProfile) { res.status(404).json({ message: 'Student profile not found' }); return; }

    let markedByEmployeeId = 'SA-001';
    let markedByUsername = req.user!.username;
    if (req.user!.role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: req.user!.id });
      markedByEmployeeId = admin?.employeeId || 'EMP-ADMIN';
      markedByUsername = admin?.fullName || req.user!.username;
    }

    const attendanceDate = normalizeDate(date);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (attendanceDate > today) {
      res.status(400).json({ message: 'Cannot mark attendance for future dates' });
      return;
    }

    const record = await Attendance.create({
      student: studentProfile._id,
      studentId: studentProfile.studentId,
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

// Batch-based Attendance Module: POST /api/attendance/bulk
router.post('/bulk', authorize('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res: Response): Promise<void> => {
  const { batchId, date, records } = req.body;
  if (!batchId || !date || !Array.isArray(records)) {
    res.status(400).json({ message: 'batchId, date, and records array are required' });
    return;
  }

  try {
    const attendanceDate = normalizeDate(date as string);
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (attendanceDate > today) {
      res.status(400).json({ message: 'Cannot mark attendance for future dates' });
      return;
    }

    // Rule: One attendance record per batch per date (check if any student in batch has record)
    const existingLocked = await Attendance.findOne({ batch: batchId, attendanceDate });
    if (existingLocked) {
      res.status(409).json({ message: 'Attendance for this batch and date is already submitted and locked.' });
      return;
    }

    // Blind Spot Fix: Count active enrollments in the batch, not students with a 'batch' property
    const batchStudentsCount = await Enrollment.countDocuments({ batchId, status: 'ongoing' });
    if (records.length < batchStudentsCount) {
      res.status(400).json({ message: 'Missing attendance records for some students in the batch.' });
      return;
    }

    let markedByEmployeeId = 'SA-001';
    let markedByUsername = req.user!.username;
    if (req.user!.role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: req.user!.id });
      markedByEmployeeId = admin?.employeeId || 'EMP-ADMIN';
      markedByUsername = admin?.fullName || req.user!.username;
    }

    const operations: any[] = records.map((rec: { studentId: string, status: AttendanceStatus, studentObjectId: string }) => {
      if (!rec.studentObjectId || !mongoose.Types.ObjectId.isValid(rec.studentObjectId)) {
        throw new Error(`Invalid student reference for student ${rec.studentId}`);
      }
      return {
      updateOne: {
        filter: { 
          student: new mongoose.Types.ObjectId(rec.studentObjectId), 
          batch: new mongoose.Types.ObjectId(batchId), 
          attendanceDate 
        },
        update: {
          $set: {
            studentId: rec.studentId,
            status: rec.status,
            markedByUsername,
            markedByEmployeeId,
            markedByRole: req.user!.role,
            markedBy: new mongoose.Types.ObjectId(req.user!.id as string),
            markedAt: new Date(),
            isLocked: true // Mark as locked
          }
        },
        upsert: true
      }
      };
    });

    await Attendance.bulkWrite(operations as any);

    res.json({ message: `Attendance updated for ${records.length} students` });
  } catch (err) {
    res.status(500).json({ message: 'Server error during bulk update', error: err });
  }
});

// Update attendance
router.put('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const record = await Attendance.findById(req.params.id);
    if (!record) { res.status(404).json({ message: 'Record not found' }); return; }

    // Constraint Fix: Allow a 24-hour grace period even if locked to account for human error
    const isAdmin = req.user?.role === 'ADMIN' || req.user?.role === 'SUPER_ADMIN';
    const isWithinGracePeriod = record.markedAt 
      ? (new Date().getTime() - new Date(record.markedAt).getTime()) < 24 * 60 * 60 * 1000 
      : true;

    if (record.isLocked && !isWithinGracePeriod) {
      res.status(403).json({ message: 'Attendance record is locked and cannot be modified.' });
      return;
    }
    record.status = req.body.status;
    await record.save();
    res.json(record);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
