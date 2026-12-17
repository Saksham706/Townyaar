import { Router } from 'express';
import { z } from 'zod';
import { buildDefaultWeeklySchedule, Store, WEEK_DAYS } from '../models/Store';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { escapeRegex, getGridCell, haversineDistanceKm, slugify } from '../utils/geo';
import { AppError } from '../middleware/errorHandler';
import { emitCityEvent } from '../services/socket';

const router = Router();

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const dayScheduleSchema = z.object({
  day: z.enum(WEEK_DAYS as [string, ...string[]] as ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']),
  isOpen: z.boolean().default(true),
  openTime: z.string().regex(timeRegex, 'Use HH:MM 24h format').default('09:00'),
  closeTime: z.string().regex(timeRegex, 'Use HH:MM 24h format').default('21:00'),
});

const createStoreSchema = z.object({
  cityId: z.string(),
  categoryId: z.string(),
  name: z.string().min(2).max(100),
  description: z.string().default(''),
  phone: z.string().min(10).max(15),
  address: z.string().min(4),
  imageUrl: z.string().default(''),
  lat: z.number(),
  lng: z.number(),
  deliveryRadiusKm: z.number().min(1).max(30).default(6),
  avgPrepMinutes: z.number().min(5).max(120).default(15),
  openingTime: z.string().regex(timeRegex, 'Use HH:MM 24h format').default('09:00'),
  closingTime: z.string().regex(timeRegex, 'Use HH:MM 24h format').default('21:00'),
  weeklySchedule: z.array(dayScheduleSchema).length(7).optional(),
  commissionPercent: z.number().min(0).max(50).optional(),
  fssaiNumber: z.string().default(''),
  ownerId: z.string().optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const { cityId, categoryId, search, lat, lng, includeUnapproved } = req.query;
    const filter: Record<string, unknown> = {};

    if (cityId) filter.cityId = cityId;
    if (categoryId) filter.categoryId = categoryId;
    if (includeUnapproved !== 'true') filter.isApproved = true;
    if (search) {
      const rx = new RegExp(escapeRegex(String(search).trim().slice(0, 80)), 'i');
      filter.$or = [{ name: rx }, { description: rx }, { address: rx }];
    }

    const stores = await Store.find(filter)
      .populate('categoryId', 'name slug icon')
      .populate('cityId', 'name slug defaultDeliveryFeePaise freeDeliveryAbovePaise center')
      .populate('ownerId', 'name phone')
      .sort({ isFeatured: -1, ratingAvg: -1 })
      .lean();

    const userLat = lat ? Number(lat) : null;
    const userLng = lng ? Number(lng) : null;
    const hasCoords = userLat !== null && userLng !== null && !Number.isNaN(userLat) && !Number.isNaN(userLng);

    const enriched = stores.map((s) => {
      const [sLng, sLat] = s.location?.coordinates || [0, 0];
      const cityCenter = (s.cityId as unknown as { center?: { lat: number; lng: number } })?.center;
      const originLat = cityCenter?.lat ?? 29.0;
      const originLng = cityCenter?.lng ?? 79.0;
      const storeCell = getGridCell(sLat, sLng, originLat, originLng);
      const userCell = hasCoords ? getGridCell(userLat!, userLng!, originLat, originLng) : null;
      const distanceKm = hasCoords ? haversineDistanceKm(userLat!, userLng!, sLat, sLng) : null;
      const sameGrid = userCell ? storeCell.gridId === userCell.gridId : false;

      return {
        ...s,
        distanceKm,
        gridId: storeCell.gridId,
        sameGrid,
        isWithinRadius: distanceKm === null ? true : distanceKm <= s.deliveryRadiusKm || sameGrid,
      };
    });

    if (hasCoords) {
      enriched.sort((a, b) => {
        if (a.sameGrid !== b.sameGrid) return a.sameGrid ? -1 : 1;
        return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
      });
    }

    res.json({ stores: enriched });
  } catch (err) {
    next(err);
  }
});

/**
 * Find the nearest open & approved store to a customer's (lat, lng) within 6km square grid / delivery radius.
 */
