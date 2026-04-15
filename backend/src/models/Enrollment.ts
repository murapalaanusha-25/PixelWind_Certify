import mongoose, { Schema, Document } from 'mongoose';

export interface IEnrollment extends Document {
  studentId: string;
  courseId: string;
  batchId: mongoose.Types.ObjectId;
  totalFees: number;
  status: 'ongoing' | 'completed' | 'dropped';
  enrolledAt: Date;
}

const EnrollmentSchema: Schema = new Schema({
  studentId: { type: String, required: true },
  courseId: { type: String, ref: 'Course', required: true },
  batchId: { type: Schema.Types.ObjectId, ref: 'Batch', required: true },
  totalFees: { type: Number, default: 0 },
  status: { type: String, enum: ['ongoing', 'completed', 'dropped'], default: 'ongoing' },
  enrolledAt: { type: Date, default: Date.now },
}, { timestamps: true });

// Prevent duplicate enrollment for the same student in the same course and batch
EnrollmentSchema.index({ studentId: 1, courseId: 1, batchId: 1 }, { unique: true });

export default mongoose.model<IEnrollment>('Enrollment', EnrollmentSchema);