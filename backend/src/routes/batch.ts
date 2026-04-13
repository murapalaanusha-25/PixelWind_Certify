import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Batch from '../models/Batch';

const router = Router();
router.use(authenticate);

router.get('/', async (_req, res: Response): Promise<void> => {
  try {
    const batches = await Batch.find({ isActive: true }).populate('course', 'title').populate('createdBy', 'username');
    res.json(batches);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.get('/:id', async (req, res: Response): Promise<void> => {
  try {
    const batch = await Batch.findById(req.params.id).populate('course', 'title');
    if (!batch) { res.status(404).json({ message: 'Batch not found' }); return; }
    res.json(batch);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.post('/', authorize('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const batch = await Batch.create({ ...req.body, createdBy: req.user!.id });
    await batch.populate('course', 'title');
    res.status(201).json(batch);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.put('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    const batch = await Batch.findByIdAndUpdate(req.params.id, req.body, { new: true }).populate('course', 'title');
    if (!batch) { res.status(404).json({ message: 'Batch not found' }); return; }
    res.json(batch);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.delete('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    await Batch.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ message: 'Batch deleted' });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
