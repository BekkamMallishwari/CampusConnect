import mongoose from 'mongoose';
import UserModel from '../models/User';
import NotificationModel from '../models/Notification';
import PaymentModel, { type IPayment } from '../models/Payment';
import PaymentAuditModel from '../models/PaymentAudit';
import { emitToUser } from './socketHub';
import { sendEmail, sendHumanApprovalRequiredEmail } from './emailService';
import type { AIDiagnosisResult } from './aiFinanceAgentService';

const extractUserIdString = (userRef: unknown): string | undefined => {
  if (!userRef) return undefined;
  if (typeof userRef === 'string') return userRef;
  if (userRef instanceof mongoose.Types.ObjectId) return userRef.toString();
  if (typeof userRef === 'object') {
    const withId = userRef as { _id?: { toString(): string } | string; id?: string };
    if (withId._id) return withId._id.toString();
    if (withId.id) return withId.id;
  }
  return undefined;
};

/**
 * Controlled Action Engine for Autonomous AI Finance & Revenue Recovery
 * All interventions pass through bounded execution rules, stopping rules, and safety boundaries.
 */
export const executeFinanceActions = async (
  payment: IPayment,
  diagnosis: AIDiagnosisResult,
): Promise<void> => {
  const payerId = extractUserIdString(payment.user) || extractUserIdString(payment.userId) || extractUserIdString(payment.lostUserId);
  const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase();

  try {
    // ─── STOPPING RULE 1: Maximum Recovery Attempts Exceeded ─────────────────
    const maxAttempts = payment.recoveryMaxAttempts || 3;
    const currentAttempts = payment.recoveryAttempts || 0;

    if (currentAttempts >= maxAttempts) {
      payment.recoveryStatus = 'STOPPED';
      payment.recoveryStopReason = `Maximum recovery attempts (${maxAttempts}) reached. Automated workflow halted to prevent user fatigue.`;
      await payment.save();

      await PaymentAuditModel.create({
        paymentId: payment._id,
        transactionId: payment.transactionId || `TXN_${payment._id}`,
        razorpayPaymentId: payment.razorpayPaymentId,
        razorpayOrderId: payment.razorpayOrderId,
        eventType: 'STOPPING_RULE_TRIGGERED',
        actor: 'SYSTEM',
        actorName: 'Recovery Safety Guard',
        summary: `Stopping rule enforced: ${payment.recoveryStopReason}`,
        details: { attempts: currentAttempts, maxAttempts, stopReason: payment.recoveryStopReason },
      });

      console.log(`[FinanceActionEngine] Stopping rule triggered for ${payment.transactionId}: Max attempts reached.`);
      return;
    }

    // ─── STOPPING RULE 2: Already Recovered or Settled ──────────────────────
    if (payment.paymentStatus === 'SUCCESS' || payment.recoveryStatus === 'RECOVERED' || payment.recoveryStatus === 'recovered') {
      return;
    }

    // ─── HUMAN APPROVAL GATE: Sensitive Actions or Elevated Anomaly Score ─────
    if (diagnosis.requiresHumanApproval || diagnosis.riskScore >= 85) {
      payment.recoveryStatus = 'APPROVAL_REQUIRED';
      payment.requiresHumanApproval = true;
      payment.approvalStatus = 'PENDING';
      await payment.save();

      // Deduplicate notifications so they only fire once when entering APPROVAL_REQUIRED
      const existingApprovalReq = await PaymentAuditModel.findOne({
        paymentId: payment._id,
        eventType: 'HUMAN_APPROVAL_REQUESTED',
      });

      if (!existingApprovalReq) {
        await PaymentAuditModel.create({
          paymentId: payment._id,
          transactionId: payment.transactionId || `TXN_${payment._id}`,
          razorpayPaymentId: payment.razorpayPaymentId,
          razorpayOrderId: payment.razorpayOrderId,
          eventType: 'HUMAN_APPROVAL_REQUESTED',
          actor: 'AI_AGENT',
          actorName: 'Autonomous Policy Enforcer',
          summary: `Action "${diagnosis.recommendedAction}" requires human approval due to risk score ${diagnosis.riskScore}/100.`,
          details: { diagnosis: diagnosis.diagnosis, riskScore: diagnosis.riskScore, action: diagnosis.recommendedAction },
        });

        const adminUsers = await UserModel.find({ $or: [{ role: 'admin' }, { email: ownerEmail }] });
        for (const admin of adminUsers) {
          const notif = await NotificationModel.create({
            userId: admin._id,
            type: 'Payment',
            title: 'Human Approval Required',
            message: `An AI Revenue Recovery action requires your manual review for ₹${payment.amount} (Ref: ${payment.transactionId || payment._id}).`,
            relatedId: payment._id as mongoose.Types.ObjectId,
            relatedModel: 'Payment',
          });
          emitToUser(admin._id.toString(), 'notification:new', notif);

          if (admin.email) {
            try {
              await sendHumanApprovalRequiredEmail({
                recipientEmail: admin.email,
                adminName: admin.name || 'Admin',
                transactionRef: (payment.transactionId || payment._id).toString(),
                amount: payment.amount,
                diagnosis: diagnosis.diagnosis,
                recommendedAction: diagnosis.recommendedAction,
                riskScore: diagnosis.riskScore,
                riskReason: diagnosis.explanation,
                currentStatus: 'APPROVAL_REQUIRED',
              });
            } catch (err) {
              console.error(`[FinanceActionEngine] Email alert error for admin ${admin.email}:`, err);
            }
          }
        }
      }
      return;
    }

    // ─── BOUNDED ACTION: Student Retry & Alternate Method Guidance ───────────
    if (
      (diagnosis.recommendedAction === 'retry_recommendation' ||
        diagnosis.recommendedAction === 'alternate_payment_method' ||
        diagnosis.recommendedAction === 'customer_notification') &&
      payerId &&
      mongoose.Types.ObjectId.isValid(payerId)
    ) {
      payment.recoveryStatus = 'RECOVERY_ACTIVE';
      payment.recoveryStartedAt = payment.recoveryStartedAt || new Date();
      payment.recoveryAttempts = (payment.recoveryAttempts || 0) + 1;
      await payment.save();

      const notifTitle =
        diagnosis.recommendedAction === 'alternate_payment_method'
          ? '⚡ Alternate Payment Method Recommended'
          : '⚡ Payment Recovery — Easy 1-Click Retry';

      const notifMessage =
        diagnosis.recommendedAction === 'alternate_payment_method'
          ? `Your payment of ₹${payment.amount} dropped. AI Recommendation: Switch to UPI or Netbanking to complete instantly.`
          : `Your payment of ₹${payment.amount} was interrupted. Tap here to retry safely.`;

      const notif = await NotificationModel.create({
        userId: new mongoose.Types.ObjectId(payerId),
        type: 'Payment',
        title: notifTitle,
        message: notifMessage,
        relatedId: payment._id as mongoose.Types.ObjectId,
        relatedModel: 'Payment',
      });

      emitToUser(payerId, 'notification:new', notif);
      emitToUser(payerId, 'finance:recovery_prompt', {
        paymentId: payment._id.toString(),
        amount: payment.amount,
        action: diagnosis.recommendedAction,
        explanation: diagnosis.explanation,
        stopCondition: diagnosis.stopCondition,
      });

      await PaymentAuditModel.create({
        paymentId: payment._id,
        transactionId: payment.transactionId || `TXN_${payment._id}`,
        razorpayPaymentId: payment.razorpayPaymentId,
        razorpayOrderId: payment.razorpayOrderId,
        eventType: 'RECOVERY_ACTION_EXECUTED',
        actor: 'AI_AGENT',
        actorName: 'CampusConnect AI Revenue Engine',
        summary: `Executed bounded recovery: ${diagnosis.recommendedAction} (Attempt ${payment.recoveryAttempts}/${maxAttempts})`,
        details: { action: diagnosis.recommendedAction, attempt: payment.recoveryAttempts, maxAttempts },
      });
    }

    // ─── BOUNDED ACTION: Admin Alert & Anomaly Flag ───────────────────────────
    if (diagnosis.riskLevel === 'high' || diagnosis.recommendedAction === 'manual_review') {
      const adminUsers = await UserModel.find({ $or: [{ role: 'admin' }, { email: ownerEmail }] });
      for (const admin of adminUsers) {
        emitToUser(admin._id.toString(), 'finance:anomaly_alert', {
          paymentId: payment._id.toString(),
          transactionId: payment.transactionId,
          amount: payment.amount,
          riskScore: diagnosis.riskScore,
          riskLevel: diagnosis.riskLevel,
          failureCategory: diagnosis.failureCategory,
          explanation: diagnosis.explanation,
        });
      }
    }

    // Broadcast ledger update
    if (payerId) {
      emitToUser(payerId, 'finance:ledger_updated', {
        paymentId: payment._id.toString(),
        status: payment.paymentStatus,
        recoveryStatus: payment.recoveryStatus,
      });
    }
  } catch (error) {
    console.error('[FinanceActionEngine] Error executing finance actions:', error);
  }
};

