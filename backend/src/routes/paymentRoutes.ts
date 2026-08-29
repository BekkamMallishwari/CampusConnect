import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import { getRazorpayInstance } from '../config/razorpay';
import PaymentModel, { type IPayment } from '../models/Payment';
import PaymentAuditModel from '../models/PaymentAudit';
import RewardModel from '../models/Reward';
import MatchModel, { type IMatch } from '../models/Match';
import LostItemModel from '../models/LostItem';
import NotificationModel from '../models/Notification';
import ChatModel from '../models/Chat';
import UserModel from '../models/User';
import { requireAuth, AuthRequest } from '../middleware/authMiddleware';
import { emitToUser } from '../services/socketHub';
import { sendSms } from '../services/smsService';
import { sendRewardReceivedEmail, sendOwnerPaymentNotificationEmail } from '../services/emailService';
import { analyzeTransaction } from '../services/aiFinanceAgentService';
import { markPaymentRecovered, approveRecoveryAction, rejectRecoveryAction } from '../services/financeActionEngine';

const router = Router();

type PaymentDoc = IPayment;
type MatchDoc = IMatch;

const getIdString = (value: unknown): string | undefined => {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    const withId = value as { _id?: { toString(): string }; toString?: () => string };
    if (withId._id?.toString) return withId._id.toString();
    if (withId.toString) return withId.toString();
  }
  return undefined;
};

const ensurePaymentChat = async (match: MatchDoc) => {
  let chat = await ChatModel.findOne({ matchId: match._id });
  if (!chat) {
    chat = await ChatModel.create({
      kind: 'match',
      matchId: match._id,
      participants: [match.lostUserId, match.foundUserId],
      status: 'active',
      isClosed: false,
    });
  }
  return chat;
};

const notifyPaymentFailure = async (payment: PaymentDoc | null) => {
  if (!payment?.matchId) return;

  const failedMatch = await MatchModel.findById(payment.matchId);
  if (!failedMatch) return;

  emitToUser(failedMatch.lostUserId.toString(), 'payment:failed', { matchId: failedMatch._id.toString() });
  emitToUser(failedMatch.foundUserId.toString(), 'payment:failed', { matchId: failedMatch._id.toString() });
};

const finalizePaymentSuccess = async ({
  payment,
  match,
  razorpayPaymentId,
  previousPaymentId,
}: {
  payment: PaymentDoc;
  match: MatchDoc;
  razorpayPaymentId: string;
  previousPaymentId?: string;
}) => {
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const timeStr = now.toTimeString().split(' ')[0];

  const [lostUser, foundUser, lostItem] = await Promise.all([
    UserModel.findById(match.lostUserId),
    UserModel.findById(match.foundUserId),
    LostItemModel.findById(match.lostItemId),
  ]);

  payment.razorpayPaymentId = razorpayPaymentId;
  payment.razorpaySignature = payment.razorpaySignature || '';
  payment.transactionId = payment.transactionId || `TXN_${razorpayPaymentId}`;
  payment.userName = lostUser?.name || 'Item Owner';
  payment.userEmail = lostUser?.email || '';
  payment.receiverName = foundUser?.name || 'Item Finder';
  payment.receiverEmail = foundUser?.email || '';
  payment.type = 'PAYMENT';
  payment.serviceType = 'LOST_FOUND_REWARD';
  payment.purpose = lostItem?.itemName ? `Reward payment for "${lostItem.itemName}"` : 'CampusConnect Reward Payment';
  payment.date = dateStr;
  payment.time = timeStr;
  payment.paymentStatus = 'SUCCESS';
  payment.status = 'Completed';
  payment.paidAt = now;
  payment.receiptUrl = `/payments/receipt/${payment._id}`;
  payment.revenueAtRisk = 0;
  await payment.save();

  // If this payment was a recovery retry for an earlier failed transaction
  if (previousPaymentId) {
    await markPaymentRecovered(previousPaymentId, payment._id.toString());
  }

  match.matchStatus = 'PAYMENT_COMPLETED';
  match.contactShared = true;
  match.rewardStatus = 'Paid';
  match.rewardPaid = true;
  match.paymentStatus = 'PAID';
  match.paymentId = payment._id as any;
  match.transactionId = payment.transactionId;
  match.paidAt = now;
  await match.save();

  const reward = await RewardModel.findOne({ matchId: match._id });
  if (reward) {
    reward.status = 'Paid';
    reward.finalAmount = payment.amount;
    await reward.save();
  }

  await ensurePaymentChat(match);

  const notifications = await NotificationModel.create([
    {
      userId: match.lostUserId,
      type: 'Payment',
      title: '💳 Payment Successful!',
      message: `Reward payment of ₹${payment.amount} completed [${payment.transactionId}]. The item can now be returned.`,
      relatedId: match._id,
      relatedModel: 'Match',
    },
    {
      userId: match.foundUserId,
      type: 'Payment',
      title: '🎉 Reward Received!',
      message: `Reward of ₹${payment.amount} received [${payment.transactionId}]. Please hand over the item to the owner.`,
      relatedId: match._id,
      relatedModel: 'Match',
    },
  ]);

  const ownerUserId = match.lostUserId.toString();
  const finderUserId = match.foundUserId.toString();

  emitToUser(ownerUserId, 'payment:success', {
    matchId: match._id.toString(),
    amount: payment.amount,
    paymentId: payment._id?.toString(),
    transactionId: payment.transactionId,
  });
  emitToUser(finderUserId, 'payment:success', {
    matchId: match._id.toString(),
    amount: payment.amount,
    paymentId: payment._id?.toString(),
    transactionId: payment.transactionId,
  });
  emitToUser(finderUserId, 'match:updated', { matchId: match._id.toString() });
  emitToUser(ownerUserId, 'match:updated', { matchId: match._id.toString() });

  if (notifications[0]) emitToUser(ownerUserId, 'notification:new', notifications[0]);
  if (notifications[1]) emitToUser(finderUserId, 'notification:new', notifications[1]);

  // Log Successful Payment Audit
  await PaymentAuditModel.create({
    paymentId: payment._id,
    transactionId: payment.transactionId,
    razorpayPaymentId: payment.razorpayPaymentId,
    razorpayOrderId: payment.razorpayOrderId,
    eventType: 'PAYMENT_STATE_PERSISTED',
    actor: 'SYSTEM',
    actorName: 'Payment Settlement Gateway',
    summary: `Payment ₹${payment.amount} successfully settled and verified.`,
    details: { amount: payment.amount, previousPaymentId },
  });

  // Trigger Autonomous AI Finance Agent for risk analysis & intelligence profiling
  analyzeTransaction(payment._id).catch((err) =>
    console.error('[PaymentRoutes] Autonomous AI Finance Agent error:', err),
  );

  // Project Owner email notification
  sendOwnerPaymentNotificationEmail({
    userName: payment.userName || 'Item Owner',
    userEmail: payment.userEmail || '',
    amount: payment.amount,
    currency: payment.currency || 'INR',
    transactionId: payment.transactionId || `TXN_${payment._id}`,
    razorpayPaymentId: payment.razorpayPaymentId,
    date: payment.date || dateStr,
    time: payment.time || timeStr,
    purpose: payment.purpose || 'CampusConnect Reward Payment',
    status: 'SUCCESS',
  }).catch((err) => console.error('[PaymentRoutes] Owner payment notification email error:', err));

  if (lostUser?.phone) {
    sendSms({ to: lostUser.phone, message: `Payment of ₹${payment.amount} completed successfully. Txn ID: ${payment.transactionId}` }).catch(() => {});
  }
  if (foundUser?.phone) {
    sendSms({ to: foundUser.phone, message: `Reward payment of ₹${payment.amount} received! Txn ID: ${payment.transactionId}` }).catch(() => {});
  }
  if (foundUser?.email) {
    const itemName = lostItem?.itemName || 'your found item';
    sendRewardReceivedEmail(foundUser.email, foundUser.name, payment.amount || 0, itemName).catch((error: unknown) => {
      console.warn('[PaymentRoutes] sendRewardReceivedEmail failed:', error);
    });
  }
};

