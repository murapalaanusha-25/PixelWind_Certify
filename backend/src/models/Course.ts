import mongoose, { Schema, Document } from 'mongoose';

export interface ICourse extends Omit<Document, '_id'> {
  _id: string; // Used as courseId (e.g., C001)
  title: string;
  description: string;
  duration: string;
  fees: number;
  isActive: boolean;
  createdBy: mongoose.Types.ObjectId;
}

const CourseSchema = new Schema<ICourse>(
  {
    _id: { type: String },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    duration: { type: String, required: true },
    fees: { type: Number, required: true, default: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { _id: false, timestamps: true }
);

export default mongoose.model<ICourse>('Course', CourseSchema);
