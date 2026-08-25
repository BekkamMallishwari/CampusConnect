import mongoose from 'mongoose';
import UserModel from '../models/User';
import NotificationModel from '../models/Notification';
import PaymentModel, { type IPayment } from '../models/Payment';
import { emitToUser } from './socketHub';
import { sendEmail } from './emailService';
import type { AITransactionAnalysisResult } from './aiFinanceAgentService';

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
 * Controlled Action Engine for Autonomous AI Finance Operations
 * All financial actions pass through validated, deterministic execution branches.
 */
export const executeFinanceActions = async (
  payment: IPayment,
  analysis: AITransactionAnalysisResult,
): Promise<void> => {
  const payerId = extractUserIdString(payment.user) || extractUserIdString(payment.userId) || extractUserIdString(payment.lostUserId);
  const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase();

  try {
    // ─── ACTION 1: NOTIFY STUDENT (Failure recovery assistance) ───────────────
    if (analysis.action === 'notify_student' && payerId && mongoose.Types.ObjectId.isValid(payerId)) {
      const notif = await NotificationModel.create({
        userId: new mongoose.Types.ObjectId(payerId),
        type: 'Payment',
        title: '⚡ Payment Incomplete — Easy Retry Available',
        message: `Your payment of ₹${payment.amount} for "${payment.purpose || 'Campus Service'}" was interrupted. AI Recommendation: Retry with UPI/Netbanking.`,
        relatedId: payment._id as mongoose.Types.ObjectId,
        relatedModel: 'Payment',
      });

      emitToUser(payerId, 'notification:new', notif);
      emitToUser(payerId, 'finance:recovery_prompt', {
        paymentId: payment._id.toString(),
        amount: payment.amount,
        recommendation: analysis.recommendation,
        reason: analysis.reason,
      });
    }

    // ─── ACTION 2: NOTIFY ADMIN (High-risk or Anomaly Detection Alert) ─────────
    if (analysis.action === 'notify_admin' || analysis.riskLevel === 'high') {
      const adminUsers = await UserModel.find({
        $or: [{ role: 'admin' }, { email: ownerEmail }],
      });

      for (const admin of adminUsers) {
        const adminNotif = await NotificationModel.create({
          userId: admin._id,
          type: 'Payment',
          title: `🚨 AI Finance Alert: ${analysis.category.replace(/_/g, ' ').toUpperCase()}`,
          message: `Transaction ${payment.transactionId || payment._id} flagged with risk score ${analysis.riskScore}/100. ${analysis.reason}`,
          relatedId: payment._id as mongoose.Types.ObjectId,
          relatedModel: 'Payment',
        });

        emitToUser(admin._id.toString(), 'notification:new', adminNotif);
        emitToUser(admin._id.toString(), 'finance:anomaly_alert', {
          paymentId: payment._id.toString(),
          transactionId: payment.transactionId,
          amount: payment.amount,
          riskScore: analysis.riskScore,
          riskLevel: analysis.riskLevel,
          category: analysis.category,
          reason: analysis.reason,
        });
      }

      // Send urgent email notification to project owner
      if (process.env.RESEND_API_KEY) {
        sendEmail({
          to: ownerEmail,
          subject: `🚨 [CampusConnect AI] High-Risk Transaction Alert (Risk ${analysis.riskScore}/100)`,
          html: `
            <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
              <h2 style="color: #ef4444;">AI Finance Agent Anomaly Alert</h2>
              <p>An anomalous campus transaction was detected and flagged for review.</p>
              <div style="background: #f1f5f9; padding: 15px; border-radius: 8px; margin: 15px 0;">
                <p><strong>Transaction ID:</strong> ${payment.transactionId || payment._id}</p>
                <p><strong>Amount:</strong> ₹${payment.amount} ${payment.currency || 'INR'}</p>
                <p><strong>Risk Score:</strong> <span style="color: #ef4444; font-weight: bold;">${analysis.riskScore}/100 (${analysis.riskLevel.toUpperCase()})</span></p>
                <p><strong>AI Category:</strong> ${analysis.category}</p>
                <p><strong>Reason:</strong> ${analysis.reason}</p>
              </div>
              <a href="${process.env.CLIENT_URL || 'https://campusconnect-app-eight.vercel.app'}/finance-ai" style="display:inline-block; padding:10px 18px; background:#2563eb; color:#fff; text-decoration:none; border-radius:6px; font-weight:bold;">Inspect in AI Finance Center</a>
            </div>
          `,
        }).catch((err: unknown) => console.warn('[ActionEngine] Admin email alert skipped/failed:', err));
      }
    }

    // ─── ACTION 3: BROADCAST LIVE METRICS UPDATE ───────────────────────────────
    // Real-time broadcast for connected finance dashboards
    if (payerId) {
      emitToUser(payerId, 'finance:ledger_updated', {
        paymentId: payment._id.toString(),
        status: payment.paymentStatus,
        riskLevel: analysis.riskLevel,
      });
    }
  } catch (error) {
    console.error('[FinanceActionEngine] Error executing finance actions:', error);
  }
};

/**
 * Mark a previously failed payment as recovered when user successfully completes a retry
 */
export const markPaymentRecovered = async (
  failedPaymentId: string | mongoose.Types.ObjectId,
  successfulPaymentId: string | mongoose.Types.ObjectId,
): Promise<boolean> => {
  try {
    const failedPayment = await PaymentModel.findById(failedPaymentId);
    if (!failedPayment) return false;

    failedPayment.recoveryStatus = 'recovered';
    failedPayment.recoveredByPaymentId = new mongoose.Types.ObjectId(successfulPaymentId.toString());
    failedPayment.recoveredAt = new Date();
    await failedPayment.save();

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