router.post('/create-order', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { matchId, serviceType = 'LOST_FOUND_REWARD', previousPaymentId } = req.body;

    if (!req.user?.userId) {
      res.status(401).json({ success: false, message: 'User not authenticated' });
      return;
    }

    if (!matchId) {
      res.status(400).json({ success: false, message: 'matchId is required' });
      return;
    }

    const match = await MatchModel.findById(matchId);
    if (!match) {
      res.status(404).json({ success: false, message: 'Match not found' });
      return;
    }

    if (match.lostUserId.toString() !== req.user.userId) {
      res.status(403).json({ success: false, message: 'Only the item owner can make the reward payment' });
      return;
    }

    if (match.rewardStatus !== 'Accepted') {
      res.status(400).json({
        success: false,
        message: 'Reward must be accepted by the finder before initiating payment.',
      });
      return;
    }

    const allowedStatuses: MatchDoc['matchStatus'][] = ['CONFIRMED', 'Confirmed', 'Verified', 'PENDING_PAYMENT'];
    if (!allowedStatuses.includes(match.matchStatus)) {
      res.status(400).json({
        success: false,
        message: 'Payment cannot be created until the match is confirmed/verified.',
      });
      return;
    }

    const finalAmount = Number(match.rewardAmount);
    if (!finalAmount || Number.isNaN(finalAmount) || finalAmount <= 0) {
      res.status(400).json({ success: false, message: 'No valid reward amount is set for this match.' });
      return;
    }

    const [lostUser, foundUser, lostItem] = await Promise.all([
      UserModel.findById(match.lostUserId),
      UserModel.findById(match.foundUserId),
      LostItemModel.findById(match.lostItemId),
    ]);

    const existingPayment = await PaymentModel.findOne({
      matchId: match._id,
      paymentStatus: 'PENDING',
      razorpayOrderId: { $exists: true, $ne: null },
    });

    if (existingPayment?.razorpayOrderId) {
      const rKeyId = process.env.RAZORPAY_KEY_ID;
      if (!rKeyId) {
        res.status(500).json({ success: false, message: 'Razorpay keys are not configured on server' });
        return;
      }

      res.json({
        success: true,
        orderId: existingPayment.razorpayOrderId,
        amount: Math.round(finalAmount * 100),
        currency: 'INR',
        keyId: rKeyId,
        paymentId: existingPayment._id,
      });
      return;
    }

    const rKeyId = process.env.RAZORPAY_KEY_ID;
    const rKeySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!rKeyId || !rKeySecret) {
      res.status(500).json({ success: false, message: 'Razorpay keys are not configured on server' });
      return;
    }

    const razorpay = getRazorpayInstance();
    const orderReceipt = `rcpt_${match._id.toString().slice(-8)}_${Math.floor(Date.now() / 1000)}`;
    const order = await razorpay.orders.create({
      amount: Math.round(finalAmount * 100),
      currency: 'INR',
      receipt: orderReceipt,
      notes: {
        matchId: match._id.toString(),
        userId: req.user.userId,
        finderId: match.foundUserId.toString(),
        serviceType,
        previousPaymentId: previousPaymentId || '',
      },
    });

    const now = new Date();
    const payment = await PaymentModel.create({
      user: match.lostUserId,
      userId: match.lostUserId,
      userName: lostUser?.name || 'Item Owner',
      userEmail: lostUser?.email || '',
      finderId: match.foundUserId,
      receiverName: foundUser?.name || 'Item Finder',
      receiverEmail: foundUser?.email || '',
      matchId: match._id,
      item: match.lostItemId,
      itemModel: 'LostItem',
      amount: finalAmount,
      currency: 'INR',
      razorpayOrderId: order.id,
      paymentStatus: 'PENDING',
      status: 'Pending',
      type: 'PAYMENT',
      serviceType: serviceType || 'LOST_FOUND_REWARD',
      purpose: lostItem?.itemName ? `Reward payment for "${lostItem.itemName}"` : 'CampusConnect Reward Payment',
      date: now.toISOString().split('T')[0],
      time: now.toTimeString().split(' ')[0],
      lostUserId: match.lostUserId,
      foundUserId: match.foundUserId,
    });

    const ownerUserId = match.lostUserId.toString();
    const finderUserId = match.foundUserId.toString();
    emitToUser(ownerUserId, 'payment:initiated', { matchId: match._id.toString(), amount: finalAmount });
    emitToUser(finderUserId, 'payment:initiated', { matchId: match._id.toString(), amount: finalAmount });

    res.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: rKeyId,
      paymentId: payment._id,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to create Razorpay order',
    });
  }
});

const handleVerifyPayment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, matchId, paymentId, previousPaymentId } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      res.status(400).json({
        success: false,
        message: 'Missing required Razorpay payment verification fields (order_id, payment_id, signature)',
      });
      return;
    }

    let payment: PaymentDoc | null = await PaymentModel.findOne({ razorpayOrderId: razorpay_order_id });
    if (!payment && paymentId) {
      payment = await PaymentModel.findById(paymentId);
    }

    if (payment && (payment.paymentStatus === 'SUCCESS' || payment.status === 'Completed')) {
      const existingMatch = payment.matchId ? await MatchModel.findById(payment.matchId) : null;
      res.json({
        success: true,
        message: 'Payment already completed successfully.',
        payment,
        match: existingMatch,
      });
      return;
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
      res.status(500).json({ success: false, message: 'Razorpay secret key is not configured on server.' });
      return;
    }

    const generatedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (generatedSignature !== razorpay_signature) {
      if (payment) {
        payment.paymentStatus = 'FAILED';
        payment.status = 'Failed';
        payment.failureReason = 'Cryptographic signature mismatch during verification';
        payment.failureCode = 'SIGNATURE_MISMATCH';
        payment.revenueAtRisk = payment.amount;
        payment.recoveryStatus = 'APPROVAL_REQUIRED';
        payment.requiresHumanApproval = true;
        await payment.save();

        await PaymentAuditModel.create({
          paymentId: payment._id,
          transactionId: payment.transactionId,
          razorpayPaymentId: razorpay_payment_id,
          razorpayOrderId: razorpay_order_id,
          eventType: 'SIGNATURE_FAILED',
          actor: 'SYSTEM',
          actorName: 'Razorpay HMAC Guard',
          summary: 'Cryptographic signature verification failed for client submission.',
          details: { receivedSignature: razorpay_signature },
        });

        // Trigger AI failure analysis
        analyzeTransaction(payment._id).catch((err) => console.error('[AI] Analysis error on failed signature:', err));
      }
      await notifyPaymentFailure(payment);
      res.status(400).json({ success: false, message: 'Invalid payment signature. Verification failed.' });
      return;
    }

    if (!payment) {
      res.status(404).json({ success: false, message: 'Payment record not found.' });
      return;
    }

    const targetMatchId = matchId || payment.matchId;
    if (!targetMatchId) {
      res.status(400).json({ success: false, message: 'Match reference is missing for this payment.' });
      return;
    }

    const match = await MatchModel.findById(targetMatchId);
    if (!match) {
      res.status(404).json({ success: false, message: 'Match not found for payment verification.' });
      return;
    }

    if (req.user?.userId && match.lostUserId.toString() !== req.user.userId) {
      res.status(403).json({ success: false, message: 'Only the item owner can make the reward payment' });
      return;
    }

    await finalizePaymentSuccess({
      payment,
      match,
      razorpayPaymentId: razorpay_payment_id,
      previousPaymentId,
    });

    res.json({
      success: true,
      message: 'Payment verified and completed successfully.',
      payment,
      match,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Internal server error while verifying payment',
    });
  }
};

