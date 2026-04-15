import { Router, Response } from 'express';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import User from '../models/User';
import Admin from '../models/Admin';

const router = Router();
router.use(authenticate, authorize('SUPER_ADMIN'));

// Get all admins
router.get('/admins', async (_req, res: Response): Promise<void> => {
  try {
    const admins = await Admin.find().populate('userId', 'email isActive isFirstLogin').populate('createdBy', 'username');
    res.json(admins);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Create admin
router.post('/admins', async (req: AuthRequest, res: Response): Promise<void> => {
  const { fullName, email, phone, temporaryPassword } = req.body;
  if (!fullName || !email || !temporaryPassword) {
    res.status(400).json({ message: 'fullName, email, temporaryPassword are required' });
    return;
  }
  try {
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      res.status(409).json({ message: 'Email already exists' });
      return;
    }
    // Generate employee ID
    const count = await Admin.countDocuments();
    const employeeId = `EMP-ADMIN-${String(count + 1).padStart(4, '0')}`;

    const user = await User.create({
      username: fullName,
      email: email.toLowerCase(),
      password: temporaryPassword,
      role: 'ADMIN',
      employeeId,
      isFirstLogin: true,
    });

    const admin = await Admin.create({
      userId: user._id,
      fullName,
      email: email.toLowerCase(),
      phone,
      employeeId,
      createdBy: req.user!.id,
    });

    res.status(201).json({ message: 'Admin created successfully', admin });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Update admin
router.put('/admins/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const admin = await Admin.findById(req.params.id);
    if (!admin) { res.status(404).json({ message: 'Admin not found' }); return; }

    const lowercaseEmail = req.body.email?.toLowerCase();
    
    if (lowercaseEmail) {
      const existing = await User.findOne({ 
        email: lowercaseEmail, 
        _id: { $ne: admin.userId }
      });
      if (existing) {
        res.status(409).json({ message: 'Email is already in use by another account' });
        return;
      }
    }

    Object.assign(admin, req.body);
    if (lowercaseEmail) admin.email = lowercaseEmail;
    await admin.save();

    if (req.body.email) {
      await User.findByIdAndUpdate(admin.userId, { 
        email: lowercaseEmail, 
        username: req.body.fullName || admin.fullName 
      });
    }
    res.json(admin);
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

// Delete admin
router.delete('/admins/:id', async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const admin = await Admin.findByIdAndDelete(_req.params.id);
    if (!admin) { res.status(404).json({ message: 'Admin not found' }); return; }
    await User.findByIdAndUpdate(admin.userId, { isActive: false });
    res.json({ message: 'Admin deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err });
  }
});

export default router;
