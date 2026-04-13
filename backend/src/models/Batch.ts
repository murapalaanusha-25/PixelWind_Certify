import mongoose, { Schema, Document } from 'mongoose';

export interface IBatch extends Document {
  title: string;
  description: string;
  course: mongoose.Types.ObjectId;
  startDate: Date;
  endDate: Date;
  fees: number;
  isActive: boolean;
  createdBy: mongoose.Types.ObjectId;
}

const BatchSchema = new Schema<IBatch>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    fees: { type: Number, required: true, default: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export default mongoose.model<IBatch>('Batch', BatchSchema);
