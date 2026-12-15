import { Router } from 'express';
import { z } from 'zod';
import { Address } from '../models/Address';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const addressSchema = z.object({
  cityId: z.string(),
  label: z.string().min(1).max(30).default('Home'),
  recipientName: z.string().max(80).default(''),
  recipientPhone: z.string().max(20).default(''),
  fullAddress: z.string().min(4).max(250),
  landmark: z.string().max(120).default(''),
  cityName: z.string().max(80).default(''),
  state: z.string().max(80).default(''),
  pincode: z.string().max(12).default(''),
  lat: z.number(),
  lng: z.number(),
  isDefault: z.boolean().default(false),
});

router.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const filter: Record<string, unknown> = { userId: req.user!.id };
    if (req.query.cityId) filter.cityId = req.query.cityId;
    const addresses = await Address.find(filter).sort({ isDefault: -1, createdAt: -1 }).lean();
    res.json({ addresses });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const data = addressSchema.parse(req.body);
    if (data.isDefault) {
      await Address.updateMany(
        { userId: req.user!.id, cityId: data.cityId },
        { isDefault: false }
      );
    }
    const address = await Address.create({
      userId: req.user!.id,
      cityId: data.cityId,
      label: data.label,
      recipientName: data.recipientName,
      recipientPhone: data.recipientPhone,
      fullAddress: data.fullAddress,
      landmark: data.landmark,
      cityName: data.cityName,
      state: data.state,
      pincode: data.pincode,
      location: { lat: data.lat, lng: data.lng },
      isDefault: data.isDefault,
    });
    res.status(201).json({ address });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const data = addressSchema.partial().parse(req.body);
    const update: Record<string, unknown> = { ...data };
    if (data.lat !== undefined && data.lng !== undefined) {
      update.location = { lat: data.lat, lng: data.lng };
      delete update.lat;
      delete update.lng;
    }
    const address = await Address.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.id },
      update,
      { new: true }
    );
    if (!address) throw new AppError('Address not found', 404);
    res.json({ address });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const deleted = await Address.findOneAndDelete({
      _id: req.params.id,
      userId: req.user!.id,
    });
    if (!deleted) throw new AppError('Address not found', 404);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
