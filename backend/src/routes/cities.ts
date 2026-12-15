import { Router } from 'express';
import { z } from 'zod';
import { City } from '../models/City';
import { requireAuth, requireRole } from '../middleware/auth';
import { slugify } from '../utils/geo';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const citySchema = z.object({
  name: z.string().min(2).max(80),
  state: z.string().min(2).max(80).default('Uttarakhand'),
  pincode: z.string().max(12).optional().default(''),
  address: z.string().max(240).optional().default(''),
  center: z.object({
    lat: z.number(),
    lng: z.number(),
  }),
  defaultDeliveryFeePaise: z.number().int().min(0).default(2500),
  freeDeliveryAbovePaise: z.number().int().min(0).default(29900),
  defaultCommissionPercent: z.number().min(0).max(50).default(10),
  defaultRiderPayoutPaise: z.number().int().min(0).default(2500),
  riderCashLimitPaise: z.number().int().min(0).default(200000),
  isActive: z.boolean().default(true),
});

router.get('/', async (_req, res, next) => {
  try {
    const cities = await City.find().sort({ name: 1 }).lean();
    res.json({ cities });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const data = citySchema.parse(req.body);
    const slug = slugify(data.name);
    const exists = await City.findOne({ slug });
    if (exists) throw new AppError('City already exists', 409);
    const city = await City.create({ ...data, slug });
    res.status(201).json({ city });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const data = citySchema.partial().parse(req.body);
    const update: Record<string, unknown> = { ...data };
    if (data.name) {
      const nextSlug = slugify(data.name);
      const conflict = await City.findOne({ slug: nextSlug, _id: { $ne: req.params.id } });
      if (conflict) throw new AppError('Another city with this name already exists', 409);
      update.slug = nextSlug;
    }
    const city = await City.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!city) throw new AppError('City not found', 404);
    res.json({ city });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const city = await City.findByIdAndDelete(req.params.id);
    if (!city) throw new AppError('City not found', 404);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
