import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
import mongoose from 'mongoose';
import crypto from 'crypto';
import connectDB from '../config/db';
import UserModel from '../models/User';
import LostItemModel from '../models/LostItem';
import FoundItemModel from '../models/FoundItem';
import MatchModel from '../models/Match';
import PaymentModel from '../models/Payment';
import RewardModel from '../models/Reward';
import NotificationModel from '../models/Notification';
import { analyzeTransaction } from '../services/aiFinanceAgentService';
import { markPaymentRecovered } from '../services/financeActionEngine';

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

async function runQA() {
  console.log('==================================================================');
  console.log('🚀 RUNNING AI FINANCE INTELLIGENCE & RECOVERY QA TEST SUITE');
  console.log('==================================================================');

  await connectDB();

  const timestamp = Date.now();
  const testPayerEmail = `payer_ai_${timestamp}@campusconnect.test`;
  const testFinderEmail = `finder_ai_${timestamp}@campusconnect.test`;

  // 1. Create Test Users
  const [payer, finder] = await Promise.all([
    UserModel.create({
      name: 'AI Test Payer',
      email: testPayerEmail,
      password: 'password123',
      phone: '9876543301',
      role: 'user',
    }),
    UserModel.create({
      name: 'AI Test Finder',
      email: testFinderEmail,
      password: 'password123',
      phone: '9876543302',
      role: 'user',
    }),
  ]);

  assert(Boolean(payer._id && finder._id), 'Test users registered for AI Finance suite');

  // 2. Create Items and Match
  const lostItem = await LostItemModel.create({
    postedBy: payer._id,
    itemName: 'Scientific Calculator fx-991EX',
    category: 'Electronics',
    description: 'Black scientific calculator left in library',
    lostLocation: 'Main Library 2nd Floor',
    lostDate: new Date(),
    contactNumber: '9876543301',
    status: 'Matched',
  });

  const foundItem = await FoundItemModel.create({
    postedBy: finder._id,
    itemName: 'Casio Calculator',
    category: 'Electronics',
    description: 'Casio scientific calculator found on desk',
    foundLocation: 'Main Library',
    foundDate: new Date(),
    condition: 'Good',
    contactNumber: '9876543302',
    status: 'Matched',
  });

  const match = await MatchModel.create({
    lostItemId: lostItem._id,
    foundItemId: foundItem._id,
    lostUserId: payer._id,
    foundUserId: finder._id,
    matchPercentage: 92,
    matchStatus: 'CONFIRMED',
    rewardAmount: 350,
    rewardStatus: 'Accepted',
  });

  assert(Boolean(match._id), 'Confirmed match established for reward transaction testing');

  // 3. Test Standard Successful Payment & AI Analysis
  const successPayment = await PaymentModel.create({
    user: payer._id,
    userId: payer._id,
    userName: payer.name,
    userEmail: payer.email,
    finderId: finder._id,
    receiverName: finder.name,
    receiverEmail: finder.email,
    matchId: match._id,
    amount: 350,
    currency: 'INR',
    paymentStatus: 'SUCCESS',
    status: 'Completed',
    type: 'PAYMENT',
    serviceType: 'LOST_FOUND_REWARD',
    purpose: 'Reward payment for "Scientific Calculator"',
    razorpayOrderId: `order_test_succ_${timestamp}`,
    razorpayPaymentId: `pay_test_succ_${timestamp}`,
    paidAt: new Date(),
  });

  const successAnalysis = await analyzeTransaction(successPayment._id);
  assert(Boolean(successAnalysis), 'AI Finance Agent successfully analyzed standard payment');
  assert(successAnalysis?.riskLevel === 'low', 'Standard verified payment classified as LOW risk', successAnalysis);
  assert(successAnalysis?.category === 'successful_payment', 'AI Category is successful_payment');
  assert(successAnalysis?.recommendation === 'none', 'Recommendation is none for successful payment');

  const refreshedSuccess = await PaymentModel.findById(successPayment._id);
  assert(refreshedSuccess?.aiAnalyzed === true, 'aiAnalyzed flag persisted to MongoDB');
  assert(Boolean(refreshedSuccess?.aiReason), 'AI plain-language explanation generated and stored');

  // 4. Test Payment Failure Diagnostics & Recovery Status
  const failedPayment = await PaymentModel.create({
    user: payer._id,
    userId: payer._id,
    userName: payer.name,
    userEmail: payer.email,
    finderId: finder._id,
    receiverName: finder.name,
    receiverEmail: finder.email,
    matchId: match._id,
    amount: 350,
    currency: 'INR',
    paymentStatus: 'FAILED',
    status: 'Failed',
    type: 'PAYMENT',
    serviceType: 'LOST_FOUND_REWARD',
    purpose: 'Reward payment for "Scientific Calculator"',
    failureReason: 'Bank gateway timeout during 3D Secure verification',
    razorpayOrderId: `order_test_fail_${timestamp}`,
  });

  const failureAnalysis = await analyzeTransaction(failedPayment._id);
  assert(Boolean(failureAnalysis), 'AI Finance Agent successfully analyzed failed payment');
  assert(failureAnalysis?.category === 'temporary_payment_failure', 'Classified as temporary_payment_failure');
  assert(failureAnalysis?.recommendation === 'retry_payment', 'AI recommended retry_payment');
  assert(
    failureAnalysis?.recoveryStatus === 'unrecovered' ||
      failureAnalysis?.recoveryStatus === 'REVENUE_AT_RISK' ||
      failureAnalysis?.recoveryStatus === 'RECOVERY_ACTIVE',
    'Recovery status initialized to at-risk/unrecovered',
  );

  // Verify student recovery notification created
  const recoveryNotification = await NotificationModel.findOne({
    userId: payer._id,
    type: 'Payment',
    $or: [{ title: { $regex: /Payment/i } }, { title: { $regex: /Retry/i } }],
  });
  assert(Boolean(recoveryNotification), 'Action Engine dispatched student recovery in-app notification');

  // 5. Test High-Velocity Failure Anomaly Detection
  const fail2 = await PaymentModel.create({
    user: payer._id,
    userId: payer._id,
    userName: payer.name,
    userEmail: payer.email,
    amount: 350,
    currency: 'INR',
    paymentStatus: 'FAILED',
    status: 'Failed',
    type: 'PAYMENT',
    razorpayOrderId: `order_test_fail2_${timestamp}`,
  });

  const fail3 = await PaymentModel.create({
    user: payer._id,
    userId: payer._id,
    userName: payer.name,
    userEmail: payer.email,
    amount: 350,
    currency: 'INR',
    paymentStatus: 'FAILED',
    status: 'Failed',
    type: 'PAYMENT',
    razorpayOrderId: `order_test_fail3_${timestamp}`,
  });

  const anomalyAnalysis = await analyzeTransaction(fail3._id);
  assert(Boolean(anomalyAnalysis), 'AI Finance Agent analyzed rapid repeat failure');
  assert(anomalyAnalysis?.anomalyDetected === true, 'Anomaly detected for repeated payment failure storm');
  assert(Number(anomalyAnalysis?.riskScore) >= 70, 'Elevated risk score calculated for failure storm', anomalyAnalysis?.riskScore);

  // 6. Test Revenue Recovery Flow
  const retryPayment = await PaymentModel.create({
    user: payer._id,
    userId: payer._id,
    userName: payer.name,
    userEmail: payer.email,
    finderId: finder._id,
    receiverName: finder.name,
    receiverEmail: finder.email,
    matchId: match._id,
    amount: 350,
    currency: 'INR',
    paymentStatus: 'SUCCESS',
    status: 'Completed',
    type: 'PAYMENT',
    razorpayOrderId: `order_test_retry_${timestamp}`,
    razorpayPaymentId: `pay_test_retry_${timestamp}`,
    paidAt: new Date(),
  });

  const recoverySuccess = await markPaymentRecovered(failedPayment._id, retryPayment._id);
  assert(recoverySuccess === true, 'markPaymentRecovered executed successfully');

  const refreshedFailed = await PaymentModel.findById(failedPayment._id);
  assert(
    refreshedFailed?.recoveryStatus === 'recovered' || refreshedFailed?.recoveryStatus === 'RECOVERED',
    'Failed payment updated to recoveryStatus: recovered',
  );
  assert(refreshedFailed?.recoveredByPaymentId?.toString() === retryPayment._id.toString(), 'RecoveredByPaymentId linked');

  const recoveryCompletedNotif = await NotificationModel.findOne({
    userId: payer._id,
    type: 'Payment',
    title: { $regex: /Recovered/i },
  });
  assert(Boolean(recoveryCompletedNotif), 'Action Engine dispatched payment recovered notification');

  // 7. Test Anomaly on Signature Mismatch
  const fraudPayment = await PaymentModel.create({
    user: payer._id,
    userId: payer._id,
    userName: payer.name,
    userEmail: payer.email,
    amount: 15000,
    currency: 'INR',
    paymentStatus: 'FAILED',
    status: 'Failed',
    failureReason: 'Cryptographic signature mismatch during verification',
    razorpayOrderId: `order_test_tamper_${timestamp}`,
  });

  const fraudAnalysis = await analyzeTransaction(fraudPayment._id);
  assert(fraudAnalysis?.riskLevel === 'high', 'Signature tampering classified as HIGH risk', fraudAnalysis?.riskLevel);
  assert(fraudAnalysis?.action === 'notify_admin', 'Action Engine flagged transaction for admin alert');

  // Cleanup QA artifacts
  await Promise.all([
    UserModel.deleteMany({ _id: { $in: [payer._id, finder._id] } }),
    LostItemModel.deleteMany({ _id: lostItem._id }),
    FoundItemModel.deleteMany({ _id: foundItem._id }),
    MatchModel.deleteMany({ _id: match._id }),
    PaymentModel.deleteMany({
      _id: { $in: [successPayment._id, failedPayment._id, fail2._id, fail3._id, retryPayment._id, fraudPayment._id] },
    }),
    NotificationModel.deleteMany({ userId: payer._id }),
  ]);

  console.log('🧹 Cleaned up temporary QA verification records.');
  await mongoose.disconnect();

  console.log('==================================================================');
  console.log(`🏁 TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('==================================================================');

  if (failCount > 0) {
    process.exit(1);
  }
}

runQA().catch((err) => {
  console.error('QA Execution error:', err);
  process.exit(1);
});
