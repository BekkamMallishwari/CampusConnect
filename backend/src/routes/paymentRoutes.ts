import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import { getRazorpayInstance } from '../config/razorpay';
import PaymentModel, { type IPayment } from '../models/Payment';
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
import { markPaymentRecovered } from '../services/financeActionEngine';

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

  // Project Owner in-app notification
  try {
    const ownerEmail = process.env.OWNER_NOTIFICATION_EMAIL?.trim().toLowerCase() || 'chinnivarma23@gmail.com';
    const ownerUser = await UserModel.findOne({
      $or: [{ email: ownerEmail }, { role: 'admin' }],
    });

    if (ownerUser && ownerUser._id.toString() !== ownerUserId && ownerUser._id.toString() !== finderUserId) {
      const ownerNotif = await NotificationModel.create({
        userId: ownerUser._id,
        type: 'Payment',
        title: '💳 Payment Transaction Verified',
        message: `₹${payment.amount} reward payment by ${payment.userName} (${payment.userEmail}) verified [${payment.transactionId}].`,
        relatedId: payment._id as any,
        relatedModel: 'Payment',
      });
      emitToUser(ownerUser._id.toString(), 'notification:new', {
        _id: ownerNotif._id,
        title: ownerNotif.title,
        message: ownerNotif.message,
        type: ownerNotif.type,
        createdAt: ownerNotif.createdAt,
        isRead: false,
      });
    }
  } catch (ownerNotifErr) {
    console.error('[PaymentRoutes] Owner in-app notification error:', ownerNotifErr);
  }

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
        payment.recoveryStatus = 'unrecovered';
        await payment.save();
        // Trigger AI failure analysis & student notification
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

// ─── RAZORPAY WEBHOOK ENDPOINT ────────────────────────────────────────────────
router.post('/webhook', async (req: Request, res: Response): Promise<void> => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
    const receivedSignature = req.headers['x-razorpay-signature'] as string;

    if (webhookSecret) {
      if (!receivedSignature) {
        res.status(400).json({ success: false, message: 'Missing x-razorpay-signature header' });
        return;
      }
      const rawBody = (req as any).rawBody || JSON.stringify(req.body);
      const shasum = crypto.createHmac('sha256', webhookSecret);
      shasum.update(rawBody);
      const digest = shasum.digest('hex');

      if (digest !== receivedSignature) {
        console.warn('[Razorpay Webhook] Invalid webhook signature received.');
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

    console.log(`[Razorpay Webhook] Processing event "${event}" [OrderId=${orderId || 'N/A'}, PaymentId=${paymentId || 'N/A'}]`);

    // ── 1. PAYMENT CAPTURED / ORDER PAID ─────────────────────────────────────
    if (event === 'payment.captured' || event === 'order.paid') {
      const payment = await PaymentModel.findOne({
        $or: [
          ...(orderId ? [{ razorpayOrderId: orderId }] : []),
          ...(paymentId ? [{ razorpayPaymentId: paymentId }] : []),
        ],
      });

      if (payment) {
        const alreadySuccess = payment.paymentStatus === 'SUCCESS' || payment.status === 'Completed';
        if (!alreadySuccess) {
          payment.paymentStatus = 'SUCCESS';
          payment.status = 'Completed';
          if (paymentEntity?.id) payment.razorpayPaymentId = paymentEntity.id;
          payment.paidAt = payment.paidAt || new Date();
          payment.paymentMethod = paymentEntity?.method || payment.paymentMethod;
          await payment.save();

          analyzeTransaction(payment._id).catch((err) =>
            console.error('[Razorpay Webhook] AI analysis error on captured payment:', err),
          );
        }
      }
    }

    // ── 2. PAYMENT AUTHORIZED ────────────────────────────────────────────────
    else if (event === 'payment.authorized') {
      const payment = await PaymentModel.findOne({
        $or: [
          ...(orderId ? [{ razorpayOrderId: orderId }] : []),
          ...(paymentId ? [{ razorpayPaymentId: paymentId }] : []),
        ],
      });
      if (payment && payment.paymentStatus === 'PENDING') {
        if (paymentEntity?.id) payment.razorpayPaymentId = paymentEntity.id;
        payment.paymentMethod = paymentEntity?.method || payment.paymentMethod;
        await payment.save();
      }
    }

    // ── 3. PAYMENT FAILED ────────────────────────────────────────────────────
    else if (event === 'payment.failed') {
      const payment = await PaymentModel.findOne({
        $or: [
          ...(orderId ? [{ razorpayOrderId: orderId }] : []),
          ...(paymentId ? [{ razorpayPaymentId: paymentId }] : []),
        ],
      });

      if (payment) {
        payment.paymentStatus = 'FAILED';
        payment.status = 'Failed';
        payment.failureReason =
          paymentEntity?.error_description ||
          paymentEntity?.error_reason ||
          'Bank gateway authorization failure';
        if (payment.recoveryStatus !== 'recovered') {
          payment.recoveryStatus = 'unrecovered';
        }
        await payment.save();

        analyzeTransaction(payment._id).catch((err) =>
          console.error('[Razorpay Webhook] AI analysis error on failed payment:', err),
        );
      }
    }

    // ── 4. REFUNDS (CREATED / PROCESSED / FAILED) ─────────────────────────────
    else if (event === 'refund.created' || event === 'refund.processed') {
      const payment = await PaymentModel.findOne({
        $or: [
          ...(paymentId ? [{ razorpayPaymentId: paymentId }] : []),
          ...(orderId ? [{ razorpayOrderId: orderId }] : []),
        ],
      });
      if (payment) {
        payment.paymentStatus = 'REFUNDED';
        payment.status = 'Refunded';
        payment.type = 'REFUND';
        await payment.save();
      }
    } else if (event === 'refund.failed') {
      console.warn(`[Razorpay Webhook] Refund failed for payment ${paymentId}`);
    }

    // ── 5. DISPUTES (CREATED / WON / LOST) ───────────────────────────────────
    else if (event === 'payment.dispute.created') {
      const payment = await PaymentModel.findOne({
        $or: [
          ...(paymentId ? [{ razorpayPaymentId: paymentId }] : []),
          ...(orderId ? [{ razorpayOrderId: orderId }] : []),
        ],
      });
      if (payment) {
        payment.aiRiskLevel = 'high';
        payment.aiCategory = 'high_risk_anomaly';
        payment.anomalyDetected = true;
        payment.aiReason = `Payment dispute initiated: ${disputeEntity?.reason_code || 'Chargeback filed'}`;
        await payment.save();
      }
    } else if (event === 'payment.dispute.won' || event === 'payment.dispute.lost') {
      console.log(`[Razorpay Webhook] Dispute resolved: ${event} for payment ${paymentId}`);
    }

    // ── 6. UNSUPPORTED / OTHER EVENTS ────────────────────────────────────────
    else {
      console.log(`[Razorpay Webhook] Unhandled event "${event}" acknowledged safely.`);
    }

    res.status(200).json({ status: 'ok', event });
  } catch (error) {
    console.error('[Razorpay Webhook] Error processing webhook:', error);
    res.status(500).json({ success: false, message: 'Webhook processing error' });
  }
});

