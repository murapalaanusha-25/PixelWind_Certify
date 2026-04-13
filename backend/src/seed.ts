/**
 * Run this once to create the first Super Admin account.
 * Usage: npx tsx src/seed.ts
 *
 * Then login at: http://localhost:5173
 * Email: superadmin@pixelwind.com
 * Password: Admin@123
 * Role: Super Admin (left card)
 */

import dotenv from 'dotenv'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'

dotenv.config()

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI!)
  console.log('Connected to MongoDB Atlas')

  const db = mongoose.connection.db!
  const users = db.collection('users')

  const existing = await users.findOne({ email: 'superadmin@pixelwind.com' })
  if (existing) {
    console.log('Super Admin already exists. Email: superadmin@pixelwind.com')
    await mongoose.disconnect()
    return
  }

  const hash = await bcrypt.hash('Admin@123', 12)
  await users.insertOne({
    username: 'Super Admin',
    email: 'superadmin@pixelwind.com',
    password: hash,
    role: 'SUPER_ADMIN',
    employeeId: 'SA-001',
    isFirstLogin: false,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  })

  console.log('✅ Super Admin created!')
  console.log('   Email:    superadmin@pixelwind.com')
  console.log('   Password: Admin@123')
  console.log('   Role:     SUPER_ADMIN')
  console.log('\nPlease change this password after first login.')
  await mongoose.disconnect()
}

seed().catch(err => { console.error(err); process.exit(1) })
