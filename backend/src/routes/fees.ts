import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Student from '../models/Student';

const router = Router();
router.use(authenticate, authorize('SUPER_ADMIN', 'ADMIN'));

router.get('/', async (_req, res: Response): Promise<void> => {
  try {
    const students = await Student.find()
      .populate('course', 'title')
      .populate('batch', 'title')
      .select('studentId fullName totalFees paidAmount course batch');
    const data = students.map(s => ({
      ...s.toObject(),
      dueAmount: s.totalFees - s.paidAmount,
    }));
    res.json(data);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.post('/payment/:studentId', async (req: AuthRequest, res: Response): Promise<void> => {
  const { amount } = req.body;
  if (!amount || amount <= 0) {
    res.status(400).json({ message: 'Valid amount required' });
    return;
  }
  try {
    const student = await Student.findOne({ studentId: req.params.studentId });
    if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
    student.paidAmount = Math.min(student.paidAmount + Number(amount), student.totalFees);
    await student.save();
    res.json({
      message: 'Payment recorded',
      totalFees: student.totalFees,
      paidAmount: student.paidAmount,
      dueAmount: student.totalFees - student.paidAmount,
    });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
