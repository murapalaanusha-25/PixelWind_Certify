import mongoose, { Schema, Document } from 'mongoose';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE';

export interface IAttendance extends Document {
  student: mongoose.Types.ObjectId;
  studentId: string;
  batch: mongoose.Types.ObjectId;
  attendanceDate: Date;
  status: AttendanceStatus;
  markedByUsername: string;
  markedByEmployeeId: string;
  markedByRole: string;
  markedBy: mongoose.Types.ObjectId;
  markedAt: Date;
}

const AttendanceSchema = new Schema<IAttendance>(
  {
    student: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
    studentId: { type: String, required: true },
    batch: { type: Schema.Types.ObjectId, ref: 'Batch', required: true },
    attendanceDate: { type: Date, required: true },
    status: { type: String, enum: ['PRESENT', 'ABSENT', 'LATE'], required: true },
    markedByUsername: { type: String, required: true },
    markedByEmployeeId: { type: String, required: true },
    markedByRole: { type: String, required: true },
    markedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    markedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Unique index: one attendance record per student per day
AttendanceSchema.index({ studentId: 1, attendanceDate: 1 }, { unique: true });

export default mongoose.model<IAttendance>('Attendance', AttendanceSchema);