/**
 * Human Approval: Admin approves a sensitive recovery action
 */
export const approveRecoveryAction = async (
  paymentId: string | mongoose.Types.ObjectId,
  adminUserId: string | mongoose.Types.ObjectId,
  adminName?: string,
): Promise<{ success: boolean; message: string; payment?: IPayment }> => {
  try {
    const payment = await PaymentModel.findById(paymentId);
    if (!payment) return { success: false, message: 'Payment record not found' };

    payment.approvalStatus = 'APPROVED';
    payment.approvedBy = new mongoose.Types.ObjectId(adminUserId.toString());
    payment.approvedAt = new Date();
    payment.requiresHumanApproval = false;
    payment.recoveryStatus = 'RECOVERY_ACTIVE';
    payment.recoveryAttempts = (payment.recoveryAttempts || 0) + 1;
    await payment.save();

    await PaymentAuditModel.create({
      paymentId: payment._id,
      transactionId: payment.transactionId || `TXN_${payment._id}`,
      razorpayPaymentId: payment.razorpayPaymentId,
      razorpayOrderId: payment.razorpayOrderId,
      eventType: 'HUMAN_ACTION_APPROVED',
      actor: 'HUMAN_ADMIN',
      actorName: adminName || 'Campus Finance Officer',
      summary: `Human admin approved recovery intervention for ₹${payment.amount}. Action dispatched.`,
      details: { adminUserId: adminUserId.toString(), action: payment.recoveryAction },
    });

    const payerId = extractUserIdString(payment.user) || extractUserIdString(payment.userId) || extractUserIdString(payment.lostUserId);
    if (payerId && mongoose.Types.ObjectId.isValid(payerId)) {
      const notif = await NotificationModel.create({
        userId: new mongoose.Types.ObjectId(payerId),
        type: 'Payment',
        title: '⚡ Verified Payment Recovery Available',
        message: `Your payment of ₹${payment.amount} has been approved for retry. Tap here to settle.`,
        relatedId: payment._id as mongoose.Types.ObjectId,
        relatedModel: 'Payment',
      });
      emitToUser(payerId, 'notification:new', notif);
      emitToUser(payerId, 'finance:recovery_prompt', {
        paymentId: payment._id.toString(),
        amount: payment.amount,
        approved: true,
      });
    }

    return { success: true, message: 'Recovery action approved and dispatched.', payment };
  } catch (error) {
    console.error('[FinanceActionEngine] Error approving recovery action:', error);
    return { success: false, message: 'Failed to approve recovery action' };
  }
};

