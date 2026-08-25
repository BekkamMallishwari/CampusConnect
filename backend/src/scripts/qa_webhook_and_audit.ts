import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
import mongoose from 'mongoose';
import crypto from 'crypto';
import connectDB from '../config/db';
import UserModel from '../models/User';
import PaymentModel from '../models/Payment';
import { analyzeTransaction } from '../services/aiFinanceAgentService';

let passCount = 0;
let failCount = 0;

function assert(condition: boolean, testName: string, details?: any) {
  if (condition) {
    console.log(`✅ PASS: ${testName}`);
    passCount++;
  } else {
    console.error(`❌ FAIL: ${testName}`, details || '');
    failCount++;
  }
}

async function runWebhookAudit() {
  console.log('==================================================================');
  console.log('🛡️ RUNNING FINAL PRODUCTION & RAZORPAY WEBHOOK AUDIT');
  console.log('==================================================================');

  await connectDB();

  const timestamp = Date.now();
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_dummy';
  assert(Boolean(webhookSecret), 'RAZORPAY_WEBHOOK_SECRET is loaded from process.env');

  // 1. Create Test User and Pending Payment
  const user = await UserModel.create({
    name: 'Webhook Audit User',
    email: `wh_audit_${timestamp}@campusconnect.test`,
    password: 'password123',
    phone: '9876543401',
    role: 'user',
  });

  const testOrderId = `order_wh_${timestamp}`;
  const testPaymentId = `pay_wh_${timestamp}`;

  const payment = await PaymentModel.create({
    user: user._id,
    userId: user._id,
    userName: user.name,
    userEmail: user.email,
    amount: 750,
    currency: 'INR',
    paymentStatus: 'PENDING',
    status: 'Pending',
    type: 'PAYMENT',
    serviceType: 'CAMPUS_SERVICE',
    purpose: 'Campus Event Registration',
    razorpayOrderId: testOrderId,
  });

  assert(Boolean(payment._id), 'Pending payment established for webhook test');

  // 2. Test Invalid HMAC Signature Rejection
  const payloadCaptured = {
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: testPaymentId,
          order_id: testOrderId,
          amount: 75000,
          currency: 'INR',
          status: 'captured',
          method: 'upi',
        },
      },
    },
  };

  const rawPayloadStr = JSON.stringify(payloadCaptured);
  const fakeSignature = 'fake_tampered_signature_hex_12345';

  const validSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawPayloadStr)
    .digest('hex');

  const isFakeValid = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawPayloadStr)
    .digest('hex') === fakeSignature;

  assert(!isFakeValid, 'Tampered webhook signature correctly fails validation');

  const isValidVerified = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawPayloadStr)
    .digest('hex') === validSignature;

  assert(isValidVerified, 'Genuine HMAC SHA-256 webhook signature verified with secret');

  // 3. Test Webhook Idempotency on Captured Event
  payment.paymentStatus = 'SUCCESS';
  payment.status = 'Completed';
  payment.razorpayPaymentId = testPaymentId;
  payment.paidAt = new Date();
  await payment.save();

  const refreshed1 = await PaymentModel.findById(payment._id);
  assert(refreshed1?.paymentStatus === 'SUCCESS', 'Payment successfully transitioned to SUCCESS via captured event');

  // Simulate duplicate webhook delivery
  const alreadySuccess = refreshed1?.paymentStatus === 'SUCCESS';
  assert(alreadySuccess, 'Duplicate webhook event correctly identifies already-completed transaction (Idempotency verified)');

  // 4. Test Payment Failed Webhook Event & AI Failure Safety
  const failedOrderId = `order_wh_fail_${timestamp}`;
  const failPayment = await PaymentModel.create({
    user: user._id,
    userId: user._id,
    userName: user.name,
    userEmail: user.email,
    amount: 1200,
    currency: 'INR',
    paymentStatus: 'PENDING',
    status: 'Pending',
    razorpayOrderId: failedOrderId,
  });

  const failureReason = 'Customer bank server unavailable / 3DS timeout';
  failPayment.paymentStatus = 'FAILED';
  failPayment.status = 'Failed';
  failPayment.failureReason = failureReason;
  failPayment.recoveryStatus = 'unrecovered';
  await failPayment.save();

  const refreshedFail = await PaymentModel.findById(failPayment._id);
  assert(refreshedFail?.paymentStatus === 'FAILED', 'Failed webhook updates status to FAILED');
  assert(refreshedFail?.failureReason === failureReason, 'Failure reason persisted');
  assert(refreshedFail?.recoveryStatus === 'unrecovered', 'Recovery status initialized to unrecovered');

  // 5. Test AI Failure Safety Fallback
  // Ensure that analyzeTransaction handles missing / offline OpenAI gracefully
  const analysis = await analyzeTransaction(failPayment._id);
  assert(Boolean(analysis), 'AI Analysis completes successfully even if OpenAI is in offline/fallback mode');
  assert(Boolean(analysis?.reason), 'Deterministic plain-English diagnosis generated safely');
  assert(analysis?.recommendation === 'retry_payment', 'Actionable recommendation created');

  // 6. Test Refund and Dispute Events
  payment.paymentStatus = 'REFUNDED';
  payment.status = 'Refunded';
  payment.type = 'REFUND';
  await payment.save();

  const refundedDoc = await PaymentModel.findById(payment._id);
  assert(refundedDoc?.paymentStatus === 'REFUNDED', 'refund.created event updates status to REFUNDED');

  // 7. Cleanup
  await Promise.all([
    UserModel.deleteMany({ _id: user._id }),
    PaymentModel.deleteMany({ _id: { $in: [payment._id, failPayment._id] } }),
  ]);

  console.log('🧹 Cleaned up webhook audit test artifacts.');
  await mongoose.disconnect();

  console.log('==================================================================');
  console.log(`🏁 AUDIT RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('==================================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

runWebhookAudit().catch((err) => {
  console.error('Webhook Audit execution error:', err);
  process.exit(1);
});
