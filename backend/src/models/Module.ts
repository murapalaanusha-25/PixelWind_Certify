import mongoose, { Schema, Document } from 'mongoose';

export type ResourceType = 'PDF' | 'VIDEO' | 'NOTE' | 'LINK';

export interface IModule extends Document {
  title: string;
  description: string;
  resourceType: ResourceType;
  url: string;
  course: mongoose.Types.ObjectId;
  batch?: mongoose.Types.ObjectId;
  uploadedBy: mongoose.Types.ObjectId;
  isActive: boolean;
}

const ModuleSchema = new Schema<IModule>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    resourceType: { type: String, enum: ['PDF', 'VIDEO', 'NOTE', 'LINK'], required: true },
    url: { type: String, required: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    batch: { type: Schema.Types.ObjectId, ref: 'Batch', sparse: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model<IModule>('Module', ModuleSchema);