router.post('/verify-payment', requireAuth, handleVerifyPayment);
router.post('/verify', requireAuth, handleVerifyPayment);

// ─── RAZORPAY WEBHOOK PIPELINE (TRACK 03 REVENUE RECOVERY) ────────────────────
router.post('/webhook', async (req: Request, res: Response): Promise<void> => {
  const startTime = Date.now();
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
    const receivedSignature = req.headers['x-razorpay-signature'] as string;
    const webhookEventId = (req.headers['x-razorpay-event-id'] as string) || req.body?.event_id;

    // 1. Signature Verification
    if (webhookSecret) {
      if (!receivedSignature) {
        await PaymentAuditModel.create({
          eventType: 'SIGNATURE_FAILED',
          actor: 'RAZORPAY_WEBHOOK',
          actorName: 'Razorpay Webhook Handler',
          summary: 'Missing x-razorpay-signature header on incoming webhook request.',
        });
        res.status(400).json({ success: false, message: 'Missing x-razorpay-signature header' });
        return;
      }

      const rawBody = (req as any).rawBody || JSON.stringify(req.body);
      const shasum = crypto.createHmac('sha256', webhookSecret);
      shasum.update(rawBody);
      const digest = shasum.digest('hex');

      if (digest !== receivedSignature) {
        await PaymentAuditModel.create({
          eventType: 'SIGNATURE_FAILED',
          actor: 'RAZORPAY_WEBHOOK',
          actorName: 'Razorpay Webhook Handler',
          summary: 'HMAC signature mismatch on incoming webhook payload.',
          details: { receivedSignature },
        });
        res.status(400).json({ success: false, message: 'Invalid webhook signature' });
        return;
      }
    }

    const event = req.body?.event;
    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderEntity = req.body?.payload?.order?.entity;
    const refundEntity = req.body?.payload?.refund?.entity;
    const disputeEntity = req.body?.payload?.dispute?.entity;

    const orderId = paymentEntity?.order_id || orderEntity?.id;
    const paymentId = paymentEntity?.id || refundEntity?.payment_id;

    console.log(`[Razorpay Webhook] Verified event "${event}" [OrderId=${orderId || 'N/A'}, PaymentId=${paymentId || 'N/A'}]`);

    // 2. Idempotency & Deduplication Check
    if (webhookEventId) {
      const existingAudit = await PaymentAuditModel.findOne({ webhookEventId, eventType: 'WEBHOOK_RECEIVED' });
      if (existingAudit) {
        await PaymentAuditModel.create({
          webhookEventId,
          eventType: 'DUPLICATE_WEBHOOK_DROPPED',
          actor: 'RAZORPAY_WEBHOOK',
          actorName: 'Idempotency Guard',
          summary: `Duplicate webhook event dropped safely [${event}] (Event ID: ${webhookEventId})`,
        });
        res.status(200).json({ status: 'ok', deduplicated: true, event });
        return;
      }
    }

    // 3. Record Webhook Received Audit
    await PaymentAuditModel.create({
      razorpayPaymentId: paymentId,
      razorpayOrderId: orderId,
      webhookEventId,
      eventType: 'WEBHOOK_RECEIVED',
      actor: 'RAZORPAY_WEBHOOK',
      actorName: 'Razorpay Webhook Listener',
      summary: `Webhook event "${event}" verified and accepted (${Date.now() - startTime}ms processing time).`,
      details: { event, paymentId, orderId },
    });

    // 4. Locate target Payment record in MongoDB
    let payment = await PaymentModel.findOne({
      $or: [
        ...(orderId ? [{ razorpayOrderId: orderId }] : []),
        ...(paymentId ? [{ razorpayPaymentId: paymentId }] : []),
      ],
    });

    // ── 5. PROCESS EVENT TYPES ────────────────────────────────────────────────
    if (event === 'payment.captured' || event === 'order.paid') {
      if (payment) {
        const alreadySuccess = payment.paymentStatus === 'SUCCESS' || payment.status === 'Completed';
        if (!alreadySuccess) {
          payment.paymentStatus = 'SUCCESS';
          payment.status = 'Completed';
          if (paymentEntity?.id) payment.razorpayPaymentId = paymentEntity.id;
          payment.paidAt = payment.paidAt || new Date();
          payment.paymentMethod = paymentEntity?.method || payment.paymentMethod;
          payment.webhookVerified = true;
          payment.webhookEventId = webhookEventId;
          payment.revenueAtRisk = 0;
          await payment.save();

          await PaymentAuditModel.create({
            paymentId: payment._id,
            transactionId: payment.transactionId,
            razorpayPaymentId: payment.razorpayPaymentId,
            razorpayOrderId: payment.razorpayOrderId,
            eventType: 'PAYMENT_STATE_PERSISTED',
            actor: 'SYSTEM',
            summary: `Payment captured successfully via Razorpay webhook.`,
            details: { method: payment.paymentMethod },
          });

          // Trigger AI analysis asynchronously (payment will succeed even if AI is offline)
          analyzeTransaction(payment._id).catch((err) =>
            console.error('[Razorpay Webhook] AI analysis error on captured payment:', err),
          );
        }
      }
    } else if (event === 'payment.failed') {
      if (payment) {
        payment.paymentStatus = 'FAILED';
        payment.status = 'Failed';
        payment.failureReason =
          paymentEntity?.error_description ||
          paymentEntity?.error_reason ||
          'Bank gateway authorization failure';
        payment.failureCode = paymentEntity?.error_code || 'GATEWAY_DROP';
        payment.revenueAtRisk = payment.amount;
        payment.webhookVerified = true;
        payment.webhookEventId = webhookEventId;

        if (payment.recoveryStatus !== 'recovered' && payment.recoveryStatus !== 'RECOVERED') {
          payment.recoveryStatus = 'REVENUE_AT_RISK';
        }
        await payment.save();

        await PaymentAuditModel.create({
          paymentId: payment._id,
          transactionId: payment.transactionId,
          razorpayPaymentId: payment.razorpayPaymentId,
          razorpayOrderId: payment.razorpayOrderId,
          eventType: 'REVENUE_AT_RISK_DETECTED',
          actor: 'SYSTEM',
          summary: `Payment failure registered. ₹${payment.amount} detected as Revenue at Risk.`,
          details: {
            amount: payment.amount,
            failureReason: payment.failureReason,
            failureCode: payment.failureCode,
          },
        });

        // Trigger AI Diagnosis & Recovery Engine asynchronously
        analyzeTransaction(payment._id).catch((err) =>
          console.error('[Razorpay Webhook] AI diagnosis error on failed payment:', err),
        );
      }
    } else if (event === 'refund.created' || event === 'refund.processed') {
      if (payment) {
        payment.paymentStatus = 'REFUNDED';
        payment.status = 'Refunded';
        payment.type = 'REFUND';
        await payment.save();
      }
    } else if (event === 'payment.dispute.created') {
      if (payment) {
        payment.aiRiskLevel = 'high';
        payment.aiCategory = 'high_risk_anomaly';
        payment.anomalyDetected = true;
        payment.aiReason = `Payment dispute initiated: ${disputeEntity?.reason_code || 'Chargeback filed'}`;
        await payment.save();
      }
    }

    res.status(200).json({ status: 'ok', event, durationMs: Date.now() - startTime });
  } catch (error) {
    console.error('[Razorpay Webhook] Error processing webhook:', error);
    res.status(500).json({ success: false, message: 'Webhook processing error' });
  }
});

