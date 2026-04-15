import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import User from '../models/User';
import Student from '../models/Student';
import Attendance from '../models/Attendance';
import Payment from '../models/Payment';
import Enrollment from '../models/Enrollment';
import Batch from '../models/Batch';
import Course from '../models/Course';

const router = Router();
router.use(authenticate, authorize('SUPER_ADMIN', 'ADMIN'));

// Enrollment Module: POST /admin/enroll-student
router.post('/enroll-student', async (req: AuthRequest, res: Response): Promise<void> => {
  const { email, courseId, batchId, totalFees } = req.body;
  if (!email || !courseId || !batchId) {
    res.status(400).json({ message: 'Email, courseId, and batchId are required' });
    return;
  }
  const normalizedEmail = email.toLowerCase().trim();
  try {
    const user = await User.findOne({ email: normalizedEmail, role: 'STUDENT' });
    if (!user) {
      res.status(404).json({ message: 'Student not found. Please create the student account first.' });
      return;
    }

    const alreadyEnrolled = await Enrollment.findOne({ studentId: user.studentId, courseId });
    if (alreadyEnrolled) {
      res.status(409).json({ message: 'Already enrolled in this course' });
      return;
    }

    let fees = totalFees ? Number(totalFees) : undefined;
    if (fees === undefined) {
      const batch = await Batch.findById(batchId);
      fees = batch?.fees || 0;
    }

    const enrollment = await Enrollment.create({
      studentId: user.studentId,
      courseId,
      batchId,
      totalFees: fees,
      status: 'ongoing',
      enrolledAt: new Date()
    });

    res.status(201).json({ message: 'Enrollment successful', enrollment });
  } catch (err) {
    res.status(500).json({ message: 'Server error during enrollment', error: err });
  }
});

