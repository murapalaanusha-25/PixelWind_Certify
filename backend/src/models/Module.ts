import mongoose, { Schema, Document } from 'mongoose';

export type ResourceType = 'PDF' | 'VIDEO' | 'NOTE' | 'LINK' | 'FILE';

export interface IModule extends Document {
  title: string;
  description: string;
  resourceType: ResourceType;
  url?: string;
  filePath?: string;
  course: string;
  batch?: mongoose.Types.ObjectId;
  uploadedBy: mongoose.Types.ObjectId;
  isActive: boolean;
}

const ModuleSchema = new Schema<IModule>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    resourceType: { type: String, enum: ['PDF', 'VIDEO', 'NOTE', 'LINK', 'FILE'], required: true },
    url: { type: String },
    filePath: { type: String },
    course: { type: String, ref: 'Course', required: true },
    batch: { type: Schema.Types.ObjectId, ref: 'Batch', sparse: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model<IModule>('Module', ModuleSchema);