// ─── AI REVENUE RECOVERY ANALYTICS ENDPOINT ───────────────────────────────────
router.get('/ai/analytics', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const reqUser = await UserModel.findById(userId);
    const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase();
    const isOwnerOrAdmin = reqUser?.role === 'admin' || (reqUser?.email && reqUser.email.toLowerCase() === ownerEmail);

    const query: Record<string, any> = {};
    if (!isOwnerOrAdmin) {
      query.$or = [{ user: userId }, { userId }, { lostUserId: userId }, { finderId: userId }];
    }

    const allPayments = await PaymentModel.find(query);

    const successfulPayments = allPayments.filter(
      (p) => p.paymentStatus === 'SUCCESS' || p.status === 'Completed' || p.paymentStatus === 'Completed',
    );
    const failedPayments = allPayments.filter(
      (p) => p.paymentStatus === 'FAILED' || p.status === 'Failed' || p.paymentStatus === 'Failed',
    );

    const totalRevenue = successfulPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const failedAmount = failedPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

    const recoveredList = failedPayments.filter(
      (p) => p.recoveryStatus === 'RECOVERED' || p.recoveryStatus === 'recovered' || (p.recoveredAmount && p.recoveredAmount > 0),
    );
    const activeRecoveryList = failedPayments.filter(
      (p) =>
        p.recoveryStatus === 'REVENUE_AT_RISK' ||
        p.recoveryStatus === 'RECOVERY_ACTIVE' ||
        p.recoveryStatus === 'in_recovery' ||
        p.recoveryStatus === 'unrecovered',
    );
    const stoppedList = failedPayments.filter((p) => p.recoveryStatus === 'STOPPED');
    const escalatedList = failedPayments.filter((p) => p.recoveryStatus === 'ESCALATED' || p.recoveryStatus === 'APPROVAL_REQUIRED');

    const recoveredAmount = recoveredList.reduce((sum, p) => sum + (p.amount || 0), 0);
    const revenueAtRisk = activeRecoveryList.reduce((sum, p) => sum + (p.amount || 0), 0);
    const stoppedAmount = stoppedList.reduce((sum, p) => sum + (p.amount || 0), 0);

    const totalEligible = recoveredAmount + revenueAtRisk;
    const recoveryRate = totalEligible > 0 ? Math.round((recoveredAmount / totalEligible) * 100) : 0;

    const analyzed = allPayments.filter((p) => p.aiAnalyzed);
    const anomalies = allPayments.filter((p) => p.anomalyDetected);
    const highRisk = allPayments.filter((p) => p.aiRiskLevel === 'high');
    const mediumRisk = allPayments.filter((p) => p.aiRiskLevel === 'medium');
    const lowRisk = allPayments.filter((p) => p.aiRiskLevel === 'low' || !p.aiRiskLevel);

    const recentAuditCount = await PaymentAuditModel.countDocuments();
    const webhookCount = await PaymentAuditModel.countDocuments({ eventType: 'WEBHOOK_RECEIVED' });

    res.json({
      success: true,
      isOwnerOrAdmin: Boolean(isOwnerOrAdmin),
      analytics: {
        totalRevenue,
        totalTransactions: allPayments.length,
        successfulTransactions: successfulPayments.length,
        failedTransactions: failedPayments.length,
        failedAmount,
        revenueAtRisk,
        potentiallyRecoverableAmount: revenueAtRisk,
        recoveredAmount,
        recoveryRate,
        activeRecoveryCases: activeRecoveryList.length,
        stoppedCases: stoppedList.length,
        stoppedAmount,
        escalatedCases: escalatedList.length,
        transactionsAnalyzed: analyzed.length,
        anomaliesDetected: anomalies.length,
        highRiskTransactions: highRisk.length,
        webhookHealth: {
          totalWebhooks: webhookCount,
          totalAuditEvents: recentAuditCount,
          status: 'HEALTHY',
        },
        riskBreakdown: {
          low: lowRisk.length,
          medium: mediumRisk.length,
          high: highRisk.length,
        },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch AI Finance analytics' });
  }
});

// ─── AI REVENUE RECOVERY ACTIONS QUEUE ────────────────────────────────────────
router.get('/ai/recovery', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const reqUser = await UserModel.findById(userId);
    const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase();
    const isOwnerOrAdmin = reqUser?.role === 'admin' || (reqUser?.email && reqUser.email.toLowerCase() === ownerEmail);

    const query: Record<string, any> = {
      $or: [
        { paymentStatus: { $in: ['FAILED', 'Failed'] } },
        { recoveryStatus: { $in: ['REVENUE_AT_RISK', 'RECOVERY_ACTIVE', 'APPROVAL_REQUIRED', 'STOPPED', 'in_recovery', 'unrecovered'] } },
      ],
    };

    if (!isOwnerOrAdmin) {
      query.$and = [
        { $or: [{ user: userId }, { userId }, { lostUserId: userId }] },
      ];
    }

    const cases = await PaymentModel.find(query)
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('user', 'name email avatar')
      .populate('lostUserId', 'name email avatar')
      .populate('foundUserId', 'name email avatar');

    res.json({
      success: true,
      cases,
      isOwnerOrAdmin: Boolean(isOwnerOrAdmin),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch recovery actions queue' });
  }
});

// ─── HUMAN APPROVAL: APPROVE RECOVERY INTERVENTION ────────────────────────────
router.post('/ai/recovery/:id/approve', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const reqUser = await UserModel.findById(userId);
    const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase();
    const isOwnerOrAdmin = reqUser?.role === 'admin' || (reqUser?.email && reqUser.email.toLowerCase() === ownerEmail);

    if (!isOwnerOrAdmin) {
      res.status(403).json({ success: false, message: 'Only authorized administrators can approve sensitive recovery actions' });
      return;
    }

    const paymentId = String(req.params.id);
    const result = await approveRecoveryAction(paymentId, userId, reqUser?.name || 'Administrator');
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to approve recovery action' });
  }
});

// ─── HUMAN REJECTION: REJECT/STOP RECOVERY INTERVENTION ───────────────────────
router.post('/ai/recovery/:id/reject', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const reqUser = await UserModel.findById(userId);
    const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase();
    const isOwnerOrAdmin = reqUser?.role === 'admin' || (reqUser?.email && reqUser.email.toLowerCase() === ownerEmail);

    if (!isOwnerOrAdmin) {
      res.status(403).json({ success: false, message: 'Only authorized administrators can reject recovery actions' });
      return;
    }

    const paymentId = String(req.params.id);
    const { reason } = req.body;
    const result = await rejectRecoveryAction(paymentId, userId, reason, reqUser?.name || 'Administrator');
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to reject recovery action' });
  }
});

// ─── IMMUTABLE AUDIT TRAIL ENDPOINT ───────────────────────────────────────────
router.get('/ai/audit', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { paymentId, limit = '50' } = req.query;
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 50));

    const query: Record<string, any> = {};
    if (paymentId) query.paymentId = paymentId;

    const audits = await PaymentAuditModel.find(query)
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .populate('paymentId', 'transactionId amount currency paymentStatus');

    res.json({
      success: true,
      audits,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch payment audit trail' });
  }
});

// ─── WEBHOOK AUDIT STREAM ENDPOINT ────────────────────────────────────────────
router.get('/ai/webhooks', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const webhooks = await PaymentAuditModel.find({
      eventType: { $in: ['WEBHOOK_RECEIVED', 'SIGNATURE_VERIFIED', 'SIGNATURE_FAILED', 'DUPLICATE_WEBHOOK_DROPPED'] },
    })
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({
      success: true,
      webhooks,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch webhook stream' });
  }
});

