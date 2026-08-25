import { Router, Response, NextFunction } from 'express';
import { SortOrder } from 'mongoose';
import { z } from 'zod';
import LostItemModel from '../models/LostItem';
import ChatModel from '../models/Chat';
import UserModel from '../models/User';
import NotificationModel from '../models/Notification';
import { requireAuth, AuthRequest } from '../middleware/authMiddleware';
import { upload } from '../services/cloudinaryService';
import { deleteStoredLostFoundImage, storeLostFoundImages } from '../services/lostFoundImageService';
import { sendLostItemReportEmail, sendOwnerNewItemReportEmail } from '../services/emailService';
import { POINTS, awardPoints } from '../services/rewardService';
import { emitToUser } from '../services/socketHub';
import { triggerMatchingForLostItem } from '../services/matchingService';

const router = Router();
const uploadLostItemImages = upload.array('images', 5);

const CATEGORIES = ['Electronics', 'Wallets', 'Keys', 'IDs/Documents', 'Clothing', 'Books', 'Accessories', 'Other'] as const;

export const lostItemBaseSchema = z.object({
  itemName: z.string().trim().min(1, 'Please enter the item name'),
  category: z.enum(CATEGORIES),
  description: z.string().trim().min(5, 'Description must be at least 5 characters'),
  lostDate: z.string(),
  lostTime: z.string().optional(),
  lostLocation: z.string().trim().min(2, 'Location is required'),
  color: z.string().optional(),
  brand: z.string().optional(),
  additionalNotes: z.string().optional(),
  contactNumber: z.string().trim().min(7, 'Contact number is required'),
  rewardAmount: z.preprocess((v) => {
    if (v === '' || v === undefined || v === null || Number.isNaN(Number(v))) return 0;
    return Number(v);
  }, z.number().min(0).default(0)).optional(),
  existingImageUrls: z.union([z.string(), z.array(z.string())]).optional(),
  existingImagePublicIds: z.union([z.string(), z.array(z.string())]).optional(),
});

export const createLostItemSchema = lostItemBaseSchema.refine((data) => {
  if (data.category === 'Other') {
    return typeof data.itemName === 'string' && data.itemName.trim().length >= 1;
  }
  return true;
}, {
  message: 'Please enter the item name.',
  path: ['itemName'],
});

export const updateLostItemSchema = lostItemBaseSchema.partial().refine((data) => {
  if (data.category === 'Other' && data.itemName !== undefined) {
    return typeof data.itemName === 'string' && data.itemName.trim().length >= 1;
  }
  return true;
}, {
  message: 'Please enter the item name.',
  path: ['itemName'],
});

const parseStringArray = (value?: string | string[]): string[] => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
  }
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
      : typeof value === 'string' && value.trim().length > 0 ? [value.trim()] : [];
  } catch {
    return typeof value === 'string' && value.trim().length > 0 ? [value.trim()] : [];
  }
};

// GET /api/lost-items
router.get('/', async (req, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { search, category, status, sort } = req.query;
    const query: Record<string, unknown> = { isActive: true };

    if (search && typeof search === 'string' && search.trim().length > 0) {
      const searchRegex = { $regex: search.trim(), $options: 'i' };
      query.$or = [
        { itemName: searchRegex },
        { description: searchRegex },
        { category: searchRegex },
        { brand: searchRegex },
        { lostLocation: searchRegex },
        { color: searchRegex },
      ];
    }

    if (category && category !== 'All' && CATEGORIES.includes(category as any)) query.category = category;
    if (status && ['Pending', 'Matched', 'Returned'].includes(status as string)) query.status = status;
    const sortObj: Record<string, SortOrder> = sort === 'oldest' ? { createdAt: 1 } : { createdAt: -1 };
    const items = await LostItemModel.find(query).sort(sortObj).populate('postedBy', 'name email avatar phone');
    res.json({ items });
  } catch (error) {
    next(error);
  }
});

// GET /api/lost-items/my-items
router.get('/my-items', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const items = await LostItemModel.find({ postedBy: req.user?.userId }).sort({ createdAt: -1 }).populate('postedBy', 'name email avatar phone');
    res.json({ items });
  } catch (error) {
    next(error);
  }
});

// GET /api/lost-items/:id
router.get('/:id', async (req, res: Response, next: NextFunction): Promise<void> => {
  try {
    const item = await LostItemModel.findById(req.params.id).populate('postedBy', 'name email avatar phone collegeName');
    if (!item) {
      res.status(404).json({ message: 'Item not found' });
      return;
    }
    res.json({ item });
  } catch (error) {
    next(error);
  }
});

