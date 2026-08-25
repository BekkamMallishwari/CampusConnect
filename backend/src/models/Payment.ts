import mongoose, { Document, Schema } from 'mongoose';
import { IUser } from './User';

export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED' | 'CANCELLED' | 'Pending' | 'Completed' | 'Failed';
export type TransactionType = 'PAYMENT' | 'REWARD' | 'REFUND' | 'ESCROW';

export interface IPayment extends Document {
  transactionId?: string;
  user: mongoose.Types.ObjectId | IUser; // Lost owner / payer
  userId?: mongoose.Types.ObjectId | IUser; // Alias
  userName?: string;
  userEmail?: string;
  finderId?: mongoose.Types.ObjectId | IUser;
  receiverName?: string;
  receiverEmail?: string;
  item?: mongoose.Types.ObjectId; // Lost or Found item ref
  itemModel?: string;
  matchId?: mongoose.Types.ObjectId;
  amount: number;
  currency: string;
  paymentStatus: PaymentStatus;
  status?: string;
  type: TransactionType;
  purpose: string;
  date?: string;
  time?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  rewardId?: mongoose.Types.ObjectId;
  lostUserId?: mongoose.Types.ObjectId | IUser;
  foundUserId?: mongoose.Types.ObjectId | IUser;
  receiptUrl?: string;
  paidAt?: Date;
  payer?: mongoose.Types.ObjectId | IUser;
  receiver?: mongoose.Types.ObjectId | IUser;
  transactionReference?: string;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    transactionId: { type: String, sparse: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    userName: { type: String, trim: true },
    userEmail: { type: String, trim: true, lowercase: true },
    finderId: { type: Schema.Types.ObjectId, ref: 'User' },
    receiverName: { type: String, trim: true },
    receiverEmail: { type: String, trim: true, lowercase: true },
    item: { type: Schema.Types.ObjectId, refPath: 'itemModel' },
    itemModel: { type: String, enum: ['FoundItem', 'LostItem', 'Match'], default: 'FoundItem' },
    matchId: { type: Schema.Types.ObjectId, ref: 'Match' },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR', required: true },
    paymentStatus: {
      type: String,
      enum: ['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED', 'CANCELLED', 'Pending', 'Completed', 'Failed'],
      default: 'PENDING',
      index: true,
    },
    status: { type: String },
    type: {
      type: String,
      enum: ['PAYMENT', 'REWARD', 'REFUND', 'ESCROW'],
      default: 'PAYMENT',
    },
    purpose: {
      type: String,
      default: 'CampusConnect Reward Payment',
      trim: true,
    },
    date: { type: String },
    time: { type: String },
    razorpayOrderId: { type: String, index: true },
    razorpayPaymentId: { type: String, index: true },
    razorpaySignature: { type: String },
    rewardId: { type: Schema.Types.ObjectId, ref: 'Reward' },
    lostUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    foundUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    receiptUrl: { type: String },
    paidAt: { type: Date },
    payer: { type: Schema.Types.ObjectId, ref: 'User' },
    receiver: { type: Schema.Types.ObjectId, ref: 'User' },
    transactionReference: { type: String },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: any) {
        ret.userId = ret.user || ret.userId || ret.lostUserId;
        ret.status = ret.paymentStatus;
        if (!ret.transactionId) {
          ret.transactionId = ret.razorpayPaymentId
            ? `TXN_${ret.razorpayPaymentId}`
            : `TXN_${ret._id}`;
        }
        if (!ret.date && ret.createdAt) {
          const d = new Date(ret.paidAt || ret.createdAt);
          ret.date = d.toISOString().split('T')[0];
          ret.time = d.toTimeString().split(' ')[0];
        }
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret: any) {
        ret.userId = ret.user || ret.userId || ret.lostUserId;
        ret.status = ret.paymentStatus;
        if (!ret.transactionId) {
          ret.transactionId = ret.razorpayPaymentId
            ? `TXN_${ret.razorpayPaymentId}`
            : `TXN_${ret._id}`;
        }
        if (!ret.date && ret.createdAt) {
          const d = new Date(ret.paidAt || ret.createdAt);
          ret.date = d.toISOString().split('T')[0];
          ret.time = d.toTimeString().split(' ')[0];
        }
        return ret;
      },
    },
  },
);

export default mongoose.models.Payment || mongoose.model<IPayment>('Payment', paymentSchema);