router.get('/nearest', async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      throw new AppError('Valid lat and lng query parameters are required', 400);
    }

    const filter: Record<string, unknown> = { isApproved: true, isOpen: true };
    if (req.query.cityId) filter.cityId = req.query.cityId;
    if (req.query.categoryId) filter.categoryId = req.query.categoryId;

    const stores = await Store.find(filter)
      .populate('categoryId', 'name slug icon')
      .populate('cityId', 'name slug defaultDeliveryFeePaise freeDeliveryAbovePaise center')
      .lean();

    const ranked = stores
      .map((s) => {
        const [sLng, sLat] = s.location?.coordinates || [0, 0];
        const cityCenter = (s.cityId as unknown as { center?: { lat: number; lng: number } })?.center;
        const originLat = cityCenter?.lat ?? 29.0;
        const originLng = cityCenter?.lng ?? 79.0;
        const storeCell = getGridCell(sLat, sLng, originLat, originLng);
        const userCell = getGridCell(lat, lng, originLat, originLng);
        const distanceKm = haversineDistanceKm(lat, lng, sLat, sLng);
        const sameGrid = storeCell.gridId === userCell.gridId;
        return {
          ...s,
          distanceKm,
          gridId: storeCell.gridId,
          customerGridId: userCell.gridId,
          sameGrid,
          isWithinRadius: distanceKm <= s.deliveryRadiusKm || sameGrid,
        };
      })
      .sort((a, b) => {
        if (a.sameGrid !== b.sameGrid) return a.sameGrid ? -1 : 1;
        return a.distanceKm - b.distanceKm;
      });

    res.json({
      nearestStore: ranked[0] || null,
      stores: ranked,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/my-stores', requireAuth, requireRole('store_owner', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const filter = req.user!.role === 'super_admin' ? {} : { ownerId: req.user!.id };
    const stores = await Store.find(filter)
      .populate('cityId', 'name slug')
      .populate('categoryId', 'name slug icon')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ stores });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const store = await Store.findById(req.params.id)
      .populate('categoryId', 'name slug icon')
      .populate('cityId', 'name slug defaultDeliveryFeePaise freeDeliveryAbovePaise')
      .populate('ownerId', 'name phone')
      .lean();
    if (!store) throw new AppError('Store not found', 404);
    res.json({ store });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('store_owner', 'city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const data = createStoreSchema.parse(req.body);
    const ownerId =
      req.user!.role === 'store_owner' ? req.user!.id : data.ownerId || req.user!.id;

    if (req.user!.role === 'city_manager' && req.user!.cityId && req.user!.cityId !== data.cityId) {
      throw new AppError('City Manager can only create stores in their assigned city', 403);
    }

    const baseSlug = slugify(data.name);
    const uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

    const store = await Store.create({
      ownerId,
      cityId: data.cityId,
      categoryId: data.categoryId,
      name: data.name,
      slug: uniqueSlug,
      description: data.description,
      phone: data.phone,
      address: data.address,
      imageUrl: data.imageUrl,
      location: { type: 'Point', coordinates: [data.lng, data.lat] },
      deliveryRadiusKm: data.deliveryRadiusKm,
      avgPrepMinutes: data.avgPrepMinutes,
      openingTime: data.openingTime,
      closingTime: data.closingTime,
      weeklySchedule:
        data.weeklySchedule && data.weeklySchedule.length === 7
          ? data.weeklySchedule
          : buildDefaultWeeklySchedule(data.openingTime, data.closingTime),
      commissionPercent: data.commissionPercent ?? 10,
      fssaiNumber: data.fssaiNumber,
      isApproved: req.user!.role === 'super_admin' || req.user!.role === 'city_manager',
      isOpen: true,
    });

    const populated = await Store.findById(store._id)
      .populate('cityId', 'name slug')
      .populate('categoryId', 'name slug icon');

    emitCityEvent(store.cityId, 'store:updated', { storeId: store._id });
    res.status(201).json({ store: populated });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireRole('store_owner', 'city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const store = await Store.findById(req.params.id);
    if (!store) throw new AppError('Store not found', 404);

    if (req.user!.role === 'store_owner' && String(store.ownerId) !== req.user!.id) {
      throw new AppError('You do not own this store', 403);
    }
    if (
      req.user!.role === 'city_manager' &&
      req.user!.cityId &&
      req.user!.cityId !== String(store.cityId)
    ) {
      throw new AppError('City Manager can only manage stores in their city', 403);
    }

    const allowed = z
      .object({
        name: z.string().min(2).optional(),
        description: z.string().optional(),
        address: z.string().optional(),
        phone: z.string().optional(),
        imageUrl: z.string().optional(),
        deliveryRadiusKm: z.number().min(1).max(30).optional(),
        avgPrepMinutes: z.number().min(5).max(120).optional(),
        openingTime: z.string().regex(timeRegex, 'Use HH:MM 24h format').optional(),
        closingTime: z.string().regex(timeRegex, 'Use HH:MM 24h format').optional(),
        weeklySchedule: z.array(dayScheduleSchema).length(7).optional(),
        isOpen: z.boolean().optional(),
        isApproved: z.boolean().optional(),
        isFeatured: z.boolean().optional(),
        commissionPercent: z.number().min(0).max(50).optional(),
        fssaiNumber: z.string().optional(),
        lat: z.number().optional(),
        lng: z.number().optional(),
      })
      .parse(req.body);

    if (req.user!.role === 'store_owner') {
      delete allowed.isApproved;
      delete allowed.commissionPercent;
      delete allowed.isFeatured;
    }

    const update: Record<string, unknown> = { ...allowed };
    if (allowed.lat !== undefined && allowed.lng !== undefined) {
      update.location = { type: 'Point', coordinates: [allowed.lng, allowed.lat] };
      delete update.lat;
      delete update.lng;
    }

    const updated = await Store.findByIdAndUpdate(store._id, update, { new: true })
      .populate('cityId', 'name slug')
      .populate('categoryId', 'name slug icon')
      .populate('ownerId', 'name phone');

    emitCityEvent(store.cityId, 'store:updated', { storeId: store._id });
    res.json({ store: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('super_admin', 'city_manager'), async (req: AuthRequest, res, next) => {
  try {
    const store = await Store.findById(req.params.id);
    if (!store) throw new AppError('Store not found', 404);
    if (
      req.user!.role === 'city_manager' &&
      req.user!.cityId &&
      req.user!.cityId !== String(store.cityId)
    ) {
      throw new AppError('City Manager can only delete stores in their city', 403);
    }
    await Store.findByIdAndDelete(store._id);
    emitCityEvent(store.cityId, 'store:updated', { storeId: store._id });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