// Check if email exists
router.get('/check-email', async (req, res: Response): Promise<void> => {
  try {
    const { email } = req.query;
    if (!email) {
      res.status(400).json({ message: 'Email is required' });
      return;
    }
    const normalizedEmail = (email as string).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });
    res.json({ exists: !!user, role: user?.role });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get all students
router.get('/', async (req, res: Response): Promise<void> => {
  try {
    const { course, batch, search, date } = req.query;
    
    const query: any = {};

    // If filtering by course/batch, find matching studentIds from Enrollments first
    if (course || batch) {
      const enrollmentQuery: any = {};
      if (course) enrollmentQuery.courseId = course;
      if (batch) enrollmentQuery.batchId = batch;
      const matchingEnrollments = await Enrollment.find(enrollmentQuery).select('studentId');
      query.studentId = { $in: matchingEnrollments.map((e: any) => e.studentId) };
    }

    if (search) {
      const safeSearch = (search as string).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { fullName: { $regex: safeSearch, $options: 'i' } },
        { studentId: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } }
      ];
    }

    if (date) {
      const start = new Date(date as string);
      if (!isNaN(start.getTime())) {
        start.setHours(0, 0, 0, 0);
        const end = new Date(start);
        end.setDate(end.getDate() + 1);
        query.createdAt = { $gte: start, $lt: end };
      }
    }

    // Fetch students but ensure they are unique by studentId
    // This prevents the list from showing the same person twice if they have multiple profile records
    const students = await Student.find(query)
      .sort({ createdAt: -1 })
      .populate('createdBy', 'username')
      .populate('userId', 'lastLogin');

    // Filter to ensure unique students in the result set if duplicates exist in DB
    const uniqueStudents = Array.from(new Map(students.map(s => [s.studentId, s])).values());

    const studentIds = uniqueStudents.map(s => s.studentId);

    // Fetch latest enrollments to display primary course/batch in the UI
    const [stats, latestEnrollments, attendanceStats] = await Promise.all([
      Enrollment.aggregate([
        { $match: { studentId: { $in: studentIds } } },
        {
          $lookup: {
            from: 'payments',
            localField: '_id',
            foreignField: 'enrollmentId',
            as: 'payments',
            pipeline: [{ $match: { status: 'paid' } }]
          }
        },
        {
          $addFields: {
            enrollmentPaid: { $sum: '$payments.amount' }
          }
        },
        {
          $group: {
            _id: '$studentId',
            courseCount: { $sum: 1 },
            totalFees: { $sum: '$totalFees' },
            totalPaid: { $sum: '$enrollmentPaid' }
          }
        }
      ]),
      Enrollment.find({ studentId: { $in: studentIds } })
        .sort({ createdAt: -1 })
        .populate('courseId', 'title')
        .populate('batchId', 'title startDate endDate'),
      Attendance.aggregate([
        { $match: { studentId: { $in: studentIds } } },
        {
          $group: {
            _id: '$studentId',
            total: { $sum: 1 },
            present: { $sum: { $cond: [{ $in: ['$status', ['PRESENT', 'LATE']] }, 1, 0] } }
          }
        }
      ])
    ]);

    const latestEnrollmentMap = Object.fromEntries(
      latestEnrollments.map(e => [e.studentId, e])
    );

    const statMap = Object.fromEntries(stats.map(s => [s._id, s]));
    const attMap = Object.fromEntries(attendanceStats.map(a => [
      a._id, 
      a.total > 0 ? Math.round((a.present / a.total) * 100) : 0
    ]));

    const result = uniqueStudents.map(s => {
      const latest = latestEnrollmentMap[s.studentId];
      const sStats = statMap[s.studentId] || { courseCount: 0, totalFees: 0, totalPaid: 0 };
      return {
        ...s.toObject(),
        coursesEnrolled: sStats.courseCount,
        totalFees: sStats.totalFees,
        paidAmount: sStats.totalPaid,
        attendancePercentage: attMap[s.studentId] || 0,
        course: latest?.courseId,
        batch: latest?.batchId,
        enrollmentId: latest?._id
      };
    });

    res.json(result);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Get student by ID
router.get('/:id', async (req, res: Response): Promise<void> => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }

    const enrollments = await Enrollment.find({ studentId: student.studentId })
      .populate('courseId', 'title')
      .populate('batchId', 'title startDate endDate');

    // Map internal courseId/batchId to course/batch for frontend consistency
    const transformedEnrollments = enrollments.map(e => {
      const obj = e.toObject();
      return {
        ...obj,
        course: obj.courseId,
        batch: obj.batchId
      };
    });

    res.json({ ...student.toObject(), enrollments: transformedEnrollments });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Create student
router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  const { fullName, email, phone, course, batch, totalFees, temporaryPassword } = req.body;
  if (!fullName || !email || !phone || !course || !batch) {
    res.status(400).json({ message: 'Required fields are missing' });
    return;
  }
  try {
    const lowercaseEmail = email.toLowerCase().trim();
    let user = await User.findOne({ email: lowercaseEmail });

    if (user && user.role !== 'STUDENT') {
      res.status(409).json({ message: 'This email is already registered with an Admin/Super Admin role' });
      return;
    }

    // If student exists but was deactivated, reactivate them
    if (user && !user.isActive) {
      user.isActive = true;
      await user.save();
    }

    let studentId: string;
    let isNewUser = false;

    if (!user) {
      if (!temporaryPassword) {
        res.status(400).json({ message: 'A temporary password is required for new student accounts' });
        return;
      }
      isNewUser = true;
      
      // Generate new student ID: PW-YYYY-XXXX
      const year = new Date().getFullYear();
      const count = await Student.countDocuments({ studentId: new RegExp(`^PW-${year}-`) });
      studentId = `PW-${year}-${String(count + 1).padStart(4, '0')}`;

      user = await User.create({
        username: fullName,
        email: lowercaseEmail,
        password: temporaryPassword,
        role: 'STUDENT',
        studentId,
        isFirstLogin: true,
      });
    } else {
      // Check if student is already in this specific batch
      const alreadyEnrolled = await Enrollment.findOne({ studentId: user.studentId, batchId: batch });
      if (alreadyEnrolled) {
        res.status(409).json({ message: 'This student is already enrolled in this specific batch' });
        return;
      }
      
      studentId = user.studentId as string;
      // Note: temporaryPassword is intentionally ignored for existing users
    }

    let student = await Student.findOne({ studentId });
    if (!student) {
      student = await Student.create({
        studentId,
        userId: user._id,
        fullName,
        email: lowercaseEmail,
        phone,
        isActive: true,
        createdBy: req.user!.id,
      });
    }

    let fees = totalFees ? Number(totalFees) : undefined;
    if (fees === undefined) {
      const batchDoc = await Batch.findById(batch);
      fees = batchDoc?.fees || 0;
    }

    const enrollment = await Enrollment.create({
      studentId,
      courseId: course,
      batchId: batch,
      totalFees: fees,
      status: 'ongoing'
    });

    res.status(201).json({ 
      message: isNewUser ? 'New student created and enrolled' : 'Existing student enrolled in new course', 
      student,
      enrollment
    });
  } catch (err) {
    if (err instanceof Error && (err.name === 'ValidationError' || err.name === 'CastError')) {
      res.status(400).json({ message: 'Invalid data provided', error: err.message });
      return;
    }
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Update student
router.put('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const student = await Student.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }

    // Sync changes with the User model for login consistency
    if (student.userId && (req.body.email || req.body.fullName)) {
      await User.findByIdAndUpdate(student.userId, {
        email: req.body.email?.toLowerCase(),
        username: req.body.fullName
      });
      
      // Requirement: Sync shared profile data across all enrollments
      await Student.updateMany(
        { userId: student.userId },
        { 
          fullName: req.body.fullName, 
          email: req.body.email?.toLowerCase(), 
          phone: req.body.phone 
        }
      );
    }

    res.json(student);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Delete student
router.delete('/:id', async (req, res: Response): Promise<void> => {
  try {
    const student = await Student.findByIdAndDelete(req.params.id);
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
    
    // Requirement: Only deactivate the login if this was their last enrollment
    const remainingCount = await Student.countDocuments({ userId: student.userId });
    if (remainingCount === 0) {
      await User.findByIdAndUpdate(student.userId, { isActive: false });
    }
    res.json({ message: 'Student deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

export default router;
