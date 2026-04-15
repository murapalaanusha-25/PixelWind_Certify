import dotenv from 'dotenv'
import mongoose from 'mongoose'
import User from './models/User'
import Course from './models/Course'
import Batch from './models/Batch'
import Student from './models/Student'
import Enrollment from './models/Enrollment'
import Payment from './models/Payment'
import Attendance from './models/Attendance'
import Notification from './models/Notification'
import Certificate from './models/Certificate'
import Module from './models/Module'
import Admin from './models/Admin'

dotenv.config()

async function seed() {
  try {
    await mongoose.connect(process.env.MONGODB_URI!)
    console.log('Connected to MongoDB Atlas')

    console.log('Clearing existing dummy data...')
    await Promise.all([
      User.deleteMany({ role: { $ne: 'SUPER_ADMIN' } }),
      Admin.deleteMany({}),
      Course.deleteMany({}),
      Batch.deleteMany({}),
      Student.deleteMany({}),
      Enrollment.deleteMany({}),
      Payment.deleteMany({}),
      Attendance.deleteMany({}),
      Notification.deleteMany({}),
      Certificate.deleteMany({}),
      Module.deleteMany({}),
    ]);

    // Check if the Super Admin already exists to avoid duplicates
    const existingAdmin = await User.findOne({ email: 'superadmin@pixelwind.com' })
    let superAdminId;

    if (!existingAdmin) {
      const admin = await User.create({
        username: 'Super Admin',
        email: 'superadmin@pixelwind.com',
        password: 'Admin@123', // The User model's pre-save hook will hash this automatically
        role: 'SUPER_ADMIN',
        employeeId: 'SA-001', // Essential for token consistency across the app
        isFirstLogin: false,
        isActive: true,
        lastLogin: new Date()
      })
      superAdminId = admin._id;
      console.log('Super Admin created successfully!')
    } else {
      superAdminId = existingAdmin._id;
      console.log('Super Admin already exists.')
    }

    console.log('\nDatabase Cleaned. System ready with Super Admin:')
    console.log('   Email:    superadmin@pixelwind.com')
    console.log('   Password: Admin@123')
  } catch (err) {
    console.error('Seeding failed:', err)
  } finally {
    if (mongoose.connection.readyState === 1) await mongoose.disconnect()
    console.log('MongoDB connection closed.')
  }
}

seed().catch(err => {
  console.error(err)
  process.exit(1)
})