// POST /api/lost-items
router.post(
  '/',
  requireAuth,
  uploadLostItemImages,
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = createLostItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid item details' });
        return;
      }
      const files = (req.files as Express.Multer.File[] | undefined) || [];
      const uploadedImages = files.length > 0 ? await storeLostFoundImages(req, files) : [];
      const existingImageUrls = parseStringArray(parsed.data.existingImageUrls);
      const existingImagePublicIds = parseStringArray(parsed.data.existingImagePublicIds);
      const images = [...existingImageUrls, ...uploadedImages.map((entry) => entry.imageUrl)];
      const imagePublicIds = [...existingImagePublicIds, ...uploadedImages.map((entry) => entry.imagePublicId)];

      const item = await LostItemModel.create({
        ...parsed.data,
        imageUrl: images[0] || '',
        imagePublicId: imagePublicIds[0] || '',
        imagePublicIds,
        images,
        postedBy: req.user?.userId,
        lostDate: new Date(parsed.data.lostDate),
      });
      const populatedItem = await item.populate('postedBy', 'name email avatar phone');
      await awardPoints(req.user!.userId, POINTS.lostReport);

      // Trigger AI matching asynchronously against active found items
      triggerMatchingForLostItem(item, req.user!.userId).catch((err) =>
        console.error('[Matching] Error during auto-match for lost item:', err),
      );

      // Send confirmation email to reporter and alert to owner asynchronously (non-blocking)
      UserModel.findById(req.user?.userId)
        .then(async (user) => {
          if (user) {
            const formattedDate = new Date(item.lostDate).toLocaleDateString('en-IN', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            });
            const primaryImageUrl = item.images?.[0] || item.imageUrl || undefined;

            // 1. Reporter confirmation email
            sendLostItemReportEmail({
              userName: user.name,
              userEmail: user.email,
              itemName: item.itemName,
              category: item.category,
              description: item.description,
              lostLocation: item.lostLocation,
              lostDate: formattedDate,
              imageUrl: primaryImageUrl,
              itemId: (item._id as { toString(): string }).toString(),
            }).catch((e) => console.error('[Email] Lost item report email error:', e));

            // 2. Project Owner notification email
            sendOwnerNewItemReportEmail({
              itemType: 'Lost',
              itemName: item.itemName,
              category: item.category,
              description: item.description,
              location: item.lostLocation,
              date: formattedDate,
              reporterName: user.name,
              reporterEmail: user.email,
              itemId: (item._id as { toString(): string }).toString(),
              imageUrl: primaryImageUrl,
            }).catch((e) => console.error('[Email] Owner lost item notification email error:', e));

            // 3. Project Owner in-app notification & Socket.IO broadcast
            try {
              const ownerEmail = process.env.OWNER_NOTIFICATION_EMAIL?.trim().toLowerCase() || 'chinnivarma23@gmail.com';
              const ownerUser = await UserModel.findOne({
                $or: [{ email: ownerEmail }, { role: 'admin' }],
              });

              if (ownerUser && ownerUser._id.toString() !== user._id.toString()) {
                const notif = await NotificationModel.create({
                  userId: ownerUser._id,
                  type: 'Item',
                  title: 'New Lost Item Reported',
                  message: `${user.name} (${user.email}) reported lost item: "${item.itemName}" at ${item.lostLocation}.`,
                  relatedId: item._id as any,
                  relatedModel: 'LostItem',
                });
                emitToUser(ownerUser._id.toString(), 'notification:new', {
                  _id: notif._id,
                  title: notif.title,
                  message: notif.message,
                  type: notif.type,
                  createdAt: notif.createdAt,
                  isRead: false,
                });
              }
            } catch (notifErr) {
              console.error('[Notification] Owner in-app notification error:', notifErr);
            }
          }
        })
        .catch((e) => console.error('[Email] Failed to fetch user for lost item email:', e));

      res.status(201).json({ message: 'Lost item reported successfully', item: populatedItem });
    } catch (error) {
      next(error);
    }
  },
);