// ─── AI FINANCE ANALYTICS ENDPOINT ────────────────────────────────────────────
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

    const unrecoveredFailed = failedPayments.filter((p) => p.recoveryStatus === 'unrecovered' || !p.recoveryStatus);
    const recoveredFailed = failedPayments.filter((p) => p.recoveryStatus === 'recovered');

    const potentiallyRecoverableAmount = unrecoveredFailed.reduce((sum, p) => sum + (p.amount || 0), 0);
    const recoveredAmount = recoveredFailed.reduce((sum, p) => sum + (p.amount || 0), 0);

    const totalRecoveryCandidates = unrecoveredFailed.length + recoveredFailed.length;
    const recoveryRate = totalRecoveryCandidates > 0
      ? Math.round((recoveredFailed.length / totalRecoveryCandidates) * 100)
      : 0;

    const analyzed = allPayments.filter((p) => p.aiAnalyzed);
    const anomalies = allPayments.filter((p) => p.anomalyDetected);
    const highRisk = allPayments.filter((p) => p.aiRiskLevel === 'high');
    const mediumRisk = allPayments.filter((p) => p.aiRiskLevel === 'medium');
    const lowRisk = allPayments.filter((p) => p.aiRiskLevel === 'low' || !p.aiRiskLevel);

    res.json({
      success: true,
      isOwnerOrAdmin: Boolean(isOwnerOrAdmin),
      analytics: {
        totalRevenue,
        totalTransactions: allPayments.length,
        successfulTransactions: successfulPayments.length,
        failedTransactions: failedPayments.length,
        failedAmount,
        potentiallyRecoverableAmount,
        recoveredAmount,
        recoveryRate,
        transactionsAnalyzed: analyzed.length,
        anomaliesDetected: anomalies.length,
        highRiskTransactions: highRisk.length,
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
      PaymentModel.find({ ...query, paymentStatus: 'FAILED', recoveryStatus: { $ne: 'recovered' } }),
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

    failedPayment.recoveryStatus = 'in_recovery';
    await failedPayment.save();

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
      .text('CampusConnect', { align: 'center' })
      .fontSize(11)
      .fillColor('#64748B')
      .text('Lost & Found - Reward Payment Receipt', { align: 'center' })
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

    doc.fontSize(12).fillColor('#0F172A').text('Paid By (Item Owner):').fillColor('#334155').text(ownerName).moveDown(0.5);
    doc.fillColor('#0F172A').text('Paid To (Reward Finder):').fillColor('#334155').text(finderName).moveDown(2);

    doc.moveTo(50, doc.y).lineTo(540, doc.y).strokeColor('#E5E7EB').lineWidth(1).stroke().moveDown(1);
    doc
      .fontSize(10)
      .fillColor('#94A3B8')
      .text('Thank you for using CampusConnect to securely return lost items!', { align: 'center' })
      .text('For support, visit campusconnect.com or contact support@campusconnect.com', { align: 'center' });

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
      query.recoveryStatus = { $in: ['unrecovered', 'in_recovery'] };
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
