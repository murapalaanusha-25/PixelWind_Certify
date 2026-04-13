import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import Module from '../models/Module';

const router = Router();
router.use(authenticate);

router.get('/', async (_req, res: Response): Promise<void> => {
  try {
    const modules = await Module.find({ isActive: true })
      .populate('course', 'title')
      .populate('batch', 'title')
      .populate('uploadedBy', 'username');
    res.json(modules);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.post('/', authorize('SUPER_ADMIN', 'ADMIN'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const module = await Module.create({ ...req.body, uploadedBy: req.user!.id });
    res.status(201).json(module);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.put('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    const module = await Module.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!module) { res.status(404).json({ message: 'Module not found' }); return; }
    res.json(module);
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

router.delete('/:id', authorize('SUPER_ADMIN', 'ADMIN'), async (req, res: Response): Promise<void> => {
  try {
    await Module.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ message: 'Module removed' });
  } catch (err) { res.status(500).json({ message: 'Server error', error: err }); }
});

export default router;