// ─── BATCH RECOVERY ANALYSIS ──────────────────────────────────────────────────
router.post('/ai/batch-analysis', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const allPayments = await PaymentModel.find().sort({ createdAt: -1 }).limit(100);

    const totalCount = allPayments.length;
    const failedList = allPayments.filter((p) => p.paymentStatus === 'FAILED' || p.status === 'Failed');
    const successList = allPayments.filter((p) => p.paymentStatus === 'SUCCESS' || p.status === 'Completed');

    const totalFailedRevenue = failedList.reduce((sum, p) => sum + (p.amount || 0), 0);
    const recoveredList = failedList.filter(
      (p) => p.recoveryStatus === 'RECOVERED' || p.recoveryStatus === 'recovered' || (p.recoveredAmount && p.recoveredAmount > 0),
    );
    const activeList = failedList.filter(
      (p) => p.recoveryStatus === 'REVENUE_AT_RISK' || p.recoveryStatus === 'RECOVERY_ACTIVE' || p.recoveryStatus === 'in_recovery' || p.recoveryStatus === 'unrecovered',
    );
    const stoppedList = failedList.filter((p) => p.recoveryStatus === 'STOPPED');
    const escalatedList = failedList.filter((p) => p.recoveryStatus === 'ESCALATED' || p.recoveryStatus === 'APPROVAL_REQUIRED');

    const recoveredRevenue = recoveredList.reduce((sum, p) => sum + (p.amount || 0), 0);
    const activeRevenue = activeList.reduce((sum, p) => sum + (p.amount || 0), 0);
    const stoppedRevenue = stoppedList.reduce((sum, p) => sum + (p.amount || 0), 0);

    const eligibleAmount = recoveredRevenue + activeRevenue;
    const recoveryRate = eligibleAmount > 0 ? Math.round((recoveredRevenue / eligibleAmount) * 100) : 0;

    res.json({
      success: true,
      batchSummary: {
        totalEvaluated: totalCount,
        failedTransactions: failedList.length,
        successfulTransactions: successList.length,
        potentialRevenueAtRisk: totalFailedRevenue,
        eligibleRecoveryAmount: eligibleAmount,
        recoveredRevenue,
        activeRecoveryAmount: activeRevenue,
        stoppedRevenue,
        recoveryRatePercent: recoveryRate,
        stoppedCasesCount: stoppedList.length,
        escalatedCasesCount: escalatedList.length,
        honestLimitations: [
          `${stoppedList.length} cases halted by stopping rules (max attempts or user boundary)`,
          `${escalatedList.length} high-anomaly / security cases escalated to human review`,
          `${failedList.length - recoveredList.length - activeList.length - stoppedList.length - escalatedList.length} non-recoverable drops`,
        ],
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to run batch recovery analysis' });
  }
});

// ─── AI FINANCE COPILOT (DB-GROUNDED REVENUE Q&A) ──────────────────────────────
router.post('/ai/copilot', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { query } = req.body;
    if (!query || typeof query !== 'string') {
      res.status(400).json({ success: false, message: 'Query string is required' });
      return;
    }

    const q = query.toLowerCase();
    const allPayments = await PaymentModel.find();
    const failedPayments = allPayments.filter((p) => p.paymentStatus === 'FAILED' || p.status === 'Failed');
    const successPayments = allPayments.filter((p) => p.paymentStatus === 'SUCCESS' || p.status === 'Completed');

    const totalVolume = successPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const recoveredPayments = failedPayments.filter((p) => p.recoveryStatus === 'RECOVERED' || p.recoveryStatus === 'recovered');
    const recoveredTotal = recoveredPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const atRiskPayments = failedPayments.filter((p) => p.recoveryStatus === 'REVENUE_AT_RISK' || p.recoveryStatus === 'RECOVERY_ACTIVE' || p.recoveryStatus === 'in_recovery' || p.recoveryStatus === 'unrecovered');
    const atRiskTotal = atRiskPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const stoppedCount = failedPayments.filter((p) => p.recoveryStatus === 'STOPPED').length;

    let reply = '';
    let category = 'general';

    if (q.includes('at risk') || q.includes('revenue at risk') || q.includes('how much is at risk')) {
      reply = `Currently, there is ₹${atRiskTotal.toLocaleString('en-IN')} in revenue at risk across ${atRiskPayments.length} failed transaction(s) eligible for automated bounded recovery.`;
      category = 'revenue_at_risk';
    } else if (q.includes('recovered') || q.includes('how much was recovered') || q.includes('recovery rate')) {
      const rate = atRiskTotal + recoveredTotal > 0 ? Math.round((recoveredTotal / (atRiskTotal + recoveredTotal)) * 100) : 0;
      reply = `To date, ₹${recoveredTotal.toLocaleString('en-IN')} has been successfully recovered across ${recoveredPayments.length} case(s), achieving a ${rate}% recovery rate.`;
      category = 'recovery_rate';
    } else if (q.includes('why') && (q.includes('fail') || q.includes('failing'))) {
      const reasons: Record<string, number> = {};
      failedPayments.forEach((p) => {
        const r = p.failureReason || 'Gateway drop';
        reasons[r] = (reasons[r] || 0) + 1;
      });
      const topReason = Object.entries(reasons).sort((a, b) => b[1] - a[1])[0];
      reply = topReason
        ? `Primary failure cause: "${topReason[0]}" (${topReason[1]} occurrences). Common factors include bank gateway 3DS timeouts and card balance limits.`
        : 'No payment failures currently recorded in the database.';
      category = 'failure_diagnosis';
    } else if (q.includes('high priority') || q.includes('urgent') || q.includes('attention')) {
      const urgent = failedPayments.filter((p) => p.recoveryPriority === 'high' || p.recoveryPriority === 'critical' || p.requiresHumanApproval);
      reply = `There are ${urgent.length} high-priority case(s) requiring operational attention. Total exposure: ₹${urgent.reduce((s, p) => s + (p.amount || 0), 0).toLocaleString('en-IN')}.`;
      category = 'high_priority';
    } else if (q.includes('stop') || q.includes('stopping')) {
      reply = `${stoppedCount} case(s) have been halted by safety stopping rules (e.g. maximum 3 retry attempts reached or user boundary triggered) to prevent communication fatigue.`;
      category = 'stopping_rules';
    } else {
      reply = `CampusConnect AI Ledger summary: Total volume ₹${totalVolume.toLocaleString('en-IN')} across ${allPayments.length} transactions. Active revenue at risk: ₹${atRiskTotal.toLocaleString('en-IN')}. Total recovered: ₹${recoveredTotal.toLocaleString('en-IN')}.`;
      category = 'summary';
    }

    res.json({
      success: true,
      answer: reply,
      category,
      liveTelemetry: {
        totalVolume,
        atRiskTotal,
        recoveredTotal,
        activeCases: atRiskPayments.length,
        stoppedCases: stoppedCount,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to process Copilot query' });
  }
});

// ─── RAZORPAY TEST MODE DEMO DATASET SEEDER (BUILDATHON DEMO) ─────────────────
router.post('/ai/seed-demo', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const reqUser = await UserModel.findById(userId);
    const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase();
    const isOwnerOrAdmin = reqUser?.role === 'admin' || (reqUser?.email && reqUser.email.toLowerCase() === ownerEmail);

    if (!isOwnerOrAdmin) {
      res.status(403).json({ success: false, message: 'Only administrators can seed demo datasets' });
      return;
    }

    const timestamp = Date.now();

    // 1. Successful Standard Payment
    const p1 = await PaymentModel.create({
      user: userId,
      userName: 'Aarav Sharma',
      userEmail: 'aarav.sharma@campus.edu',
      amount: 1500,
      currency: 'INR',
      paymentStatus: 'SUCCESS',
      status: 'Completed',
      serviceType: 'LOST_FOUND_REWARD',
      purpose: 'Reward for Returned Backpack',
      paymentMethod: 'Razorpay UPI',
      razorpayOrderId: `order_demo_succ_${timestamp}`,
      razorpayPaymentId: `pay_demo_succ_${timestamp}`,
      webhookVerified: true,
      paidAt: new Date(Date.now() - 3600000),
      aiAnalyzed: true,
      aiRiskScore: 10,
      aiRiskLevel: 'low',
      aiCategory: 'successful_payment',
      aiRecommendation: 'none',
      aiReason: 'Payment verified cleanly via Razorpay gateway.',
      aiExplanation: 'Standard UPI payment captured with zero anomalies.',
      aiConfidence: 0.96,
      revenueAtRisk: 0,
      recoveryStatus: 'none',
    });

    // 2. Single Failed Payment (Recoverable Gateway Timeout)
    const p2 = await PaymentModel.create({
      user: userId,
      userName: 'Diya Patel',
      userEmail: 'diya.patel@campus.edu',
      amount: 2500,
      currency: 'INR',
      paymentStatus: 'FAILED',
      status: 'Failed',
      serviceType: 'LOST_FOUND_REWARD',
      purpose: 'Reward for Returned MacBook Air',
      paymentMethod: 'Razorpay Cards',
      failureReason: 'Bank gateway timeout during 3D Secure verification',
      failureCode: 'GATEWAY_TIMEOUT',
      razorpayOrderId: `order_demo_fail1_${timestamp}`,
      razorpayPaymentId: `pay_demo_fail1_${timestamp}`,
      webhookVerified: true,
      aiAnalyzed: true,
      aiRiskScore: 48,
      aiRiskLevel: 'medium',
      aiCategory: 'temporary_payment_failure',
      aiRecommendation: 'retry_payment',
      aiReason: 'Bank gateway timeout during 3D Secure verification',
      aiExplanation: '₹2,500 payment dropped due to bank authorization latency. Eligible for instant retry.',
      aiConfidence: 0.88,
      revenueAtRisk: 2500,
      recoveryEligible: true,
      recoveryAction: 'retry_recommendation',
      recoveryPriority: 'high',
      recoveryAttempts: 1,
      recoveryStatus: 'REVENUE_AT_RISK',
      aiStopCondition: 'Stop after 3 attempts or successful capture',
    });

    // 3. Repeated Failure / Alternate Payment Method Recommended
    const p3 = await PaymentModel.create({
      user: userId,
      userName: 'Rohan Verma',
      userEmail: 'rohan.verma@campus.edu',
      amount: 3200,
      currency: 'INR',
      paymentStatus: 'FAILED',
      status: 'Failed',
      serviceType: 'EVENT_TICKET',
      purpose: 'Campus Hackathon Pass Registration',
      paymentMethod: 'Netbanking',
      failureReason: 'Customer bank server unavailable / 3DS timeout',
      failureCode: 'BANK_UNAVAILABLE',
      razorpayOrderId: `order_demo_repeat_${timestamp}`,
      razorpayPaymentId: `pay_demo_repeat_${timestamp}`,
      webhookVerified: true,
      aiAnalyzed: true,
      aiRiskScore: 62,
      aiRiskLevel: 'medium',
      aiCategory: 'temporary_payment_failure',
      aiRecommendation: 'retry_payment',
      aiReason: 'Repeated unsuccessful checkout attempts on Netbanking rail',
      aiExplanation: 'An alternate payment method (UPI QR) is recommended to bypass bank netbanking degradation.',
      aiConfidence: 0.91,
      revenueAtRisk: 3200,
      recoveryEligible: true,
      recoveryAction: 'alternate_payment_method',
      recoveryPriority: 'high',
      recoveryAttempts: 2,
      recoveryStatus: 'RECOVERY_ACTIVE',
      aiStopCondition: 'Stop if 3rd consecutive retry fails; escalate to support',
    });

    // 4. Successfully Recovered Transaction
    const p4_retry = await PaymentModel.create({
      user: userId,
      userName: 'Sneha Reddy',
      userEmail: 'sneha.reddy@campus.edu',
      amount: 1800,
      currency: 'INR',
      paymentStatus: 'SUCCESS',
      status: 'Completed',
      serviceType: 'LOST_FOUND_REWARD',
      purpose: 'Reward for Returned iPhone 14',
      paymentMethod: 'Razorpay UPI',
      razorpayOrderId: `order_demo_rcv_succ_${timestamp}`,
      razorpayPaymentId: `pay_demo_rcv_succ_${timestamp}`,
      paidAt: new Date(),
      aiAnalyzed: true,
      aiRiskScore: 12,
      aiRiskLevel: 'low',
      aiCategory: 'successful_payment',
      aiRecommendation: 'none',
      revenueAtRisk: 0,
      recoveryStatus: 'none',
    });

    const p4_fail = await PaymentModel.create({
      user: userId,
      userName: 'Sneha Reddy',
      userEmail: 'sneha.reddy@campus.edu',
      amount: 1800,
      currency: 'INR',
      paymentStatus: 'FAILED',
      status: 'Failed',
      serviceType: 'LOST_FOUND_REWARD',
      purpose: 'Reward for Returned iPhone 14',
      failureReason: 'Card issuer authorization declined',
      razorpayOrderId: `order_demo_rcv_fail_${timestamp}`,
      razorpayPaymentId: `pay_demo_rcv_fail_${timestamp}`,
      aiAnalyzed: true,
      aiRiskScore: 50,
      aiRiskLevel: 'medium',
      revenueAtRisk: 0,
      recoveredAmount: 1800,
      recoveryStatus: 'RECOVERED',
      recoveredByPaymentId: p4_retry._id,
      recoveredAt: new Date(),
      recoveryStopReason: 'Payment successfully settled via recovery workflow. Stopping further actions.',
      aiExplanation: '₹1,800 successfully recovered via instant retry workflow.',
    });

    // 5. Stopping Rule Triggered (Max Attempts Exceeded)
    const p5 = await PaymentModel.create({
      user: userId,
      userName: 'Karthik Rao',
      userEmail: 'karthik.rao@campus.edu',
      amount: 950,
      currency: 'INR',
      paymentStatus: 'FAILED',
      status: 'Failed',
      serviceType: 'CANTEEN',
      purpose: 'Monthly Canteen Card Recharge',
      failureReason: 'Payer cancelled authorization',
      razorpayOrderId: `order_demo_stop_${timestamp}`,
      razorpayPaymentId: `pay_demo_stop_${timestamp}`,
      aiAnalyzed: true,
      aiRiskScore: 40,
      aiRiskLevel: 'medium',
      revenueAtRisk: 0,
      recoveryAttempts: 3,
      recoveryMaxAttempts: 3,
      recoveryStatus: 'STOPPED',
      recoveryStopReason: 'Maximum recovery attempts (3) reached. Automated workflow halted to prevent user fatigue.',
      aiExplanation: 'Workflow terminated per safety boundary rule after 3 unsuccessful recovery touches.',
    });

    // 6. Human Approval Required (High-Value / Risk Anomaly)
    const p6 = await PaymentModel.create({
      user: userId,
      userName: 'Vikram Mehta',
      userEmail: 'vikram.mehta@campus.edu',
      amount: 12500,
      currency: 'INR',
      paymentStatus: 'FAILED',
      status: 'Failed',
      serviceType: 'CAMPUS_SERVICE',
      purpose: 'Semester Lab Equipment Deposit',
      failureReason: 'Abnormal transaction velocity and signature deviation',
      razorpayOrderId: `order_demo_esc_${timestamp}`,
      razorpayPaymentId: `pay_demo_esc_${timestamp}`,
      aiAnalyzed: true,
      aiRiskScore: 88,
      aiRiskLevel: 'high',
      aiCategory: 'high_risk_anomaly',
      aiRecommendation: 'review_transaction',
      revenueAtRisk: 12500,
      requiresHumanApproval: true,
      approvalStatus: 'PENDING',
      recoveryStatus: 'APPROVAL_REQUIRED',
      recoveryAction: 'manual_review',
      recoveryPriority: 'critical',
      aiExplanation: 'High ticket size (₹12,500) and elevated risk score require admin authorization before recovery dispatch.',
    });

    // Create corresponding audit trail logs
    await PaymentAuditModel.create([
      {
        paymentId: p1._id,
        transactionId: `TXN_${p1._id}`,
        eventType: 'WEBHOOK_RECEIVED',
        actor: 'RAZORPAY_WEBHOOK',
        summary: 'Razorpay test webhook event payment.captured verified successfully.',
      },
      {
        paymentId: p2._id,
        transactionId: `TXN_${p2._id}`,
        eventType: 'REVENUE_AT_RISK_DETECTED',
        actor: 'SYSTEM',
        summary: 'Payment failure registered. ₹2,500 detected as Revenue at Risk.',
      },
      {
        paymentId: p2._id,
        transactionId: `TXN_${p2._id}`,
        eventType: 'AI_DIAGNOSIS_GENERATED',
        actor: 'AI_AGENT',
        summary: 'AI Diagnosis: Gateway timeout | Recommended: retry_recommendation (Confidence: 88%)',
      },
      {
        paymentId: p4_fail._id,
        transactionId: `TXN_${p4_fail._id}`,
        eventType: 'PAYMENT_RECOVERED',
        actor: 'SYSTEM',
        summary: '₹1,800 successfully recovered by retry transaction.',
      },
      {
        paymentId: p5._id,
        transactionId: `TXN_${p5._id}`,
        eventType: 'STOPPING_RULE_TRIGGERED',
        actor: 'SYSTEM',
        summary: 'Stopping rule enforced: Maximum recovery attempts (3) reached.',
      },
      {
        paymentId: p6._id,
        transactionId: `TXN_${p6._id}`,
        eventType: 'HUMAN_APPROVAL_REQUESTED',
        actor: 'AI_AGENT',
        summary: 'Action "manual_review" requires human approval due to risk score 88/100.',
      },
    ]);

    res.json({
      success: true,
      message: 'Razorpay Test Mode Demo Dataset seeded successfully for Buildathon presentation.',
      recordsCreated: 6,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to seed demo dataset' });
  }
});

// ─── AI FINANCE INSIGHTS ENDPOINT ─────────────────────────────────────────────
router.get('/ai/insights', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const reqUser = await UserModel.findById(userId);
    const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase();
    const isOwnerOrAdmin = reqUser?.role === 'admin' || (reqUser?.email && reqUser.email.toLowerCase() === ownerEmail);

    const query: Record<string, any> = {};
    if (!isOwnerOrAdmin) {
      query.$or = [{ user: userId }, { userId }, { lostUserId: userId }, { finderId: userId }];
    }

    const [allPayments, highRiskCount, recoverablePayments] = await Promise.all([
      PaymentModel.find(query).sort({ createdAt: -1 }).limit(100),
      PaymentModel.countDocuments({ ...query, aiRiskLevel: 'high' }),
      PaymentModel.find({ ...query, paymentStatus: 'FAILED', recoveryStatus: { $in: ['REVENUE_AT_RISK', 'RECOVERY_ACTIVE', 'in_recovery', 'unrecovered'] } }),
    ]);

    const recoverableTotal = recoverablePayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const insights = [];

    if (recoverableTotal > 0) {
      insights.push({
        id: 'ins_recovery',
        type: 'recovery',
        title: '⚡ Revenue Recovery Opportunity',
        description: `₹${recoverableTotal.toLocaleString('en-IN')} in failed campus payments identified as recoverable via instant retry workflows.`,
        impact: 'high',
        metric: `₹${recoverableTotal.toLocaleString('en-IN')}`,
        actionText: 'Review Recoveries',
      });
    }

    if (highRiskCount > 0) {
      insights.push({
        id: 'ins_risk',
        type: 'anomaly',
        title: '🚨 Elevated Anomaly Detection Alert',
        description: `${highRiskCount} transaction(s) triggered high behavioral deviation or signature flags requiring administrative audit.`,
        impact: 'critical',
        metric: `${highRiskCount} Flags`,
        actionText: 'Inspect Anomaly',
      });
    }

    const successCount = allPayments.filter((p) => p.paymentStatus === 'SUCCESS').length;
    const healthRate = allPayments.length > 0 ? Math.round((successCount / allPayments.length) * 100) : 100;

    insights.push({
      id: 'ins_health',
      type: 'operational',
      title: '📊 Autonomous Settlement Efficiency',
      description: `Campus payment gateway operating at ${healthRate}% successful settlement rate across verified transactions.`,
      impact: 'positive',
      metric: `${healthRate}%`,
      actionText: 'View Ledger',
    });

    res.json({
      success: true,
      insights,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch AI insights' });
  }
});

// ─── RECOVER / RETRY FAILED PAYMENT ───────────────────────────────────────────
router.post('/:id/retry', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const failedPayment = await PaymentModel.findById(req.params.id);
    if (!failedPayment) {
      res.status(404).json({ success: false, message: 'Payment record not found' });
      return;
    }

    const userId = req.user!.userId;
    const payerId = (failedPayment.user || failedPayment.userId || failedPayment.lostUserId)?.toString();
    if (payerId !== userId) {
      res.status(403).json({ success: false, message: 'Only the original payer can initiate a recovery retry' });
      return;
    }

    const rKeyId = process.env.RAZORPAY_KEY_ID;
    const rKeySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!rKeyId || !rKeySecret) {
      res.status(500).json({ success: false, message: 'Razorpay keys not configured' });
      return;
    }

    const razorpay = getRazorpayInstance();
    const orderReceipt = `rcvr_${failedPayment._id.toString().slice(-6)}_${Math.floor(Date.now() / 1000)}`;
    const order = await razorpay.orders.create({
      amount: Math.round(failedPayment.amount * 100),
      currency: failedPayment.currency || 'INR',
      receipt: orderReceipt,
      notes: {
        previousPaymentId: failedPayment._id.toString(),
        matchId: failedPayment.matchId?.toString() || '',
        userId,
      },
    });

    failedPayment.recoveryStatus = 'RECOVERY_ACTIVE';
    failedPayment.recoveryStartedAt = failedPayment.recoveryStartedAt || new Date();
    await failedPayment.save();

    await PaymentAuditModel.create({
      paymentId: failedPayment._id,
      transactionId: failedPayment.transactionId,
      eventType: 'RECOVERY_RETRY_INITIATED',
      actor: 'STUDENT',
      summary: `Recovery retry checkout order generated for ₹${failedPayment.amount}.`,
      details: { retryOrderId: order.id },
    });

    res.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: rKeyId,
      previousPaymentId: failedPayment._id,
      matchId: failedPayment.matchId,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to create retry order',
    });
  }
});

