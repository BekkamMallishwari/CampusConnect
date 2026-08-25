import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import LostItemModel from '../models/LostItem';
import FoundItemModel from '../models/FoundItem';
import UserModel from '../models/User';
import {
  lostItemBaseSchema,
  createLostItemSchema,
  updateLostItemSchema,
} from '../routes/lostItemRoutes';
import {
  foundItemBaseSchema,
  createFoundItemSchema,
  updateFoundItemSchema,
} from '../routes/foundItemRoutes';

async function runTests() {
  console.log('--- Starting Image Flow & Schema Validation Tests ---\n');
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, testName: string) => {
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${testName}`);
      failed++;
    }
  };

  // TEST 1: Zod schema partial() checks
  console.log('1. Testing Zod Schemas & Partial Extensions:');
  try {
    const lostPartial = lostItemBaseSchema.partial();
    assert(typeof lostPartial.safeParse === 'function', 'lostItemBaseSchema.partial() succeeds without refinement errors');

    const foundPartial = foundItemBaseSchema.partial();
    assert(typeof foundPartial.safeParse === 'function', 'foundItemBaseSchema.partial() succeeds without refinement errors');

    const parsedUpdateLost = updateLostItemSchema.safeParse({ itemName: 'New Title' });
    assert(parsedUpdateLost.success === true, 'updateLostItemSchema.safeParse valid partial payload');

    const parsedUpdateFound = updateFoundItemSchema.safeParse({ condition: 'Fair' });
    assert(parsedUpdateFound.success === true, 'updateFoundItemSchema.safeParse valid partial payload');
  } catch (err: any) {
    assert(false, `Zod schema error: ${err.message}`);
  }

  // Set up in-memory MongoDB
  console.log('\n2. Initializing In-Memory MongoDB Server...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const testUser = await UserModel.create({
    name: 'Campus Tester',
    email: 'tester@campus.edu',
    password: 'Password123!',
    phone: '9876543210',
  });

  // TEST 2: Lost Item with Single Image
  console.log('\n3. Testing Lost Item with Single Image:');
  const singleLostImg = 'https://res.cloudinary.com/demo/image/upload/v12345/campusconnect/lost-found/item_1.jpg';
  const lostItem1 = await LostItemModel.create({
    itemName: 'Lost AirPods Pro',
    category: 'Electronics',
    description: 'White AirPods Pro case with silicone cover',
    lostDate: new Date(),
    lostLocation: 'Library 2nd Floor',
    contactNumber: '9876543210',
    postedBy: testUser._id,
    imageUrl: singleLostImg,
    images: [singleLostImg],
    imagePublicId: 'campusconnect/lost-found/item_1',
    imagePublicIds: ['campusconnect/lost-found/item_1'],
  });

  const fetchedLost1 = await LostItemModel.findById(lostItem1._id);
  assert(fetchedLost1?.imageUrl === singleLostImg, 'Lost item primary imageUrl is set correctly');
  assert(Array.isArray(fetchedLost1?.images) && fetchedLost1.images[0] === singleLostImg, 'Lost item images array contains the image');
  
  const jsonLost1 = fetchedLost1?.toJSON();
  assert(jsonLost1?.imageUrl === singleLostImg, 'toJSON retains imageUrl');
  assert(Array.isArray(jsonLost1?.images) && jsonLost1.images.length === 1, 'toJSON retains images array');

  // TEST 3: Lost Item with Multiple Images
  console.log('\n4. Testing Lost Item with Multiple Images:');
  const multiLostImgs = [
    'https://res.cloudinary.com/demo/image/upload/v12345/campusconnect/lost-found/item_m1.jpg',
    'https://res.cloudinary.com/demo/image/upload/v12345/campusconnect/lost-found/item_m2.jpg',
    'https://res.cloudinary.com/demo/image/upload/v12345/campusconnect/lost-found/item_m3.jpg',
  ];
  const lostItemMulti = await LostItemModel.create({
    itemName: 'Black HP Laptop Bag',
    category: 'Accessories',
    description: 'Black laptop bag containing notebooks and charger',
    lostDate: new Date(),
    lostLocation: 'Cafeteria',
    contactNumber: '9876543210',
    postedBy: testUser._id,
    imageUrl: multiLostImgs[0],
    images: multiLostImgs,
    imagePublicIds: ['id_1', 'id_2', 'id_3'],
  });

  const fetchedLostMulti = await LostItemModel.findById(lostItemMulti._id);
  assert(fetchedLostMulti?.imageUrl === multiLostImgs[0], 'Lost item primary imageUrl matches first image in multi-image list');
  assert(fetchedLostMulti?.images?.length === 3, 'Lost item images array contains all 3 images');
  assert(fetchedLostMulti?.images[1] === multiLostImgs[1] && fetchedLostMulti?.images[2] === multiLostImgs[2], 'Lost item all images preserved');

  // TEST 4: Found Item with Single & Multiple Images
  console.log('\n5. Testing Found Item with Multiple Images:');
  const multiFoundImgs = [
    'https://res.cloudinary.com/demo/image/upload/v12345/campusconnect/lost-found/found_1.jpg',
    'https://res.cloudinary.com/demo/image/upload/v12345/campusconnect/lost-found/found_2.jpg',
  ];
  const foundItemMulti = await FoundItemModel.create({
    itemName: 'Blue Water Bottle',
    category: 'Accessories',
    description: 'Stainless steel blue water bottle with stickers',
    foundDate: new Date(),
    foundLocation: 'Gymnasium',
    condition: 'Good',
    postedBy: testUser._id,
    imageUrl: multiFoundImgs[0],
    images: multiFoundImgs,
    imagePublicIds: ['fid_1', 'fid_2'],
  });

  const fetchedFoundMulti = await FoundItemModel.findById(foundItemMulti._id);
  assert(fetchedFoundMulti?.imageUrl === multiFoundImgs[0], 'Found item primary imageUrl matches first image');
  assert(fetchedFoundMulti?.images?.length === 2, 'Found item images array contains all 2 images');

  const jsonFoundMulti = fetchedFoundMulti?.toJSON();
  assert(jsonFoundMulti?.imageUrl === multiFoundImgs[0], 'Found item toJSON returns correct imageUrl');
  assert(jsonFoundMulti?.images?.length === 2, 'Found item toJSON returns all images');

  // TEST 5: Edge Case - item created with only imageUrl (legacy/single url) gets converted to images array
  console.log('\n6. Testing Serialization with Only imageUrl:');
  const legacyLost = await LostItemModel.create({
    itemName: 'Student ID Card',
    category: 'IDs/Documents',
    description: 'ID card found near gate 3',
    lostDate: new Date(),
    lostLocation: 'Main Gate',
    contactNumber: '9876543210',
    postedBy: testUser._id,
    imageUrl: 'https://res.cloudinary.com/demo/image/upload/v12345/id_card.jpg',
    images: [],
  });

  const jsonLegacy = legacyLost.toJSON();
  assert(jsonLegacy.imageUrl === 'https://res.cloudinary.com/demo/image/upload/v12345/id_card.jpg', 'Legacy item retains imageUrl');
  assert(Array.isArray(jsonLegacy.images) && jsonLegacy.images.length === 1 && jsonLegacy.images[0] === jsonLegacy.imageUrl, 'Legacy item toJSON populates images array from imageUrl');

  // TEST 6: Update Item with new images
  console.log('\n7. Testing Update Item with New Images:');
  const updatedImages = [
    'https://res.cloudinary.com/demo/image/upload/v12345/campusconnect/lost-found/updated_1.jpg',
    'https://res.cloudinary.com/demo/image/upload/v12345/campusconnect/lost-found/updated_2.jpg',
  ];
  lostItem1.images = updatedImages;
  lostItem1.imageUrl = updatedImages[0];
  await lostItem1.save();

  const refreshedLost1 = await LostItemModel.findById(lostItem1._id);
  assert(refreshedLost1?.imageUrl === updatedImages[0], 'Updated lost item imageUrl is updated');
  assert(refreshedLost1?.images?.length === 2 && refreshedLost1.images[1] === updatedImages[1], 'Updated lost item images array contains new images');

  // Clean up
  await mongoose.disconnect();
  await mongod.stop();

  console.log('\n====================================================');
  console.log(`RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================\n');

  if (failed > 0) process.exit(1);
}

runTests().catch((e) => {
  console.error('Test runner encountered fatal error:', e);
  process.exit(1);
});
