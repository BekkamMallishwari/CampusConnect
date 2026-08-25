import mongoose, { Document, Schema } from 'mongoose';
import { IUser } from './User';

export type PaymentStatus =
  | 'PENDING'
  | 'SUCCESS'
  | 'FAILED'
  | 'REFUNDED'
  | 'CANCELLED'
  | 'Pending'
  | 'Completed'
  | 'Failed';

export type TransactionType = 'PAYMENT' | 'REWARD' | 'REFUND' | 'ESCROW';

export type ServiceType =
  | 'LOST_FOUND_REWARD'
  | 'EVENT_TICKET'
  | 'CAMPUS_SERVICE'
  | 'CANTEEN'
  | 'GENERAL_PAYMENT';

export type AIRiskLevel = 'low' | 'medium' | 'high';

export type AICategory =
  | 'successful_payment'
  | 'temporary_payment_failure'
  | 'unusual_transaction'
  | 'high_risk_anomaly'
  | 'potential_fraud'
  | 'system_error';

export type AIRecommendation =
  | 'none'
  | 'retry_payment'
  | 'review_transaction'
  | 'contact_support'
  | 'auto_refund';

export type RecoveryStatus = 'none' | 'unrecovered' | 'in_recovery' | 'recovered';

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
  serviceType: ServiceType;
  purpose: string;
  date?: string;
  time?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  paymentMethod?: string;
  failureReason?: string;
  rewardId?: mongoose.Types.ObjectId;
  lostUserId?: mongoose.Types.ObjectId | IUser;
  foundUserId?: mongoose.Types.ObjectId | IUser;
  receiptUrl?: string;
  paidAt?: Date;
  payer?: mongoose.Types.ObjectId | IUser;
  receiver?: mongoose.Types.ObjectId | IUser;
  transactionReference?: string;

  // ─── AI Finance Intelligence & Anomaly Detection ───────────────────────────
  aiAnalyzed: boolean;
  aiRiskScore: number;
  aiRiskLevel: AIRiskLevel;
  aiCategory: AICategory;
  aiRecommendation: AIRecommendation;
  aiReason?: string;
  anomalyDetected: boolean;
  recoveryStatus: RecoveryStatus;
  recoveredByPaymentId?: mongoose.Types.ObjectId | IPayment;
  recoveredAt?: Date;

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
    serviceType: {
      type: String,
      enum: ['LOST_FOUND_REWARD', 'EVENT_TICKET', 'CAMPUS_SERVICE', 'CANTEEN', 'GENERAL_PAYMENT'],
      default: 'LOST_FOUND_REWARD',
      index: true,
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
    paymentMethod: { type: String, default: 'Razorpay UPI/Cards' },
    failureReason: { type: String },
    rewardId: { type: Schema.Types.ObjectId, ref: 'Reward' },
    lostUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    foundUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    receiptUrl: { type: String },
    paidAt: { type: Date },
    payer: { type: Schema.Types.ObjectId, ref: 'User' },
    receiver: { type: Schema.Types.ObjectId, ref: 'User' },
    transactionReference: { type: String },

    // ─── AI Finance Intelligence Fields ──────────────────────────────────────
    aiAnalyzed: { type: Boolean, default: false, index: true },
    aiRiskScore: { type: Number, default: 10, min: 0, max: 100 },
    aiRiskLevel: { type: String, enum: ['low', 'medium', 'high'], default: 'low', index: true },
    aiCategory: {
      type: String,
      enum: [
        'successful_payment',
        'temporary_payment_failure',
        'unusual_transaction',
        'high_risk_anomaly',
        'potential_fraud',
        'system_error',
      ],
      default: 'successful_payment',
    },
    aiRecommendation: {
      type: String,
      enum: ['none', 'retry_payment', 'review_transaction', 'contact_support', 'auto_refund'],
      default: 'none',
    },
    aiReason: { type: String },
    anomalyDetected: { type: Boolean, default: false, index: true },
    recoveryStatus: {
      type: String,
      enum: ['none', 'unrecovered', 'in_recovery', 'recovered'],
      default: 'none',
      index: true,
    },
    recoveredByPaymentId: { type: Schema.Types.ObjectId, ref: 'Payment' },
    recoveredAt: { type: Date },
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
