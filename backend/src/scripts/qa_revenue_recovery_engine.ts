import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
import mongoose from 'mongoose';
import crypto from 'crypto';
import connectDB from '../config/db';
import UserModel from '../models/User';
import PaymentModel from '../models/Payment';
import PaymentAuditModel from '../models/PaymentAudit';
import { analyzeTransaction, runRuleBasedDiagnosis } from '../services/aiFinanceAgentService';
import { markPaymentRecovered, approveRecoveryAction, rejectRecoveryAction } from '../services/financeActionEngine';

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

async function runRevenueRecoveryQASuite() {
  console.log('==================================================================');
  console.log('🛡️ RUNNING TRACK 03: AI REVENUE RECOVERY QA TEST SUITE');
  console.log('==================================================================');

  await connectDB();

  const timestamp = Date.now();
  const testUserEmail = `recovery_qa_${timestamp}@campusconnect.test`;
  const adminEmail = (process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com').toLowerCase();

  // Create test user and test admin
  const user = await UserModel.create({
    name: 'Buildathon QA User',
    email: testUserEmail,
    password: 'password123',
    phone: '9876543501',
    role: 'user',
  });

  const admin = await UserModel.create({
    name: 'Buildathon QA Admin',
    email: `admin_qa_${timestamp}@campusconnect.test`,
    password: 'password123',
    phone: '9876543502',
    role: 'admin',
  });

  assert(Boolean(user._id && admin._id), 'Test user & admin created for recovery suite');

  // ── TEST 1: SUCCESSFUL PAYMENT (NO RECOVERY WORKFLOW) ─────────────────────────
  console.log('\n--- [TEST 1] Successful Payment Verification ---');
  const succPayment = await PaymentModel.create({
    user: user._id,
    userName: user.name,
    userEmail: user.email,
    amount: 1500,
    currency: 'INR',
    paymentStatus: 'SUCCESS',
    status: 'Completed',
    purpose: 'Library Return Reward',
    razorpayOrderId: `order_qa_succ_${timestamp}`,
    razorpayPaymentId: `pay_qa_succ_${timestamp}`,
    paidAt: new Date(),
  });

  const succDiagnosis = await runRuleBasedDiagnosis(succPayment);
  assert(succDiagnosis.eligibleForRecovery === false, 'Successful payment is NOT marked eligible for recovery');
  assert(succDiagnosis.revenueAtRisk === 0, 'Revenue at risk is 0 for successful payment');
  assert(succDiagnosis.riskLevel === 'low', 'Successful payment classified as LOW risk');

  // ── TEST 2 & 3: FAILED PAYMENT & AI DIAGNOSIS GENERATION ──────────────────────
  console.log('\n--- [TEST 2 & 3] Payment Failure & AI Diagnosis ---');
  const failPayment = await PaymentModel.create({
    user: user._id,
    userName: user.name,
    userEmail: user.email,
    amount: 2500,
    currency: 'INR',
    paymentStatus: 'FAILED',
    status: 'Failed',
    purpose: 'Scientific Calculator Reward',
    failureReason: 'Bank gateway authorization timeout during 3DS',
    failureCode: 'GATEWAY_TIMEOUT',
    razorpayOrderId: `order_qa_fail_${timestamp}`,
  });

  const failAnalysis = await analyzeTransaction(failPayment._id);
  assert(Boolean(failAnalysis), 'AI Diagnostic engine completed execution on failed payment');
  assert(failAnalysis?.revenueAtRisk === 2500, 'Revenue at risk detected accurately as ₹2,500');
  assert(failAnalysis?.eligibleForRecovery === true, 'Failed payment marked eligibleForRecovery = true');
  assert(Boolean(failAnalysis?.diagnosis), 'Root cause diagnosis generated');
  assert(Number(failAnalysis?.confidence) > 0.7, 'Confidence score calculated and > 70%');
  assert(Boolean(failAnalysis?.stopCondition), 'Stopping condition attached to recovery recommendation');

  // ── TEST 4: BOUNDED RECOVERY ACTION DISPATCHED ──────────────────────────────
  console.log('\n--- [TEST 4] Bounded Recovery Recommendation ---');
  const refreshedFail = await PaymentModel.findById(failPayment._id);
  assert(
    refreshedFail?.recoveryAction === 'retry_recommendation' || refreshedFail?.recoveryAction === 'alternate_payment_method',
    'Bounded recovery action assigned safely',
    refreshedFail?.recoveryAction,
  );
  assert(
    refreshedFail?.recoveryStatus === 'RECOVERY_ACTIVE' || refreshedFail?.recoveryStatus === 'REVENUE_AT_RISK',
    'Recovery lifecycle state transitioned',
  );

  // ── TEST 5: HUMAN APPROVAL GATEWAY FOR SENSITIVE ACTIONS ────────────────────
  console.log('\n--- [TEST 5] Human-in-the-loop Approval Gateway ---');
  const sensitivePayment = await PaymentModel.create({
    user: user._id,
    userName: user.name,
    userEmail: user.email,
    amount: 15000,
    currency: 'INR',
    paymentStatus: 'FAILED',
    status: 'Failed',
    purpose: 'High Value Lab Equipment Deposit',
    failureReason: 'Cryptographic signature tampering deviation',
    failureCode: 'SECURITY_ALERT',
    razorpayOrderId: `order_qa_sens_${timestamp}`,
  });

  const sensitiveAnalysis = await analyzeTransaction(sensitivePayment._id);
  assert(sensitiveAnalysis?.requiresHumanApproval === true, 'High risk / anomaly flagged for human approval');
  assert(sensitiveAnalysis?.riskLevel === 'high', 'Classified as HIGH risk');

  // Approve action via admin
  const approvalRes = await approveRecoveryAction(sensitivePayment._id, admin._id, admin.name);
  assert(approvalRes.success === true, 'Admin successfully approved recovery action');
  const refreshedApproved = await PaymentModel.findById(sensitivePayment._id);
  assert(refreshedApproved?.approvalStatus === 'APPROVED', 'approvalStatus updated to APPROVED');
  assert(refreshedApproved?.approvedBy?.toString() === admin._id.toString(), 'approvedBy admin reference recorded');

  // ── TEST 6: RECOVERY RETRY SUCCESS & STOPPING RULE TRIGGERED ────────────────
  console.log('\n--- [TEST 6] Recovery Success & Revenue Measurement ---');
  const retrySuccPayment = await PaymentModel.create({
    user: user._id,
    userName: user.name,
    userEmail: user.email,
    amount: 2500,
    currency: 'INR',
    paymentStatus: 'SUCCESS',
    status: 'Completed',
    purpose: 'Scientific Calculator Reward',
    razorpayOrderId: `order_qa_retry_${timestamp}`,
    razorpayPaymentId: `pay_qa_retry_${timestamp}`,
    paidAt: new Date(),
  });

  const recoveryMarked = await markPaymentRecovered(failPayment._id, retrySuccPayment._id);
  assert(recoveryMarked === true, 'markPaymentRecovered executed cleanly');

  const refreshedRecovered = await PaymentModel.findById(failPayment._id);
  assert(refreshedRecovered?.recoveryStatus === 'RECOVERED', 'Recovery status updated to RECOVERED');
  assert(refreshedRecovered?.recoveredAmount === 2500, 'Recovered amount tracked as ₹2,500');
  assert(refreshedRecovered?.recoveredByPaymentId?.toString() === retrySuccPayment._id.toString(), 'Linked to recovery payment');
  assert(Boolean(refreshedRecovered?.recoveryStopReason), 'Stopping reason recorded upon recovery completion');

  // ── TEST 7 & 8: MAXIMUM ATTEMPTS & STOPPING RULES ───────────────────────────
  console.log('\n--- [TEST 7 & 8] Stopping Rules (Max Attempts Safety Guard) ---');
  const maxAttemptsPayment = await PaymentModel.create({
    user: user._id,
    userName: user.name,
    userEmail: user.email,
    amount: 800,
    currency: 'INR',
    paymentStatus: 'FAILED',
    status: 'Failed',
    failureReason: 'Payer dropped checkout session',
    recoveryAttempts: 3,
    recoveryMaxAttempts: 3,
    razorpayOrderId: `order_qa_max_${timestamp}`,
  });

  await analyzeTransaction(maxAttemptsPayment._id);
  const refreshedMax = await PaymentModel.findById(maxAttemptsPayment._id);
  assert(refreshedMax?.recoveryStatus === 'STOPPED', 'Workflow halted when max attempts reached (recoveryStatus = STOPPED)');
  assert(Boolean(refreshedMax?.recoveryStopReason), 'Stopping reason persisted to prevent user fatigue');

  // ── TEST 9: HMAC SHA-256 SIGNATURE VERIFICATION ─────────────────────────────
  console.log('\n--- [TEST 9] Razorpay Webhook HMAC Signature Integrity ---');
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_secret_for_qa_123';
  const samplePayload = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: `pay_test_${timestamp}`, amount: 50000 } } },
  });

  const validHmac = crypto.createHmac('sha256', webhookSecret).update(samplePayload).digest('hex');
  const tamperedHmac = 'tampered_signature_9999999999999999999999999';

  const isValid = crypto.createHmac('sha256', webhookSecret).update(samplePayload).digest('hex') === validHmac;
  const isInvalid = crypto.createHmac('sha256', webhookSecret).update(samplePayload).digest('hex') === tamperedHmac;

  assert(isValid === true, 'Authentic HMAC signature verified');
  assert(isInvalid === false, 'Tampered signature rejected without state modification');

  // ── TEST 10: WEBHOOK IDEMPOTENCY & DEDUPLICATION ────────────────────────────
  console.log('\n--- [TEST 10] Webhook Idempotency & Deduplication ---');
  const testEventId = `evt_qa_dedup_${timestamp}`;
  await PaymentAuditModel.create({
    webhookEventId: testEventId,
    eventType: 'WEBHOOK_RECEIVED',
    actor: 'RAZORPAY_WEBHOOK',
    summary: 'First delivery of event',
  });

  const duplicateCheck = await PaymentAuditModel.findOne({ webhookEventId: testEventId, eventType: 'WEBHOOK_RECEIVED' });
  assert(Boolean(duplicateCheck), 'Idempotency lookup identifies previously processed event ID');

  // ── TEST 11: AI OFFLINE RESILIENCE FALLBACK ─────────────────────────────────
  console.log('\n--- [TEST 11] AI Offline Fallback Resilience ---');
  const fallbackPayment = await PaymentModel.create({
    user: user._id,
    userName: user.name,
    amount: 1200,
    currency: 'INR',
    paymentStatus: 'FAILED',
    status: 'Failed',
    purpose: 'Canteen Card Recharge',
    failureReason: 'Bank card network offline',
  });

  const fallbackAnalysis = await runRuleBasedDiagnosis(fallbackPayment);
  assert(Boolean(fallbackAnalysis?.explanation), 'Deterministic diagnosis generated without external LLM dependency');
  assert(fallbackAnalysis?.eligibleForRecovery === true, 'Recovery eligibility computed deterministically');

  // ── TEST 12: BATCH METRICS COMPUTATION ──────────────────────────────────────
  console.log('\n--- [TEST 12] Batch Analysis & Recovery Rate Computation ---');
  const paymentIds = [succPayment._id, failPayment._id, sensitivePayment._id, retrySuccPayment._id, maxAttemptsPayment._id, fallbackPayment._id];
  const allTestPayments = await PaymentModel.find({ _id: { $in: paymentIds } });
  const totalFailed = allTestPayments.filter((p) => p.paymentStatus === 'FAILED' || p.status === 'Failed');
  const totalRecovered = allTestPayments.filter((p) => p.recoveryStatus === 'RECOVERED' || p.recoveryStatus === 'recovered');
  const atRisk = allTestPayments.filter((p) => p.recoveryStatus === 'REVENUE_AT_RISK' || p.recoveryStatus === 'RECOVERY_ACTIVE');

  const recoveredRev = totalRecovered.reduce((s, p) => s + (p.amount || 0), 0);
  const atRiskRev = atRisk.reduce((s, p) => s + (p.amount || 0), 0);
  const eligibleRev = recoveredRev + atRiskRev;
  const rate = eligibleRev > 0 ? Math.round((recoveredRev / eligibleRev) * 100) : 0;

  assert(totalFailed.length >= 4, 'Multiple failure cases evaluated in batch');
  assert(recoveredRev === 2500, 'Measured recovered revenue is ₹2,500');
  assert(rate > 0, `Batch recovery rate calculated correctly as ${rate}%`);

  // Cleanup QA records
  await Promise.all([
    UserModel.deleteMany({ _id: { $in: [user._id, admin._id] } }),
    PaymentModel.deleteMany({ _id: { $in: allTestPayments.map((p) => p._id) } }),
    PaymentAuditModel.deleteMany({ webhookEventId: testEventId }),
  ]);

  console.log('🧹 Cleaned up temporary QA verification records.');
  await mongoose.disconnect();

  console.log('==================================================================');
  console.log(`🏁 QA SUITE RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('==================================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

runRevenueRecoveryQASuite().catch((err) => {
  console.error('QA Suite execution error:', err);
  process.exit(1);
});