// ─── PDF RECEIPT DOWNLOAD ─────────────────────────────────────────────────────
router.get('/:id/receipt', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const payment = await PaymentModel.findById(req.params.id)
      .populate('user', 'name email')
      .populate('finderId', 'name email');

    if (!payment) {
      res.status(404).json({ success: false, message: 'Payment not found' });
      return;
    }

    const userId = req.user!.userId;
    const ownerId = getIdString(payment.user) || getIdString(payment.userId) || getIdString(payment.lostUserId);
    const finderId = getIdString(payment.finderId) || getIdString(payment.foundUserId);
    const reqUser = await UserModel.findById(userId);
    const isOwnerOrAdmin = reqUser?.role === 'admin' || (reqUser?.email && reqUser.email.toLowerCase() === (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase());

    const isOwner = ownerId === userId;
    const isFinder = finderId === userId;

    if (!isOwner && !isFinder && !isOwnerOrAdmin) {
      res.status(403).json({ success: false, message: 'Access denied' });
      return;
    }

    if (payment.paymentStatus !== 'SUCCESS' && payment.status !== 'Completed') {
      res.status(400).json({ success: false, message: 'Receipt is only available for successful payments' });
      return;
    }

    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=campusconnect_receipt_${payment.transactionId || payment._id}.pdf`);
    doc.pipe(res);

    doc
      .fontSize(26)
      .fillColor('#1E3A8A')
      .text('CampusConnect AI', { align: 'center' })
      .fontSize(11)
      .fillColor('#64748B')
      .text('Campus Finance & Revenue Settlement Receipt', { align: 'center' })
      .moveDown(1.5);

    doc.moveTo(50, doc.y).lineTo(540, doc.y).strokeColor('#E5E7EB').lineWidth(1).stroke().moveDown(1.5);

    doc.fontSize(14).fillColor('#0F172A').text('Transaction Details').moveDown(0.5);
    const details = [
      ['Transaction ID', payment.transactionId || `TXN_${payment._id}`],
      ['Date & Time', payment.date && payment.time ? `${payment.date} ${payment.time}` : payment.paidAt ? new Date(payment.paidAt).toLocaleString('en-IN') : new Date().toLocaleString('en-IN')],
      ['Gateway Payment ID', payment.razorpayPaymentId || 'N/A'],
      ['Gateway Order ID', payment.razorpayOrderId || 'N/A'],
      ['Purpose', payment.purpose || 'Reward Payment'],
      ['Status', 'PAYMENT SUCCESSFUL'],
      ['Currency', payment.currency || 'INR'],
    ] as const;

    doc.fontSize(11).fillColor('#334155');
    for (const [label, value] of details) {
      doc.text(`${label}:  ${value}`, { continued: false });
    }

    doc.moveDown(1);
    doc.fontSize(22).fillColor('#10B981').text(`Amount Paid: ₹${payment.amount.toLocaleString('en-IN')}`, { align: 'right' }).moveDown(1.5);

    doc.moveTo(50, doc.y).lineTo(540, doc.y).strokeColor('#E5E7EB').lineWidth(1).stroke().moveDown(1);

    const ownerName = payment.userName || (getIdString(payment.user) ? (payment.user as { name?: string })?.name : 'Item Owner') || 'Item Owner';
    const finderName = payment.receiverName || (getIdString(payment.finderId) ? (payment.finderId as { name?: string })?.name : 'Item Finder') || 'Item Finder';

    doc.fontSize(12).fillColor('#0F172A').text('Paid By:').fillColor('#334155').text(ownerName).moveDown(0.5);
    doc.fillColor('#0F172A').text('Paid To:').fillColor('#334155').text(finderName).moveDown(2);

    doc.moveTo(50, doc.y).lineTo(540, doc.y).strokeColor('#E5E7EB').lineWidth(1).stroke().moveDown(1);
    doc
      .fontSize(10)
      .fillColor('#94A3B8')
      .text('CampusConnect AI — Verified Razorpay Settlement', { align: 'center' });

    doc.end();
  } catch (error) {
    next(error);
  }
});

// ─── GET SINGLE TRANSACTION WITH AI INSIGHTS ──────────────────────────────────
router.get('/:id', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const payment = await PaymentModel.findById(req.params.id)
      .populate('user', 'name email avatar')
      .populate('finderId', 'name email avatar')
      .populate('lostUserId', 'name email avatar')
      .populate('foundUserId', 'name email avatar')
      .populate('recoveredByPaymentId')
      .populate('matchId')
      .populate('item');

    if (!payment) {
      res.status(404).json({ success: false, message: 'Transaction record not found' });
      return;
    }

    const userId = req.user!.userId;
    const payerId = getIdString(payment.user) || getIdString(payment.userId) || getIdString(payment.lostUserId);
    const receiverId = getIdString(payment.finderId) || getIdString(payment.foundUserId);
    const reqUser = await UserModel.findById(userId);
    const isOwnerOrAdmin = reqUser?.role === 'admin' || (reqUser?.email && reqUser.email.toLowerCase() === (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase());

    if (payerId !== userId && receiverId !== userId && !isOwnerOrAdmin) {
      res.status(403).json({ success: false, message: 'Access denied. You can only view your own transactions.' });
      return;
    }

    res.json({ success: true, payment, transaction: payment });
  } catch (error) {
    next(error);
  }
});

// ─── GET TRANSACTIONS (SCOPED OR MASTER LEDGER) ────────────────────────────────
const handleGetTransactions = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const reqUser = await UserModel.findById(userId);
    const ownerEmail = (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase();
    const isOwnerOrAdmin = reqUser?.role === 'admin' || (reqUser?.email && reqUser.email.toLowerCase() === ownerEmail);

    const { page = '1', limit = '20', search, status, type: txnType, riskLevel, anomalyOnly, recoveryOnly } = req.query;
    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const query: Record<string, any> = {};

    if (!isOwnerOrAdmin) {
      query.$or = [
        { user: userId },
        { userId },
        { lostUserId: userId },
        { finderId: userId },
        { foundUserId: userId },
        { payer: userId },
        { receiver: userId },
      ];
    }

    if (status && status !== 'All') {
      const s = String(status).toUpperCase();
      if (s === 'SUCCESS' || s === 'COMPLETED' || s === 'PAID') {
        query.paymentStatus = { $in: ['SUCCESS', 'Completed', 'Paid'] };
      } else if (s === 'PENDING') {
        query.paymentStatus = { $in: ['PENDING', 'Pending'] };
      } else if (s === 'FAILED') {
        query.paymentStatus = { $in: ['FAILED', 'Failed'] };
      } else {
        query.paymentStatus = status;
      }
    }

    if (riskLevel && riskLevel !== 'All') {
      query.aiRiskLevel = riskLevel.toString().toLowerCase();
    }

    if (anomalyOnly === 'true') {
      query.anomalyDetected = true;
    }

    if (recoveryOnly === 'true') {
      query.recoveryStatus = { $in: ['REVENUE_AT_RISK', 'RECOVERY_ACTIVE', 'APPROVAL_REQUIRED', 'STOPPED', 'unrecovered', 'in_recovery'] };
    }

    if (txnType && txnType !== 'All') {
      query.type = txnType;
    }

    if (search && typeof search === 'string' && search.trim().length > 0) {
      const searchRegex = { $regex: search.trim(), $options: 'i' };
      const searchConditions = [
        { transactionId: searchRegex },
        { razorpayPaymentId: searchRegex },
        { razorpayOrderId: searchRegex },
        { userName: searchRegex },
        { userEmail: searchRegex },
        { receiverName: searchRegex },
        { receiverEmail: searchRegex },
        { purpose: searchRegex },
      ];
      if (query.$or) {
        query.$and = [{ $or: query.$or }, { $or: searchConditions }];
        delete query.$or;
      } else {
        query.$or = searchConditions;
      }
    }

    const total = await PaymentModel.countDocuments(query);
    const payments = await PaymentModel.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate('user', 'name email avatar')
      .populate('finderId', 'name email avatar')
      .populate('lostUserId', 'name email avatar')
      .populate('foundUserId', 'name email avatar')
      .populate('recoveredByPaymentId')
      .populate('matchId')
      .populate('item');

    res.json({
      success: true,
      payments,
      transactions: payments,
      isOwnerOrAdmin: Boolean(isOwnerOrAdmin),
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

router.get('/', requireAuth, handleGetTransactions);
router.get('/transactions', requireAuth, handleGetTransactions);

export default router;
