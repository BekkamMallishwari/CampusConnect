import { Router } from 'express';
import { z } from 'zod';
import LostItem from '../models/LostItem';
import { requireAuth, AuthRequest } from '../middleware/authMiddleware';

const router = Router();

const lostFoundBaseSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').optional(),
  itemName: z.string().trim().min(2, 'Item name must be at least 2 characters').optional(),
  description: z.string().trim().min(5, 'Description must be at least 5 characters'),
  category: z.string().trim().min(2, 'Category is required'),
  status: z.enum(['Lost', 'Found']).optional(),
  location: z.string().trim().min(2, 'Location is required').optional(),
  lostLocation: z.string().trim().min(2, 'Location is required').optional(),
  date: z.string().or(z.date()).optional(),
  lostDate: z.string().or(z.date()).optional(),
  contactInfo: z.string().trim().min(2, 'Contact Info is required').optional(),
  contactNumber: z.string().trim().min(2, 'Contact number is required').optional(),
  imageUrl: z.string().optional().or(z.literal('')),
  images: z.array(z.string()).optional(),
});

const createLostItemSchema = lostFoundBaseSchema.refine(
  (data) => Boolean(data.title || data.itemName),
  { message: 'Title or item name is required', path: ['title'] }
);

const updateLostItemSchema = lostFoundBaseSchema.partial();

// GET /api/lost-found
router.get('/', async (req, res, next) => {
  try {
    const { search, category, status, isClaimed, sort } = req.query;
    
    const query: any = {};
    
    if (search) {
      const searchRegex = { $regex: search, $options: 'i' };
      query.$or = [{ itemName: searchRegex }, { description: searchRegex }];
    }
    if (category && category !== 'All') {
      query.category = category;
    }
    if (status && status !== 'All') {
      query.status = status;
    }
    if (isClaimed !== undefined) {
      query.isClaimed = isClaimed === 'true';
    }

    let sortObj: any = { createdAt: -1 }; // newest by default
    if (sort === 'oldest') {
      sortObj = { createdAt: 1 };
    }

    const items = await LostItem.find(query).sort(sortObj).populate('postedBy', 'name email').populate('claimedBy', 'name email');
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

// GET /api/lost-found/my-posts
router.get('/my-posts', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const userId = req.user?.userId;
    const items = await LostItem.find({ postedBy: userId }).sort({ createdAt: -1 }).populate('postedBy', 'name email').populate('claimedBy', 'name email');
    return res.json({ items });
  } catch (error) {
    return next(error);
  }
});

// GET /api/lost-found/:id
router.get('/:id', async (req, res, next) => {
  try {
    const item = await LostItem.findById(req.params.id).populate('postedBy', 'name email').populate('claimedBy', 'name email');
    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }
    return res.json({ item });
  } catch (error) {
    return next(error);
  }
});

// POST /api/lost-found
router.post('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const parsed = createLostItemSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid item details' });
    }

    const userId = req.user?.userId;
    const itemName = parsed.data.itemName || parsed.data.title || 'Untitled Item';
    const lostLocation = parsed.data.lostLocation || parsed.data.location || 'Campus';
    const lostDate = parsed.data.lostDate ? new Date(parsed.data.lostDate) : parsed.data.date ? new Date(parsed.data.date) : new Date();
    const contactNumber = parsed.data.contactNumber || parsed.data.contactInfo || 'N/A';
    const images = parsed.data.images || (parsed.data.imageUrl ? [parsed.data.imageUrl] : []);

    const item = await LostItem.create({
      ...parsed.data,
      itemName,
      lostLocation,
      lostDate,
      contactNumber,
      images,
      imageUrl: images[0] || '',
      postedBy: userId,
    });

    return res.status(201).json({ message: 'Item created successfully', item });
  } catch (error) {
    return next(error);
  }
});

// PUT /api/lost-found/:id
router.put('/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const parsed = updateLostItemSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid item details' });
    }

    const userId = req.user?.userId;
    const item = await LostItem.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }

    if (item.postedBy.toString() !== userId) {
      return res.status(403).json({ message: 'You can only edit your own posts' });
    }

    const updates: Record<string, any> = { ...parsed.data };
    if (parsed.data.title && !parsed.data.itemName) updates.itemName = parsed.data.title;
    if (parsed.data.location && !parsed.data.lostLocation) updates.lostLocation = parsed.data.location;
    if (parsed.data.date && !parsed.data.lostDate) updates.lostDate = new Date(parsed.data.date);
    if (parsed.data.contactInfo && !parsed.data.contactNumber) updates.contactNumber = parsed.data.contactInfo;
    if (parsed.data.imageUrl) {
      updates.imageUrl = parsed.data.imageUrl;
      updates.images = [parsed.data.imageUrl];
    }

    Object.assign(item, updates);
    await item.save();

    return res.json({ message: 'Item updated successfully', item });
  } catch (error) {
    return next(error);
  }
});

// DELETE /api/lost-found/:id
router.delete('/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const userId = req.user?.userId;
    const item = await LostItem.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }

    if (item.postedBy.toString() !== userId) {
      return res.status(403).json({ message: 'You can only delete your own posts' });
    }

    await item.deleteOne();

    return res.json({ message: 'Item deleted successfully' });
  } catch (error) {
    return next(error);
  }
});

// PATCH /api/lost-found/:id/claim
router.patch('/:id/claim', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const userId = req.user?.userId;
    const item = await LostItem.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }

    if (item.postedBy.toString() !== userId) {
      return res.status(403).json({ message: 'Only the author can mark this item as claimed' });
    }

    item.isClaimed = true;
    await item.save();

    return res.json({ message: 'Item marked as claimed', item });
  } catch (error) {
    return next(error);
  }
});

export default router;
