import mongoose, { Schema, Document } from 'mongoose';
import bcrypt from 'bcryptjs';

export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'STUDENT';

export interface IUser extends Document {
  username: string;
  email: string;
  password: string;
  role: UserRole;
  employeeId?: string;
  studentId?: string;
  isFirstLogin: boolean;
  isActive: boolean;
  resetPasswordToken?: string;
  resetPasswordExpires?: Date;
  lastLogin?: Date;
  createdAt: Date;
  comparePassword(candidatePassword: string): Promise<boolean>;
}

const UserSchema = new Schema<IUser>(
  {
    username: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['SUPER_ADMIN', 'ADMIN', 'STUDENT'], required: true },
    employeeId: { type: String, unique: true, sparse: true },
    studentId: { type: String, unique: true, sparse: true },
    isFirstLogin: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    resetPasswordToken: { type: String, sparse: true },
    resetPasswordExpires: { type: Date, sparse: true },
    lastLogin: { type: Date },
  },
  { timestamps: true }
);

UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

UserSchema.methods.comparePassword = async function (candidatePassword: string) {
  return bcrypt.compare(candidatePassword, this.password);
};

export default mongoose.model<IUser>('User', UserSchema);
