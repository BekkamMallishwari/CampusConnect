import mongoose, { Document, Schema } from 'mongoose';

export type AuditEventType =
  | 'WEBHOOK_RECEIVED'
  | 'SIGNATURE_VERIFIED'
  | 'SIGNATURE_FAILED'
  | 'DUPLICATE_WEBHOOK_DROPPED'
  | 'PAYMENT_STATE_PERSISTED'
  | 'REVENUE_AT_RISK_DETECTED'
  | 'AI_DIAGNOSIS_GENERATED'
  | 'RECOVERY_RECOMMENDED'
  | 'HUMAN_APPROVAL_REQUESTED'
  | 'HUMAN_ACTION_APPROVED'
  | 'HUMAN_ACTION_REJECTED'
  | 'RECOVERY_ACTION_EXECUTED'
  | 'PAYMENT_RECOVERED'
  | 'STOPPING_RULE_TRIGGERED'
  | 'RECOVERY_ESCALATED'
  | 'RECOVERY_RETRY_INITIATED';

export type AuditActor = 'SYSTEM' | 'AI_AGENT' | 'HUMAN_ADMIN' | 'RAZORPAY_WEBHOOK' | 'STUDENT';

export interface IPaymentAudit extends Document {
  paymentId?: mongoose.Types.ObjectId;
  transactionId?: string;
  razorpayPaymentId?: string;
  razorpayOrderId?: string;
  webhookEventId?: string;
  eventType: AuditEventType;
  actor: AuditActor;
  actorName?: string;
  summary: string;
  details?: Record<string, any>;
  ipAddress?: string;
  createdAt: Date;
}

const paymentAuditSchema = new Schema<IPaymentAudit>(
  {
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment', index: true },
    transactionId: { type: String, index: true },
    razorpayPaymentId: { type: String, index: true },
    razorpayOrderId: { type: String, index: true },
    webhookEventId: { type: String, index: true },
    eventType: {
      type: String,
      required: true,
      index: true,
    },
    actor: {
      type: String,
      enum: ['SYSTEM', 'AI_AGENT', 'HUMAN_ADMIN', 'RAZORPAY_WEBHOOK', 'STUDENT'],
      default: 'SYSTEM',
    },
    actorName: { type: String },
    summary: { type: String, required: true },
    details: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

paymentAuditSchema.index({ createdAt: -1 });

export default mongoose.models.PaymentAudit || mongoose.model<IPaymentAudit>('PaymentAudit', paymentAuditSchema);
