import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import User from '../models/User';
import Student from '../models/Student';

const router = Router();
router.use(authenticate, authorize('SUPER_ADMIN', 'ADMIN'));

// Get all students
router.get('/', async (_req, res: Response): Promise<void> => {
  try {
    const students = await Student.find()
      .populate('course', 'title')
      .populate('batch', 'title startDate endDate')
      .populate('createdBy', 'username');
    res.json(students);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Get student by ID
router.get('/:id', async (req, res: Response): Promise<void> => {
  try {
    const student = await Student.findById(req.params.id)
      .populate('course', 'title')
      .populate('batch', 'title startDate endDate');
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
    res.json(student);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Create student
router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  const { fullName, email, phone, course, batch, totalFees, temporaryPassword } = req.body;
  if (!fullName || !email || !phone || !course || !batch || !temporaryPassword) {
    res.status(400).json({ message: 'All fields are required' });
    return;
  }
  try {
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) { res.status(409).json({ message: 'Email already exists' }); return; }

    // Generate student ID: PW-YYYY-XXXX
    const year = new Date().getFullYear();
    const count = await Student.countDocuments({ studentId: new RegExp(`^PW-${year}-`) });
    const studentId = `PW-${year}-${String(count + 1).padStart(4, '0')}`;

    const user = await User.create({
      username: fullName,
      email: email.toLowerCase(),
      password: temporaryPassword,
      role: 'STUDENT',
      studentId,
      isFirstLogin: true,
    });

    const student = await Student.create({
      studentId,
      userId: user._id,
      fullName,
      email: email.toLowerCase(),
      phone,
      course,
      batch,
      totalFees: totalFees || 0,
      paidAmount: 0,
      createdBy: req.user!.id,
    });

    await student.populate(['course', 'batch']);
    res.status(201).json({ message: 'Student created', student });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Update student
router.put('/:id', async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const student = await Student.findByIdAndUpdate(_req.params.id, _req.body, { new: true })
      .populate('course', 'title')
      .populate('batch', 'title startDate endDate');
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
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
    await User.findByIdAndUpdate(student.userId, { isActive: false });
    res.json({ message: 'Student deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

export default router;