/**
 * Human Rejection: Admin rejects/stops a recovery action
 */
export const rejectRecoveryAction = async (
  paymentId: string | mongoose.Types.ObjectId,
  adminUserId: string | mongoose.Types.ObjectId,
  reason?: string,
  adminName?: string,
): Promise<{ success: boolean; message: string; payment?: IPayment }> => {
  try {
    const payment = await PaymentModel.findById(paymentId);
    if (!payment) return { success: false, message: 'Payment record not found' };

    payment.approvalStatus = 'REJECTED';
    payment.approvedBy = new mongoose.Types.ObjectId(adminUserId.toString());
    payment.approvedAt = new Date();
    payment.rejectedReason = reason || 'Administrative decision to stop recovery pursuit.';
    payment.recoveryStatus = 'STOPPED';
    payment.recoveryStopReason = payment.rejectedReason;
    await payment.save();

    await PaymentAuditModel.create({
      paymentId: payment._id,
      transactionId: payment.transactionId || `TXN_${payment._id}`,
      razorpayPaymentId: payment.razorpayPaymentId,
      razorpayOrderId: payment.razorpayOrderId,
      eventType: 'HUMAN_ACTION_REJECTED',
      actor: 'HUMAN_ADMIN',
      actorName: adminName || 'Campus Finance Officer',
      summary: `Recovery rejected by human admin. Reason: ${payment.rejectedReason}`,
      details: { adminUserId: adminUserId.toString(), reason: payment.rejectedReason },
    });

    await PaymentAuditModel.create({
      paymentId: payment._id,
      transactionId: payment.transactionId || `TXN_${payment._id}`,
      razorpayPaymentId: payment.razorpayPaymentId,
      razorpayOrderId: payment.razorpayOrderId,
      eventType: 'STOPPING_RULE_TRIGGERED',
      actor: 'HUMAN_ADMIN',
      actorName: adminName || 'Campus Finance Officer',
      summary: `Stopping rule enforced: ${payment.recoveryStopReason}`,
      details: { stopReason: payment.recoveryStopReason },
    });

    return { success: true, message: 'Recovery action rejected and stopped.', payment };
  } catch (error) {
    console.error('[FinanceActionEngine] Error rejecting recovery action:', error);
    return { success: false, message: 'Failed to reject recovery action' };
  }
};

