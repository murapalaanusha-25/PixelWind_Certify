import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Notification from '../models/Notification';
import Student from '../models/Student';
import Admin from '../models/Admin';

const router = Router();
router.use(authenticate);

router.get('/', authorize('SUPER_ADMIN', 'ADMIN'), async (_req, res: Response): Promise<void> => {
  try {
    const notifications = await Notification.find()
      .populate('targetStudent', 'fullName studentId')
      .sort({ createdAt: -1 });
    res.json(notifications);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.post('/', authorize('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res: Response): Promise<void> => {
  const { title, message, targetType, targetStudentId } = req.body;
  if (!title || !message || !targetType) {
    res.status(400).json({ message: 'title, message, targetType required' });
    return;
  }
  try {
    let sentByName = req.user!.username;
    if (req.user!.role === 'ADMIN') {
      const admin = await Admin.findOne({ userId: req.user!.id });
      sentByName = admin?.fullName || sentByName;
    }

    let targetStudent;
    if (targetType === 'INDIVIDUAL' && targetStudentId) {
      const student = await Student.findOne({ studentId: targetStudentId });
      if (!student) { res.status(404).json({ message: 'Student not found' }); return; }
      targetStudent = student._id;
    }

    const notification = await Notification.create({
      title, message, targetType,
      targetStudent,
      targetStudentId: targetType === 'INDIVIDUAL' ? targetStudentId : undefined,
      sentBy: req.user!.id,
      sentByName,
    });

    res.status(201).json(notification);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.delete('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    await Notification.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
