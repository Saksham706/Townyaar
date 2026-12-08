import { Router } from 'express';
import { z } from 'zod';
import { parse } from 'csv-parse/sync';
import { StoreProduct } from '../models/StoreProduct';
import { Store } from '../models/Store';
import { MasterProduct } from '../models/MasterProduct';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

async function assertStoreAccess(storeId: string, req: AuthRequest) {
  const store = await Store.findById(storeId);
  if (!store) throw new AppError('Store not found', 404);
  if (req.user!.role === 'store_owner' && String(store.ownerId) !== req.user!.id) {
    throw new AppError('You do not own this store', 403);
  }
  if (
    req.user!.role === 'city_manager' &&
    req.user!.cityId &&
    req.user!.cityId !== String(store.cityId)
  ) {
    throw new AppError('Store outside your assigned city', 403);
  }
  return store;
}

router.get('/', async (req, res, next) => {
  try {
    const { storeId, cityId, search, availableOnly } = req.query;
    const filter: Record<string, unknown> = {};
    if (storeId) filter.storeId = storeId;
    if (cityId) filter.cityId = cityId;
    if (availableOnly === 'true') filter.isAvailable = true;
    if (search) {
      const rx = new RegExp(String(search).trim(), 'i');
      filter.$or = [{ name: rx }, { brand: rx }, { barcode: rx }];
    }

    const products = await StoreProduct.find(filter)
      .populate('categoryId', 'name slug icon')
      .populate('storeId', 'name isOpen isApproved cityId address avgPrepMinutes deliveryRadiusKm location commissionPercent ratingAvg ratingCount')
      .sort({ isAvailable: -1, name: 1 })
      .lean();

    res.json({ products });
  } catch (err) {
    next(err);
  }
});

/**
 * 1-click link from Master Catalog to a Store
 */
