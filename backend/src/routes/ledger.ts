import { Router } from 'express';
import { z } from 'zod';
import { LedgerEntry } from '../models/LedgerEntry';
import { Store } from '../models/Store';
import { User } from '../models/User';
import { City } from '../models/City';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { entityType, entityId, cityId } = req.query;
    const filter: Record<string, unknown> = {};

    if (req.user!.role === 'store_owner') {
      const owned = await Store.find({ ownerId: req.user!.id }).select('_id').lean();
      filter.entityType = 'store';
      filter.entityId = entityId || { $in: owned.map((s) => s._id) };
    } else if (req.user!.role === 'delivery_partner') {
      filter.entityType = 'rider';
      filter.entityId = req.user!.id;
    } else if (req.user!.role === 'city_manager') {
      if (req.user!.cityId) filter.cityId = req.user!.cityId;
      if (entityType) filter.entityType = entityType;
      if (entityId) filter.entityId = entityId;
    } else if (req.user!.role === 'super_admin') {
      if (cityId) filter.cityId = cityId;
      if (entityType) filter.entityType = entityType;
      if (entityId) filter.entityId = entityId;
    } else {
      throw new AppError('Customers cannot access ledger', 403);
    }

    const entries = await LedgerEntry.find(filter)
      .populate('orderId', 'orderNumber paymentMethod paymentStatus')
      .populate('cityId', 'name')
      .sort({ createdAt: -1 })
      .limit(150)
      .lean();

    res.json({ entries });
  } catch (err) {
    next(err);
  }
});

/**
 * City Manager / Super Admin records COD cash deposit from a Delivery Partner
 */
router.post('/rider-deposit', requireAuth, requireRole('city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const { riderId, amountPaise, note } = z
      .object({
        riderId: z.string(),
        amountPaise: z.number().int().positive(),
        note: z.string().default('Cash deposited at TownYaar office / UPI transfer'),
      })
      .parse(req.body);

    const rider = await User.findOne({ _id: riderId, role: 'delivery_partner' });
    if (!rider || !rider.riderProfile) throw new AppError('Delivery partner not found', 404);

    if (
      req.user!.role === 'city_manager' &&
      req.user!.cityId &&
      rider.cityId &&
      req.user!.cityId !== String(rider.cityId)
    ) {
      throw new AppError('Rider belongs to another city', 403);
    }

    const settleAmount = Math.min(amountPaise, rider.riderProfile.cashInHandPaise);
    if (settleAmount <= 0) throw new AppError('Rider has zero cash-in-hand to settle', 400);

    const cityId =
      rider.cityId || req.user!.cityId || (await City.findOne().select('_id').lean())?._id;
    if (!cityId) throw new AppError('Rider has no assigned city for ledger entry', 400);

    rider.riderProfile.cashInHandPaise -= settleAmount;
    await rider.save();

    const entry = await LedgerEntry.create({
      cityId,
      entityType: 'rider',
      entityId: rider._id,
      entryType: 'RIDER_CASH_DEPOSITED',
      direction: 'credit',
      amountPaise: settleAmount,
      note,
      createdBy: req.user!.id as never,
    });

    res.json({ rider, entry });
  } catch (err) {
    next(err);
  }
});

/**
 * Super Admin / City Manager settles Rider trip earnings payout
 */
router.post('/rider-payout', requireAuth, requireRole('city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const { riderId, amountPaise, note } = z
      .object({
        riderId: z.string(),
        amountPaise: z.number().int().positive(),
        note: z.string().default('Rider earnings payout settled'),
      })
      .parse(req.body);

    const rider = await User.findOne({ _id: riderId, role: 'delivery_partner' });
    if (!rider || !rider.riderProfile) throw new AppError('Delivery partner not found', 404);

    const settleAmount = Math.min(amountPaise, rider.riderProfile.earningsBalancePaise);
    if (settleAmount <= 0) throw new AppError('Rider has zero earnings balance', 400);

    const cityId =
      rider.cityId || req.user!.cityId || (await City.findOne().select('_id').lean())?._id;
    if (!cityId) throw new AppError('Rider has no assigned city for ledger entry', 400);

    rider.riderProfile.earningsBalancePaise -= settleAmount;
    await rider.save();

    const entry = await LedgerEntry.create({
      cityId,
      entityType: 'rider',
      entityId: rider._id,
      entryType: 'RIDER_EARNING_PAID',
      direction: 'debit',
      amountPaise: settleAmount,
      note,
      createdBy: req.user!.id as never,
    });

    res.json({ rider, entry });
  } catch (err) {
    next(err);
  }
});

/**
 * Super Admin settles Store Payable Balance via Bank Transfer / UPI
 */
router.post('/store-payout', requireAuth, requireRole('super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const { storeId, amountPaise, note } = z
      .object({
        storeId: z.string(),
        amountPaise: z.number().int().positive(),
        note: z.string().default('Weekly store bank settlement'),
      })
      .parse(req.body);

    const store = await Store.findById(storeId);
    if (!store) throw new AppError('Store not found', 404);

    const settleAmount = Math.min(amountPaise, store.payableBalancePaise);
    if (settleAmount <= 0) throw new AppError('Store has zero payable balance', 400);

    store.payableBalancePaise -= settleAmount;
    await store.save();

    const entry = await LedgerEntry.create({
      cityId: store.cityId,
      entityType: 'store',
      entityId: store._id,
      entryType: 'STORE_PAYOUT_SETTLED',
      direction: 'debit',
      amountPaise: settleAmount,
      note,
      createdBy: req.user!.id as never,
    });

    res.json({ store, entry });
  } catch (err) {
    next(err);
  }
});

export default router;
