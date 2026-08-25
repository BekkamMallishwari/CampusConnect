import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import crypto from 'crypto';
import mongoose from 'mongoose';
import connectDB from '../config/db';
import UserModel from '../models/User';
import LostItemModel from '../models/LostItem';
import FoundItemModel from '../models/FoundItem';
import MatchModel from '../models/Match';
import PaymentModel from '../models/Payment';
import NotificationModel from '../models/Notification';
import { setSocketServer } from '../services/socketHub';

import authRoutes from '../routes/authRoutes';
import paymentRoutes from '../routes/paymentRoutes';

async function runTransactionsVerification() {
  console.log('==================================================================');
  console.log('💳 CAMPUSCONNECT TRANSACTION HISTORY & PAYMENT VERIFICATION SUITE');
  console.log('==================================================================\n');

  await connectDB();

  const app = express();
  app.use(express.json());
  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer);
  setSocketServer(io);

  app.use('/api/auth', authRoutes);
  app.use('/api/payments', paymentRoutes);

  const port = 5089;
  await new Promise<void>((resolve) => httpServer.listen(port, resolve));
  const baseUrl = `http://localhost:${port}/api`;

  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, name: string, detail?: string) => {
    if (condition) {
      console.log(`✅ PASS: ${name}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${name} ${detail ? `(${detail})` : ''}`);
      failed++;
    }
  };

  let payerUser: any;
  let finderUser: any;
  let thirdUser: any;
  let adminUser: any;
  let payerToken: string;
  let finderToken: string;
  let thirdToken: string;
  let adminToken: string;
  let testMatch: any;
  let createdPaymentId: string;
  let testLostItem: any;
  let testFoundItem: any;

  try {
    const timestamp = Date.now();

    // 1. Create Payer User
    const payerRes = await fetch(`${baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Alice Payer',
        email: `alice_${timestamp}@campusconnect.test`,
        password: 'Password123!',
        phone: '9876543211',
      }),
    });
    const payerData = await payerRes.json();
    payerToken = payerData.token;
    payerUser = payerData.user;
    assert(payerRes.status === 201, 'Payer user registered');

    // 2. Create Finder User
    const finderRes = await fetch(`${baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bob Finder',
        email: `bob_${timestamp}@campusconnect.test`,
        password: 'Password123!',
        phone: '9876543212',
      }),
    });
    const finderData = await finderRes.json();
    finderToken = finderData.token;
    finderUser = finderData.user;
    assert(finderRes.status === 201, 'Finder user registered');

    // 3. Create Unrelated Third User
    const thirdRes = await fetch(`${baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Charlie Stranger',
        email: `charlie_${timestamp}@campusconnect.test`,
        password: 'Password123!',
        phone: '9876543213',
      }),
    });
    const thirdData = await thirdRes.json();
    thirdToken = thirdData.token;
    thirdUser = thirdData.user;
    assert(thirdRes.status === 201, 'Third unrelated user registered');

    // 4. Create Owner / Admin User
    const adminEmail = process.env.OWNER_NOTIFICATION_EMAIL || 'chinnivarma23@gmail.com';
    let adminDb = await UserModel.findOne({ email: adminEmail.toLowerCase() });
    if (!adminDb) {
      adminDb = await UserModel.create({
        name: 'CampusConnect Admin',
        email: adminEmail.toLowerCase(),
        password: 'AdminPassword123!',
        role: 'admin',
        phone: '9999999999',
      });
    } else {
      adminDb.role = 'admin';
      await adminDb.save();
    }

    const adminLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: adminEmail.toLowerCase(),
        password: 'AdminPassword123!',
      }),
    });
    const adminLoginData = await adminLoginRes.json();
    if (adminLoginData.token) {
      adminToken = adminLoginData.token;
      adminUser = adminLoginData.user;
    } else {
      // Direct sign if password was different
      const jwt = require('jsonwebtoken');
      adminToken = jwt.sign({ userId: adminDb._id.toString(), email: adminDb.email, role: 'admin' }, process.env.JWT_SECRET || 'secret', { expiresIn: '1d' });
      adminUser = adminDb;
    }
    assert(!!adminToken, 'Admin / Owner user authenticated');

    // 5. Setup a matched lost & found item pair
    testLostItem = await LostItemModel.create({
      itemName: 'Scientific Casio FX-991',
      category: 'Electronics',
      description: 'Silver Casio scientific calculator',
      lostDate: new Date(),
      lostLocation: 'Main Library Room 4B',
      contactNumber: '9876543211',
      postedBy: payerUser.id || payerUser._id,
      images: [],
    });

    testFoundItem = await FoundItemModel.create({
      itemName: 'Scientific Casio FX-991',
      category: 'Electronics',
      description: 'Silver Casio calculator found on 4th floor table',
      foundDate: new Date(),
      foundLocation: 'Main Library Room 4B',
      condition: 'Good',
      postedBy: finderUser.id || finderUser._id,
      images: [],
    });

    testMatch = await MatchModel.create({
      lostItemId: testLostItem._id,
      foundItemId: testFoundItem._id,
      lostUserId: payerUser.id || payerUser._id,
      foundUserId: finderUser.id || finderUser._id,
      matchPercentage: 96,
      matchStatus: 'CONFIRMED',
      rewardStatus: 'Accepted',
      rewardAmount: 500,
    });
    assert(!!testMatch._id, 'Confirmed Match with accepted reward established');

    // 6. Test Security: Reject unauthorized fake status creation from frontend
    const testFakeOrderId = `order_fake_${Date.now()}`;
    const testFakePaymentId = `pay_fake_${Date.now()}`;
    const fakeSignature = 'invalid_tampered_signature_12345';

    const fakeVerifyRes = await fetch(`${baseUrl}/payments/verify-payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${payerToken}`,
      },
      body: JSON.stringify({
        razorpay_order_id: testFakeOrderId,
        razorpay_payment_id: testFakePaymentId,
        razorpay_signature: fakeSignature,
        matchId: testMatch._id.toString(),
      }),
    });
    assert(fakeVerifyRes.status === 400 || fakeVerifyRes.status === 500, 'Fake/tampered signature correctly rejected by backend');

    // 7. Test Cryptographically Valid Payment Verification
    const realOrderId = `order_test_${timestamp}`;
    const realPaymentId = `pay_test_${timestamp}`;
    const keySecret = process.env.RAZORPAY_KEY_SECRET || 'MkaAlJXV96bWNepsrUpfFgR4';
    const validSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${realOrderId}|${realPaymentId}`)
      .digest('hex');

    // Pre-create pending payment record
    const pendingPayment = await PaymentModel.create({
      user: payerUser.id || payerUser._id,
      userId: payerUser.id || payerUser._id,
      finderId: finderUser.id || finderUser._id,
      lostUserId: payerUser.id || payerUser._id,
      foundUserId: finderUser.id || finderUser._id,
      matchId: testMatch._id,
      item: testLostItem._id,
      itemModel: 'LostItem',
      amount: 500,
      currency: 'INR',
      razorpayOrderId: realOrderId,
      paymentStatus: 'PENDING',
      status: 'Pending',
      purpose: 'Reward payment for Scientific Casio FX-991',
    });
    createdPaymentId = pendingPayment._id.toString();

    const verifySuccessRes = await fetch(`${baseUrl}/payments/verify-payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${payerToken}`,
      },
      body: JSON.stringify({
        razorpay_order_id: realOrderId,
        razorpay_payment_id: realPaymentId,
        razorpay_signature: validSignature,
        matchId: testMatch._id.toString(),
        paymentId: createdPaymentId,
      }),
    });
    const verifySuccessData = await verifySuccessRes.json();
    assert(verifySuccessRes.status === 200, 'Cryptographically verified payment succeeded with 200 OK');
    assert(verifySuccessData.payment?.paymentStatus === 'SUCCESS', 'Payment status updated to SUCCESS in response');

    // 8. Verify Saved Transaction Record in MongoDB
    const savedTxn = await PaymentModel.findById(createdPaymentId);
    assert(!!savedTxn, 'Transaction saved in MongoDB');
    assert(savedTxn?.paymentStatus === 'SUCCESS', 'Transaction status in DB is SUCCESS');
    assert(savedTxn?.amount === 500, 'Transaction amount matches 500');
    assert(savedTxn?.currency === 'INR', 'Transaction currency is INR');
    assert(!!savedTxn?.transactionId, 'Unique transactionId generated', savedTxn?.transactionId);
    assert(savedTxn?.userName === 'Alice Payer', 'User name stored in transaction');
    assert(savedTxn?.userEmail === `alice_${timestamp}@campusconnect.test`, 'User email stored in transaction');
    assert(savedTxn?.razorpayPaymentId === realPaymentId, 'Gateway payment ID stored');
    assert(savedTxn?.razorpayOrderId === realOrderId, 'Gateway order ID stored');
    assert(!!savedTxn?.date && !!savedTxn?.time, 'Date and time stored in transaction');

    // 9. Test Authorization: Payer sees their transaction
    const payerListRes = await fetch(`${baseUrl}/payments`, {
      headers: { Authorization: `Bearer ${payerToken}` },
    });
    const payerListData = await payerListRes.json();
    assert(payerListRes.status === 200, 'Payer GET /api/payments returned 200');
    assert(
      payerListData.payments?.some((p: any) => p._id === createdPaymentId),
      'Payer can see their completed transaction',
    );

    // 10. Test Authorization: Finder sees their received transaction
    const finderListRes = await fetch(`${baseUrl}/payments`, {
      headers: { Authorization: `Bearer ${finderToken}` },
    });
    const finderListData = await finderListRes.json();
    assert(finderListRes.status === 200, 'Finder GET /api/payments returned 200');
    assert(
      finderListData.payments?.some((p: any) => p._id === createdPaymentId),
      'Finder can see their received transaction',
    );

    // 11. Test Security Isolation: Third unrelated user CANNOT see the transaction
    const thirdListRes = await fetch(`${baseUrl}/payments`, {
      headers: { Authorization: `Bearer ${thirdToken}` },
    });
    const thirdListData = await thirdListRes.json();
    assert(thirdListRes.status === 200, 'Third user GET /api/payments returned 200');
    assert(
      !thirdListData.payments?.some((p: any) => p._id === createdPaymentId),
      'Third user CANNOT see other users transaction (Zero exposure)',
    );

    // 12. Test Security: Third user cannot access single transaction by ID
    const thirdGetByIdRes = await fetch(`${baseUrl}/payments/${createdPaymentId}`, {
      headers: { Authorization: `Bearer ${thirdToken}` },
    });
    assert(thirdGetByIdRes.status === 403, 'Third user blocked with 403 Forbidden when trying to access other users transaction by ID');

    // 13. Test Owner / Admin: Admin sees ALL platform transactions
    const adminListRes = await fetch(`${baseUrl}/payments`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminListData = await adminListRes.json();
    assert(adminListRes.status === 200, 'Admin GET /api/payments returned 200');
    assert(adminListData.isOwnerOrAdmin === true, 'Admin response confirms isOwnerOrAdmin: true');
    assert(
      adminListData.payments?.some((p: any) => p._id === createdPaymentId),
      'Admin / Owner can see all platform transactions',
    );

    // 14. Test Search and Filtering
    const searchRes = await fetch(`${baseUrl}/payments?search=${savedTxn?.transactionId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const searchData = await searchRes.json();
    assert(searchData.payments?.length === 1 && searchData.payments[0]._id === createdPaymentId, 'Search by Transaction ID works');

    // 15. Test PDF Receipt endpoint
    const receiptRes = await fetch(`${baseUrl}/payments/${createdPaymentId}/receipt`, {
      headers: { Authorization: `Bearer ${payerToken}` },
    });
    assert(receiptRes.status === 200, 'Receipt endpoint returned 200 OK');
    assert(receiptRes.headers.get('content-type') === 'application/pdf', 'Receipt is valid PDF');

    // 16. Clean up temporary test data
    await PaymentModel.deleteOne({ _id: createdPaymentId });
    await MatchModel.deleteOne({ _id: testMatch._id });
    await LostItemModel.deleteOne({ _id: testLostItem._id });
    await FoundItemModel.deleteOne({ _id: testFoundItem._id });
    await UserModel.deleteMany({ _id: { $in: [payerUser.id || payerUser._id, finderUser.id || finderUser._id, thirdUser.id || thirdUser._id] } });
    console.log('🧹 Cleaned up temporary test transactions and users.');

  } catch (err: any) {
    console.error('Verification exception:', err);
    failed++;
  } finally {
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await mongoose.disconnect();
  }

  console.log('\n==================================================================');
  console.log(`🏁 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTransactionsVerification().catch(console.error);
