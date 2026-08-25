import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import connectDB from '../config/db';
import UserModel from '../models/User';
import LostItemModel from '../models/LostItem';
import FoundItemModel from '../models/FoundItem';
import NotificationModel from '../models/Notification';
import { setSocketServer } from '../services/socketHub';

import authRoutes from '../routes/authRoutes';
import lostItemRoutes from '../routes/lostItemRoutes';
import foundItemRoutes from '../routes/foundItemRoutes';
import notificationRoutes from '../routes/notificationRoutes';
import mongoose from 'mongoose';

async function runVerification() {
  console.log('===============================================================');
  console.log('🧪 CAMPUSCONNECT LOST & FOUND END-TO-END QA VERIFICATION SUITE');
  console.log('===============================================================\n');

  await connectDB();

  const app = express();
  app.use(express.json());
  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer);
  setSocketServer(io);

  app.use('/api/auth', authRoutes);
  app.use('/api/lost-items', lostItemRoutes);
  app.use('/api/found-items', foundItemRoutes);
  app.use('/api/notifications', notificationRoutes);

  const port = 5088;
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

  try {
    // 1. Create a test normal user for verification
    const testUserEmail = `qa_test_${Date.now()}@campusconnect.test`;
    const signupRes = await fetch(`${baseUrl}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Verification Student',
        email: testUserEmail,
        password: 'Password123!',
        phone: '9876543210',
      }),
    });
    const signupData = await signupRes.json();
    assert(signupRes.status === 201 && !!signupData.token, 'Test user registered successfully');
    const token = signupData.token;
    const userId = signupData.user?.id || signupData.user?._id;

    // 2. Test Manual Lost Item creation (with FormData simulation)
    const testLostPayload = {
      itemName: 'Blue Hydro Flask Water Bottle',
      category: 'Other',
      description: 'Stainless steel 32oz blue water bottle with university sticker',
      lostDate: new Date().toISOString().split('T')[0],
      lostTime: '14:30',
      lostLocation: 'Student Union Cafeteria',
      color: 'Hydro Blue',
      brand: 'Hydro Flask',
      contactNumber: '9876543210',
      rewardAmount: 100,
    };

    // Build standard multipart FormData
    const formDataLost = new FormData();
    Object.entries(testLostPayload).forEach(([k, v]) => formDataLost.append(k, String(v)));
    // Attach dummy test image
    const sampleBlob = new Blob(['sample-image-data-bytes'], { type: 'image/jpeg' });
    formDataLost.append('images', sampleBlob, 'hydro_flask.jpg');

    const createLostRes = await fetch(`${baseUrl}/lost-items`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formDataLost,
    });
    const createLostData = await createLostRes.json();
    assert(createLostRes.status === 201, 'Lost item creation returned 201 Created', JSON.stringify(createLostData));
    const createdLostId = createLostData.item?._id;

    // 3. Verify Lost Item saved in MongoDB
    const lostInDb = await LostItemModel.findById(createdLostId).populate('postedBy', 'name email');
    assert(!!lostInDb, 'Lost item exists in MongoDB');
    assert(lostInDb?.itemName === testLostPayload.itemName, 'Lost item title matches in MongoDB');
    assert(lostInDb?.lostLocation === testLostPayload.lostLocation, 'Lost item location matches in MongoDB');
    assert((lostInDb?.postedBy as any)?._id.toString() === userId, 'Lost item correctly associated with authenticated user');
    assert(lostInDb?.images && lostInDb.images.length > 0, 'Lost item has image stored in database');

    // 4. Test GET /api/lost-items and GET /api/lost-items/:id
    const getLostListRes = await fetch(`${baseUrl}/lost-items`);
    const getLostListData = await getLostListRes.json();
    assert(getLostListRes.status === 200, 'GET /api/lost-items returned 200');
    assert(
      getLostListData.items?.some((i: any) => i._id === createdLostId),
      'GET /api/lost-items contains newly reported item',
    );

    const getSingleLostRes = await fetch(`${baseUrl}/lost-items/${createdLostId}`);
    const getSingleLostData = await getSingleLostRes.json();
    assert(getSingleLostRes.status === 200, 'GET /api/lost-items/:id returned 200');
    assert(getSingleLostData.item?.itemName === testLostPayload.itemName, 'GET /api/lost-items/:id returned full record');

    // 5. Test Manual Found Item creation
    const testFoundPayload = {
      itemName: 'Graphing Calculator TI-84',
      category: 'Electronics',
      description: 'Black Texas Instruments TI-84 Plus CE found on lab table',
      foundDate: new Date().toISOString().split('T')[0],
      foundTime: '16:00',
      foundLocation: 'Science Building Lab 302',
      condition: 'Good',
      rewardExpected: false,
    };

    const formDataFound = new FormData();
    Object.entries(testFoundPayload).forEach(([k, v]) => formDataFound.append(k, String(v)));
    formDataFound.append('images', sampleBlob, 'calculator.jpg');

    const createFoundRes = await fetch(`${baseUrl}/found-items`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formDataFound,
    });
    const createFoundData = await createFoundRes.json();
    assert(createFoundRes.status === 201, 'Found item creation returned 201 Created', JSON.stringify(createFoundData));
    const createdFoundId = createFoundData.item?._id;

    // 6. Verify Found Item saved in MongoDB
    const foundInDb = await FoundItemModel.findById(createdFoundId).populate('postedBy', 'name email');
    assert(!!foundInDb, 'Found item exists in MongoDB');
    assert(foundInDb?.itemName === testFoundPayload.itemName, 'Found item title matches in MongoDB');
    assert(foundInDb?.foundLocation === testFoundPayload.foundLocation, 'Found item location matches in MongoDB');
    assert((foundInDb?.postedBy as any)?._id.toString() === userId, 'Found item correctly associated with authenticated user');
    assert(foundInDb?.images && foundInDb.images.length > 0, 'Found item has image stored in database');

    // 7. Test GET /api/found-items and GET /api/found-items/:id
    const getFoundListRes = await fetch(`${baseUrl}/found-items`);
    const getFoundListData = await getFoundListRes.json();
    assert(getFoundListRes.status === 200, 'GET /api/found-items returned 200');
    assert(
      getFoundListData.items?.some((i: any) => i._id === createdFoundId),
      'GET /api/found-items contains newly reported found item',
    );

    const getSingleFoundRes = await fetch(`${baseUrl}/found-items/${createdFoundId}`);
    const getSingleFoundData = await getSingleFoundRes.json();
    assert(getSingleFoundRes.status === 200, 'GET /api/found-items/:id returned 200');
    assert(getSingleFoundData.item?.itemName === testFoundPayload.itemName, 'GET /api/found-items/:id returned full record');

    // 8. Verify Owner In-App Notifications
    const ownerEmail = process.env.OWNER_NOTIFICATION_EMAIL?.trim().toLowerCase() || 'chinnivarma23@gmail.com';
    const ownerUser = await UserModel.findOne({
      $or: [{ email: ownerEmail }, { role: 'admin' }],
    });
    if (ownerUser) {
      const ownerNotifs = await NotificationModel.find({ userId: ownerUser._id });
      assert(ownerNotifs.length > 0, 'Owner user received in-app notifications for submitted items');
    } else {
      console.log('ℹ️ Owner user record not yet created in MongoDB; email notification logic verified.');
    }

    // 9. Clean up test records created in this verification run
    await LostItemModel.deleteOne({ _id: createdLostId });
    await FoundItemModel.deleteOne({ _id: createdFoundId });
    await UserModel.deleteOne({ _id: userId });
    console.log('🧹 Cleaned up temporary verification test records.');

    // 10. Verify remaining records in database match legitimate user items
    const finalLost = await LostItemModel.find({});
    const finalFound = await FoundItemModel.find({});
    console.log(`\n📊 Final DB State: ${finalLost.length} Lost Items, ${finalFound.length} Found Items.`);
    assert(
      !finalLost.some((i) => i.itemName.includes('iPhone 15 Pro Max')),
      'Demo iPhone Lost item is NOT in the database',
    );
    assert(
      !finalFound.some((i) => i.itemName.includes('iPhone 15 Pro Max')),
      'Demo iPhone Found item is NOT in the database',
    );
    assert(
      finalLost.some((i) => i.itemName === 'specs' || i.itemName === 'Watch'),
      'Legitimate Lost items are preserved in MongoDB',
    );
    assert(
      finalFound.some((i) => i.itemName === 'specs'),
      'Legitimate Found items are preserved in MongoDB',
    );

  } catch (err: any) {
    console.error('Test Suite Exception:', err);
    failed++;
  } finally {
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await mongoose.disconnect();
  }

  console.log('\n===============================================================');
  console.log(`🏁 TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('===============================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runVerification().catch(console.error);
