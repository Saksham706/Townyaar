import { Router } from 'express';
import { z } from 'zod';
import { Category } from '../models/Category';
import { requireAuth, requireRole } from '../middleware/auth';
import { slugify } from '../utils/geo';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const categorySchema = z.object({
  name: z.string().min(2).max(60),
  icon: z.string().default('🛍️'),
  description: z.string().default(''),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

router.get('/', async (_req, res, next) => {
  try {
    const categories = await Category.find().sort({ sortOrder: 1, name: 1 }).lean();
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const data = categorySchema.parse(req.body);
    const slug = slugify(data.name);
    const exists = await Category.findOne({ slug });
    if (exists) throw new AppError('Category already exists', 409);
    const category = await Category.create({ ...data, slug });
    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const data = categorySchema.partial().parse(req.body);
    const category = await Category.findByIdAndUpdate(req.params.id, data, { new: true });
    if (!category) throw new AppError('Category not found', 404);
    res.json({ category });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) throw new AppError('Category not found', 404);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
