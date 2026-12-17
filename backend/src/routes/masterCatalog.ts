import { Router } from 'express';
import { z } from 'zod';
import { parse } from 'csv-parse/sync';
import { MasterProduct } from '../models/MasterProduct';
import { Category } from '../models/Category';
import { requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { escapeRegex } from '../utils/geo';

const router = Router();

const masterProductSchema = z.object({
  name: z.string().min(2).max(120),
  brand: z.string().default('Generic'),
  barcode: z.string().trim().optional().or(z.literal('')),
  categoryId: z.string(),
  description: z.string().default(''),
  imageUrl: z.string().default(''),
  images: z.array(z.string().trim()).default([]),
  defaultUnit: z.string().default('1 pc'),
  defaultVariants: z
    .array(
      z.object({
        label: z.string().min(1),
        mrpPaise: z.number().int().min(0),
      })
    )
    .default([]),
  tags: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
});

router.get('/', async (req, res, next) => {
  try {
    const { search, categoryId, barcode } = req.query;
    const filter: Record<string, unknown> = {};

    if (categoryId) filter.categoryId = categoryId;
    if (barcode) filter.barcode = String(barcode).trim();
    if (search) {
      const rx = new RegExp(escapeRegex(String(search).trim().slice(0, 80)), 'i');
      filter.$or = [{ name: rx }, { brand: rx }, { barcode: rx }, { tags: rx }];
    }

    const items = await MasterProduct.find(filter)
      .populate('categoryId', 'name slug icon')
      .sort({ name: 1 })
      .limit(200)
      .lean();

    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.get('/barcode/:code', async (req, res, next) => {
  try {
    const item = await MasterProduct.findOne({ barcode: req.params.code.trim() })
      .populate('categoryId', 'name slug icon')
      .lean();
    if (!item) throw new AppError('Barcode not found in Master Catalog', 404);
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('super_admin', 'city_manager'), async (req, res, next) => {
  try {
    const data = masterProductSchema.parse(req.body);
    const cleanedImages = data.images.filter(Boolean);
    const primaryImage = data.imageUrl || cleanedImages[0] || '';
    const finalImages = cleanedImages.length
      ? cleanedImages
      : primaryImage
        ? [primaryImage]
        : [];
    const payload: Record<string, unknown> = {
      ...data,
      imageUrl: primaryImage,
      images: finalImages,
    };
    if (!payload.barcode) delete payload.barcode;
    if (!data.defaultVariants.length) {
      payload.defaultVariants = [{ label: data.defaultUnit || '1 pc', mrpPaise: 5000 }];
    }
    const item = await MasterProduct.create(payload);
    const populated = await MasterProduct.findById(item._id).populate('categoryId', 'name slug icon');
    res.status(201).json({ item: populated });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireRole('super_admin', 'city_manager'), async (req, res, next) => {
  try {
    const data = masterProductSchema.partial().parse(req.body);
    const payload: Record<string, unknown> = { ...data };
    if (data.images !== undefined) {
      const cleanedImages = data.images.filter(Boolean);
      payload.images = cleanedImages;
      if (!data.imageUrl) {
        payload.imageUrl = cleanedImages[0] || '';
      }
    } else if (data.imageUrl !== undefined) {
      payload.imageUrl = data.imageUrl;
    }
    if (payload.barcode === '') payload.barcode = undefined;
    const item = await MasterProduct.findByIdAndUpdate(req.params.id, payload, { new: true }).populate(
      'categoryId',
      'name slug icon'
    );
    if (!item) throw new AppError('Master product not found', 404);
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const item = await MasterProduct.findByIdAndDelete(req.params.id);
    if (!item) throw new AppError('Master product not found', 404);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

/**
 * Bulk CSV Import into Master Catalog.
 * CSV headers: barcode,name,brand,category,variant,mrp_rupees,image_url,description
 */
router.post('/bulk-csv', requireAuth, requireRole('super_admin', 'city_manager'), async (req, res, next) => {
  try {
    const { csvText } = z.object({ csvText: z.string().min(5) }).parse(req.body);
    const rows = parse(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, string>>;

    if (!rows.length) throw new AppError('No CSV rows found', 400);

    const categories = await Category.find().lean();
    const catMap = new Map<string, string>();
    categories.forEach((c) => {
      catMap.set(c.name.toLowerCase(), String(c._id));
      catMap.set(c.slug.toLowerCase(), String(c._id));
    });
    const fallbackCategoryId = categories[0]?._id ? String(categories[0]._id) : '';
    if (!fallbackCategoryId) throw new AppError('Create at least one category before CSV import', 400);

    let createdCount = 0;
    let updatedCount = 0;

    for (const row of rows) {
      const name = row.name || row.product_name;
      if (!name) continue;
      const brand = row.brand || 'Generic';
      const barcode = row.barcode ? row.barcode.trim() : undefined;
      const categoryKey = (row.category || '').toLowerCase();
      const categoryId = catMap.get(categoryKey) || fallbackCategoryId;
      const variantLabel = row.variant || row.unit || '1 pc';
      const mrpRupees = Number(row.mrp_rupees || row.mrp || 50);
      const mrpPaise = Math.max(0, Math.round((Number.isFinite(mrpRupees) ? mrpRupees : 50) * 100));

      const rawMulti = row.image_urls || row.images || '';
      const parsedImages = rawMulti
        .split(/[|;]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const primaryImg = (row.image_url || '').trim() || parsedImages[0] || '';
      const finalImages = parsedImages.length
        ? parsedImages
        : primaryImg
          ? [primaryImg]
          : [];

      const docData: Record<string, unknown> = {
        name,
        brand,
        categoryId,
        description: row.description || '',
        imageUrl: primaryImg,
        images: finalImages,
        defaultUnit: variantLabel,
        defaultVariants: [{ label: variantLabel, mrpPaise }],
        isActive: true,
      };
      if (barcode) docData.barcode = barcode;

      if (barcode) {
        const existing = await MasterProduct.findOne({ barcode });
        if (existing) {
          await MasterProduct.findByIdAndUpdate(existing._id, docData);
          updatedCount++;
          continue;
        }
      }
      await MasterProduct.create(docData);
      createdCount++;
    }

    res.json({ createdCount, updatedCount, totalProcessed: createdCount + updatedCount });
  } catch (err) {
    next(err);
  }
});

export default router;
