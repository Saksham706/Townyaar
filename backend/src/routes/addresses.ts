import { Router } from 'express';
import { z } from 'zod';
import { Address } from '../models/Address';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const addressSchema = z.object({
  cityId: z.string(),
  label: z.string().min(1).max(30).default('Home'),
  fullAddress: z.string().min(4).max(250),
  landmark: z.string().max(120).default(''),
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
      fullAddress: data.fullAddress,
      landmark: data.landmark,
      location: { lat: data.lat, lng: data.lng },
      isDefault: data.isDefault,
    });
    res.status(201).json({ address });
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
