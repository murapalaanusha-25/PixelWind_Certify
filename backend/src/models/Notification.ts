import mongoose, { Schema, Document } from 'mongoose';

export interface INotification extends Document {
  title: string;
  message: string;
  targetType: 'ALL' | 'INDIVIDUAL';
  targetStudent?: mongoose.Types.ObjectId;
  targetStudentId?: string;
  sentBy: mongoose.Types.ObjectId;
  sentByName: string;
  readBy: mongoose.Types.ObjectId[];
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    targetType: { type: String, enum: ['ALL', 'INDIVIDUAL'], required: true },
    targetStudent: { type: Schema.Types.ObjectId, ref: 'Student', sparse: true },
    targetStudentId: { type: String },
    sentBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sentByName: { type: String, required: true },
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

export default mongoose.model<INotification>('Notification', NotificationSchema);
