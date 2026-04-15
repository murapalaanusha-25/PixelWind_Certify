import mongoose, { Schema, Document } from 'mongoose';

export interface IPayment extends Document {
  enrollmentId: mongoose.Types.ObjectId;
  amount: number;
  status: 'paid' | 'pending' | 'failed';
  paymentDate: Date;
}

const PaymentSchema: Schema = new Schema({
  enrollmentId: { type: Schema.Types.ObjectId, ref: 'Enrollment', required: true },
  amount: { type: Number, required: true },
  status: { type: String, enum: ['paid', 'pending', 'failed'], default: 'paid' },
  paymentDate: { type: Date, default: Date.now },
}, { timestamps: true });

export default mongoose.model<IPayment>('Payment', PaymentSchema);