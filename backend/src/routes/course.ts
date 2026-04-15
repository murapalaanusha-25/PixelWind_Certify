import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Course from '../models/Course';

const router = Router();
router.use(authenticate);

router.get('/', async (_req, res: Response): Promise<void> => {
  try {
    const courses = await Course.find({ isActive: true }).populate('createdBy', 'username');
    res.json(courses);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.get('/:id', async (req, res: Response): Promise<void> => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) { res.status(404).json({ message: 'Course not found' }); return; }
    res.json(course);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.post('/', authorize('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    // Auto-generate courseId if not provided (e.g., C001)
    if (!req.body._id) {
      const count = await Course.countDocuments();
      req.body._id = `C${String(count + 1).padStart(3, '0')}`;
    }
    const course = await Course.create({ ...req.body, createdBy: req.user!.id });
    res.status(201).json(course);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.put('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    const course = await Course.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!course) { res.status(404).json({ message: 'Course not found' }); return; }
    res.json(course);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.delete('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    await Course.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ message: 'Course deleted' });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