/**
 * Mark a previously failed payment as recovered when user completes a retry
 */
export const markPaymentRecovered = async (
  failedPaymentId: string | mongoose.Types.ObjectId,
  successfulPaymentId: string | mongoose.Types.ObjectId,
): Promise<boolean> => {
  try {
    const failedPayment = await PaymentModel.findById(failedPaymentId);
    if (!failedPayment) return false;

    failedPayment.recoveryStatus = 'RECOVERED';
    failedPayment.recoveredByPaymentId = new mongoose.Types.ObjectId(successfulPaymentId.toString());
    failedPayment.recoveredAt = new Date();
    failedPayment.recoveredAmount = failedPayment.amount;
    failedPayment.recoveryCompletedAt = new Date();
    failedPayment.recoveryStopReason = 'Payment successfully settled via recovery workflow. Stopping further actions.';
    await failedPayment.save();

    // Log Recovery to Audit Trail
    await PaymentAuditModel.create({
      paymentId: failedPayment._id,
      transactionId: failedPayment.transactionId || `TXN_${failedPayment._id}`,
      razorpayPaymentId: failedPayment.razorpayPaymentId,
      razorpayOrderId: failedPayment.razorpayOrderId,
      eventType: 'PAYMENT_RECOVERED',
      actor: 'SYSTEM',
      actorName: 'CampusConnect AI Revenue Engine',
      summary: `₹${failedPayment.amount} successfully recovered by retry transaction ${successfulPaymentId}.`,
      details: {
        recoveredAmount: failedPayment.amount,
        recoveryPaymentId: successfulPaymentId.toString(),
      },
    });

    await PaymentAuditModel.create({
      paymentId: failedPayment._id,
      transactionId: failedPayment.transactionId || `TXN_${failedPayment._id}`,
      razorpayPaymentId: failedPayment.razorpayPaymentId,
      razorpayOrderId: failedPayment.razorpayOrderId,
      eventType: 'STOPPING_RULE_TRIGGERED',
      actor: 'SYSTEM',
      actorName: 'Recovery Safety Guard',
      summary: `Stopping rule enforced: ${failedPayment.recoveryStopReason}`,
      details: { stopReason: failedPayment.recoveryStopReason },
    });

    console.log(`[FinanceActionEngine] Successfully marked payment ${failedPaymentId} as RECOVERED by ${successfulPaymentId}.`);

    const payerId = extractUserIdString(failedPayment.user) || extractUserIdString(failedPayment.userId) || extractUserIdString(failedPayment.lostUserId);
    if (payerId && mongoose.Types.ObjectId.isValid(payerId)) {
      const recoveryNotif = await NotificationModel.create({
        userId: new mongoose.Types.ObjectId(payerId),
        type: 'Payment',
        title: '🎉 Payment Recovered & Settled!',
        message: `Your reward payment of ₹${failedPayment.amount} has been successfully settled via instant recovery.`,
        relatedId: new mongoose.Types.ObjectId(successfulPaymentId.toString()),
        relatedModel: 'Payment',
      });

      emitToUser(payerId, 'notification:new', recoveryNotif);
      emitToUser(payerId, 'finance:recovery_completed', {
        failedPaymentId: failedPaymentId.toString(),
        successfulPaymentId: successfulPaymentId.toString(),
        amount: failedPayment.amount,
      });
    }

    return true;
  } catch (error) {
    console.error('[FinanceActionEngine] Error marking payment recovered:', error);
    return false;
  }
};
