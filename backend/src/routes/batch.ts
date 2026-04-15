import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Batch from '../models/Batch';
import Course from '../models/Course';

const router = Router();
router.use(authenticate);

router.get('/', async (_req, res: Response): Promise<void> => {
  try {
    const batches = await Batch.find({ isActive: true }).populate('courseId', 'title').populate('createdBy', 'username');
    // Map courseId to course for frontend compatibility
    const result = batches.map(b => ({ ...b.toObject(), course: (b as any).courseId }));
    res.json(result);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.get('/:id', async (req, res: Response): Promise<void> => {
  try {
    const batch = await Batch.findById(req.params.id).populate('courseId', 'title');
    if (!batch) { res.status(404).json({ message: 'Batch not found' }); return; }
    // Map courseId to course for frontend compatibility
    const result = { ...batch.toObject(), course: (batch as any).courseId };
    res.json(result);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.post('/', authorize('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { course, ...rest } = req.body;
    // Support both 'course' (from frontend) and 'courseId' (from model)
    const courseId = rest.courseId || course;

    let fees = rest.fees;
    if (courseId && !fees) {
      const courseDoc = await Course.findById(courseId);
      if (courseDoc) fees = courseDoc.fees;
    }

    const batch = await Batch.create({ ...rest, courseId, fees, createdBy: req.user!.id });
    await batch.populate('courseId', 'title');
    // Map courseId to course for frontend compatibility
    const result = { ...batch.toObject(), course: (batch as any).courseId };
    res.status(201).json(result);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.put('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    const { course, ...rest } = req.body;
    const updateData = { ...rest };
    if (course) updateData.courseId = course;

    const batch = await Batch.findByIdAndUpdate(req.params.id, updateData, { new: true }).populate('courseId', 'title');
    if (!batch) { res.status(404).json({ message: 'Batch not found' }); return; }
    // Map courseId to course for frontend compatibility
    const result = { ...batch.toObject(), course: (batch as any).courseId };
    res.json(result);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.delete('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    await Batch.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ message: 'Batch deleted' });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