router.post('/link-master', requireAuth, requireRole('store_owner', 'city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const data = z
      .object({
        storeId: z.string(),
        masterProductId: z.string(),
        variants: z
          .array(
            z.object({
              label: z.string().min(1),
              mrpPaise: z.number().int().min(0),
              pricePaise: z.number().int().min(0),
              stock: z.number().int().min(0).default(25),
              isAvailable: z.boolean().default(true),
            })
          )
          .optional(),
        pricePaise: z.number().int().min(0).optional(),
        stock: z.number().int().min(0).default(25),
      })
      .parse(req.body);

    const store = await assertStoreAccess(data.storeId, req);
    const master = await MasterProduct.findById(data.masterProductId);
    if (!master) throw new AppError('Master product not found', 404);

    const existing = await StoreProduct.findOne({
      storeId: store._id,
      masterProductId: master._id,
    });
    if (existing) throw new AppError('This Master Catalog item is already linked to this store', 409);

    const variants =
      data.variants && data.variants.length > 0
        ? data.variants
        : (master.defaultVariants.length
            ? master.defaultVariants
            : [{ label: master.defaultUnit || '1 pc', mrpPaise: data.pricePaise || 5000 }]
          ).map((v) => ({
            label: v.label,
            mrpPaise: v.mrpPaise,
            pricePaise: data.pricePaise ?? v.mrpPaise,
            stock: data.stock,
            isAvailable: true,
          }));

    const product = await StoreProduct.create({
      storeId: store._id,
      cityId: store.cityId,
      masterProductId: master._id,
      categoryId: master.categoryId,
      name: master.name,
      brand: master.brand,
      barcode: master.barcode,
      description: master.description,
      imageUrl: master.imageUrl || (master.images?.[0] ?? ''),
      images:
        master.images && master.images.length
          ? master.images
          : master.imageUrl
            ? [master.imageUrl]
            : [],
      variants,
      isAvailable: true,
    });

    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('store_owner', 'city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const data = z
      .object({
        storeId: z.string(),
        categoryId: z.string().optional(),
        name: z.string().min(2).max(120),
        brand: z.string().default('Local'),
        barcode: z.string().optional(),
        description: z.string().default(''),
        imageUrl: z.string().default(''),
        images: z.array(z.string().trim()).default([]),
        variants: z
          .array(
            z.object({
              label: z.string().min(1),
              mrpPaise: z.number().int().min(0),
              pricePaise: z.number().int().min(0),
              stock: z.number().int().min(0).default(25),
              isAvailable: z.boolean().default(true),
            })
          )
          .min(1),
      })
      .parse(req.body);

    const store = await assertStoreAccess(data.storeId, req);

    const cleanedImages = data.images.filter(Boolean);
    const primaryImg = data.imageUrl || cleanedImages[0] || '';
    const finalImages = cleanedImages.length ? cleanedImages : primaryImg ? [primaryImg] : [];

    const product = await StoreProduct.create({
      storeId: store._id,
      cityId: store.cityId,
      categoryId: data.categoryId || store.categoryId,
      name: data.name,
      brand: data.brand,
      barcode: data.barcode || undefined,
      description: data.description,
      imageUrl: primaryImg,
      images: finalImages,
      variants: data.variants,
      isAvailable: true,
    });

    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

/**
 * Bulk CSV upload directly into a Store's inventory (auto-links Master Catalog barcodes if found!)
 * Headers: barcode,name,variant,mrp_rupees,selling_rupees,stock
 */
router.post('/bulk-csv', requireAuth, requireRole('store_owner', 'city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const { storeId, csvText } = z
      .object({ storeId: z.string(), csvText: z.string().min(5) })
      .parse(req.body);

    const store = await assertStoreAccess(storeId, req);
    const rows = parse(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, string>>;

    let imported = 0;
    for (const row of rows) {
      const barcode = row.barcode ? row.barcode.trim() : undefined;
      const master = barcode ? await MasterProduct.findOne({ barcode }) : null;
      const name = row.name || master?.name;
      if (!name) continue;

      const label = row.variant || master?.defaultUnit || '1 pc';
      const mrpPaise = Math.round(Number(row.mrp_rupees || row.mrp || 50) * 100);
      const pricePaise = Math.round(Number(row.selling_rupees || row.price || row.mrp || 50) * 100);
      const stock = Number(row.stock || 25);

      if (master) {
        const already = await StoreProduct.findOne({ storeId: store._id, masterProductId: master._id });
        if (already) continue;
      }

      const masterImages =
        master?.images && master.images.length
          ? master.images
          : master?.imageUrl
            ? [master.imageUrl]
            : [];
      const rowImg = (row.image_url || '').trim();
      const finalImages = masterImages.length ? masterImages : rowImg ? [rowImg] : [];

      await StoreProduct.create({
        storeId: store._id,
        cityId: store.cityId,
        masterProductId: master?._id,
        categoryId: master?.categoryId || store.categoryId,
        name,
        brand: master?.brand || row.brand || 'Local',
        barcode,
        description: master?.description || row.description || '',
        imageUrl: master?.imageUrl || rowImg || '',
        images: finalImages,
        variants: [{ label, mrpPaise, pricePaise, stock, isAvailable: true }],
        isAvailable: true,
      });
      imported++;
    }

    res.json({ imported });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/toggle', requireAuth, requireRole('store_owner', 'city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const product = await StoreProduct.findById(req.params.id);
    if (!product) throw new AppError('Product not found', 404);
    await assertStoreAccess(String(product.storeId), req);
    product.isAvailable = !product.isAvailable;
    await product.save();
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireRole('store_owner', 'city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const product = await StoreProduct.findById(req.params.id);
    if (!product) throw new AppError('Product not found', 404);
    await assertStoreAccess(String(product.storeId), req);

    const data = z
      .object({
        name: z.string().min(2).optional(),
        description: z.string().optional(),
        imageUrl: z.string().optional(),
        images: z.array(z.string().trim()).optional(),
        isAvailable: z.boolean().optional(),
        variants: z
          .array(
            z.object({
              _id: z.string().optional(),
              label: z.string().min(1),
              mrpPaise: z.number().int().min(0),
              pricePaise: z.number().int().min(0),
              stock: z.number().int().min(0),
              isAvailable: z.boolean().default(true),
            })
          )
          .optional(),
      })
      .parse(req.body);

    Object.assign(product, data);
    await product.save();
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

export default router;
