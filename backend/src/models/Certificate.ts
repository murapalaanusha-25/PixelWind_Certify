import mongoose, { Schema, Document } from 'mongoose';

export interface ICertificate extends Document {
  certificateId: string;
  student: mongoose.Types.ObjectId;
  studentId: string;
  studentName: string;
  course: mongoose.Types.ObjectId;
  courseName: string;
  batch: mongoose.Types.ObjectId;
  batchTitle: string;
  startDate: Date;
  completionDate: Date;
  attendancePercentage: number;
  issuedAt: Date;
  issuedBy: mongoose.Types.ObjectId;
}

const CertificateSchema = new Schema<ICertificate>(
  {
    certificateId: { type: String, required: true, unique: true },
    student: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
    studentId: { type: String, required: true },
    studentName: { type: String, required: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    courseName: { type: String, required: true },
    batch: { type: Schema.Types.ObjectId, ref: 'Batch', required: true },
    batchTitle: { type: String, required: true },
    startDate: { type: Date, required: true },
    completionDate: { type: Date, required: true },
    attendancePercentage: { type: Number, required: true },
    issuedAt: { type: Date, default: Date.now },
    issuedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.model<ICertificate>('Certificate', CertificateSchema);
