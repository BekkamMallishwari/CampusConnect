import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import '../models/User';
import LostItemModel from '../models/LostItem';
import FoundItemModel from '../models/FoundItem';
import MatchModel from '../models/Match';
import ChatModel from '../models/Chat';
import MessageModel from '../models/Message';
import UserModel from '../models/User';
import connectDB from '../config/db';
import mongoose from 'mongoose';

async function cleanup() {
  console.log('Connecting to MongoDB...');
  await connectDB();

  const demoLostId = new mongoose.Types.ObjectId('6a86afc9ca6972b08696af67');
  const demoFoundId = new mongoose.Types.ObjectId('6a86afc9ca6972b08696af6b');

  // Verify records before removal
  const demoLost = await LostItemModel.findById(demoLostId);
  console.log('Demo Lost Item found:', demoLost ? `${demoLost.itemName} (ID: ${demoLost._id})` : 'None');

  const demoFound = await FoundItemModel.findById(demoFoundId);
  console.log('Demo Found Item found:', demoFound ? `${demoFound.itemName} (ID: ${demoFound._id})` : 'None');

  if (demoLost) {
    await LostItemModel.deleteOne({ _id: demoLostId });
    console.log('✅ Deleted demo Lost Item:', demoLostId.toString());
  }

  if (demoFound) {
    await FoundItemModel.deleteOne({ _id: demoFoundId });
    console.log('✅ Deleted demo Found Item:', demoFoundId.toString());
  }

  // Delete test matches/chats specifically for these demo items if any
  const matches = await MatchModel.find({
    $or: [{ lostItemId: demoLostId }, { foundItemId: demoFoundId }],
  });
  const matchIds = matches.map((m: any) => m._id);
  if (matchIds.length > 0) {
    await MatchModel.deleteMany({ _id: { $in: matchIds } });
    console.log(`✅ Deleted ${matchIds.length} demo match records`);
  }

  const chats = await ChatModel.find({
    $or: [{ itemId: { $in: [demoLostId, demoFoundId] } }, { matchId: { $in: matchIds } }],
  });
  const chatIds = chats.map((c: any) => c._id);
  if (chatIds.length > 0) {
    await MessageModel.deleteMany({ chatId: { $in: chatIds } });
    await ChatModel.deleteMany({ _id: { $in: chatIds } });
    console.log(`✅ Deleted ${chatIds.length} demo chat/message records`);
  }

  // Clean up the temporary QA users if they exist
  const qaUserIds = ['6a86afc8ca6972b08696af60', '6a86afc8ca6972b08696af62'];
  const deletedUsers = await UserModel.deleteMany({
    _id: { $in: qaUserIds.map((id) => new mongoose.Types.ObjectId(id)) },
  });
  console.log(`✅ Deleted QA users: ${deletedUsers.deletedCount}`);

  // List all remaining items to ensure legitimate items are untouched
  const remainingLost = await LostItemModel.find({}).populate('postedBy', 'name email');
  console.log('\n--- REMAINING LOST ITEMS (MUST BE LEGITIMATE RECORDS) ---');
  remainingLost.forEach((item: any) => {
    console.log(`- [${item._id}] "${item.itemName}" (${item.category}) | Posted by: ${item.postedBy?.name} <${item.postedBy?.email}>`);
  });

  const remainingFound = await FoundItemModel.find({}).populate('postedBy', 'name email');
  console.log('\n--- REMAINING FOUND ITEMS (MUST BE LEGITIMATE RECORDS) ---');
  remainingFound.forEach((item: any) => {
    console.log(`- [${item._id}] "${item.itemName}" (${item.category}) | Posted by: ${item.postedBy?.name} <${item.postedBy?.email}>`);
  });

  await mongoose.disconnect();
  console.log('\nCleanup finished successfully.');
}

cleanup().catch((err) => {
  console.error('Cleanup error:', err);
  process.exit(1);
});
