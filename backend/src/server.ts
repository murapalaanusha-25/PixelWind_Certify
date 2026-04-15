import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import authRoutes from './routes/auth';
import superAdminRoutes from './routes/superAdmin';
import adminRoutes from './routes/admin';
import studentRoutes from './routes/student';
import courseRoutes from './routes/course';
import batchRoutes from './routes/batch';
import attendanceRoutes from './routes/attendance';
import feesRoutes from './routes/fees';
import certificateRoutes from './routes/certificate';
import notificationRoutes from './routes/notification';
import analyticsRoutes from './routes/analytics';
import moduleRoutes from './routes/module';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/batches', batchRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/fees', feesRoutes);
app.use('/api/certificates', certificateRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/modules', moduleRoutes);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'PixelWind API running' });
});

const connectDB = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      console.error('CRITICAL: MONGODB_URI is not defined in .env file');
      process.exit(1);
    }
    
    await mongoose.connect(process.env.MONGODB_URI!);
    console.log('MongoDB Atlas connected');
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error('MongoDB connection failed:', err);
    process.exit(1);
  }
};

connectDB();

export default app;