// PUT /api/lost-items/:id
router.put(
  '/:id',
  requireAuth,
  uploadLostItemImages,
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const item = await LostItemModel.findById(req.params.id);
      if (!item) {
        res.status(404).json({ message: 'Item not found' });
        return;
      }
      if (item.postedBy.toString() !== req.user?.userId) {
        res.status(403).json({ message: 'You can only edit your own reports' });
        return;
      }
      const parsed = updateLostItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ message: parsed.error.issues[0]?.message || 'Invalid data' });
        return;
      }

      const files = (req.files as Express.Multer.File[] | undefined) || [];
      const uploadedImages = files.length > 0 ? await storeLostFoundImages(req, files) : [];
      const existingImageUrls = parseStringArray(parsed.data.existingImageUrls);
      const existingImagePublicIds = parseStringArray(parsed.data.existingImagePublicIds);

      const previousImageIds = item.imagePublicIds && item.imagePublicIds.length > 0
        ? item.imagePublicIds
        : item.imagePublicId
          ? [item.imagePublicId]
          : [];
      const previousImageUrls = item.images && item.images.length > 0
        ? item.images
        : item.imageUrl
          ? [item.imageUrl]
          : [];

      const shouldReplaceImages =
        files.length > 0 ||
        parsed.data.existingImageUrls !== undefined ||
        parsed.data.existingImagePublicIds !== undefined;

      const nextImageUrls = shouldReplaceImages
        ? [...existingImageUrls, ...uploadedImages.map((entry) => entry.imageUrl)]
        : previousImageUrls;
      const nextImagePublicIds = shouldReplaceImages
        ? [...existingImagePublicIds, ...uploadedImages.map((entry) => entry.imagePublicId)]
        : previousImageIds;

      if (shouldReplaceImages) {
        const removedPublicIds = previousImageIds.filter((id: string) => !nextImagePublicIds.includes(id));
        await Promise.all(removedPublicIds.map((identifier: string) => deleteStoredLostFoundImage(identifier)));
      }

      Object.assign(item, parsed.data);
      if (parsed.data.lostDate) item.lostDate = new Date(parsed.data.lostDate);
      item.images = nextImageUrls;
      item.imagePublicIds = nextImagePublicIds;
      item.imageUrl = nextImageUrls[0] || '';
      item.imagePublicId = nextImagePublicIds[0] || '';
      await item.save();
      const populatedItem = await item.populate('postedBy', 'name email avatar phone');
      res.json({ message: 'Item updated successfully', item: populatedItem });
    } catch (error) {
      next(error);
    }
  },
);

// DELETE /api/lost-items/:id
router.delete('/:id', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const item = await LostItemModel.findById(req.params.id);
    if (!item) {
      res.status(404).json({ message: 'Item not found' });
      return;
    }
    if (item.postedBy.toString() !== req.user?.userId) {
      res.status(403).json({ message: 'You can only delete your own reports' });
      return;
    }

    const imageIdentifiers = item.imagePublicIds && item.imagePublicIds.length > 0
      ? item.imagePublicIds
      : item.imagePublicId
        ? [item.imagePublicId]
        : [];
    await Promise.all(imageIdentifiers.map((identifier: string) => deleteStoredLostFoundImage(identifier)));
    item.isActive = false;
    await item.save();
    res.json({ message: 'Item removed successfully' });
  } catch (error) {
    next(error);
  }
});

// POST /api/lost-items/:id/mark-returned
router.post('/:id/mark-returned', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const item = await LostItemModel.findById(req.params.id);
    if (!item) {
      res.status(404).json({ message: 'Item not found' });
      return;
    }
    if (item.postedBy.toString() !== req.user?.userId) {
      res.status(403).json({ message: 'Only the owner can mark this item as returned' });
      return;
    }
    if (item.status === 'Returned') {
      res.json({ message: 'This item has already been returned.', item });
      return;
    }

    item.status = 'Returned';
    item.isActive = false;
    item.returnedAt = new Date();
    await item.save();

    await ChatModel.updateMany(
      { itemId: item._id, kind: 'conversation' },
      { isClosed: true, closedAt: new Date() },
    );

    const chats = await ChatModel.find({ itemId: item._id, kind: 'conversation' }).select('requesterId');
    await Promise.all(
      chats.map(async (chat) => {
        if (!chat.requesterId) return;
        await NotificationModel.create({
          userId: chat.requesterId,
          type: 'Item',
          title: 'Item returned',
          message: `The item "${item.itemName}" has been marked as returned.`,
          relatedId: item._id as any,
          relatedModel: 'LostItem',
        });
        emitToUser(chat.requesterId.toString(), 'notification:new', {
          title: 'Item returned',
          message: `The item "${item.itemName}" has been marked as returned.`,
          type: 'Item',
          createdAt: new Date().toISOString(),
          isRead: false,
        });
      }),
    );

    await awardPoints(req.user!.userId, POINTS.returnedItem);
    res.json({ message: 'Item marked as returned', item });
  } catch (error) {
    next(error);
  }
});

export default router;
