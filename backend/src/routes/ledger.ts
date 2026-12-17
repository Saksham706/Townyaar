import { Router } from 'express';
import { z } from 'zod';
import { LedgerEntry } from '../models/LedgerEntry';
import { Store } from '../models/Store';
import { User } from '../models/User';
import { City } from '../models/City';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { createRazorpayOrder, isRazorpayLive, verifyRazorpaySignature } from '../services/razorpay';
import { recordActivity } from '../services/activity';
import { env } from '../config/env';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { entityType, entityId, cityId } = req.query;
    const filter: Record<string, unknown> = {};

    if (req.user!.role === 'store_owner') {
      const owned = await Store.find({ ownerId: req.user!.id }).select('_id').lean();
      const ownedIds = owned.map((s) => String(s._id));
      filter.entityType = 'store';
      if (entityId) {
        if (!ownedIds.includes(String(entityId))) {
          throw new AppError('Unauthorized to view ledger for this store', 403);
        }
        filter.entityId = entityId;
      } else {
        filter.entityId = { $in: owned.map((s) => s._id) };
      }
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

    if (
      req.user!.role === 'city_manager' &&
      req.user!.cityId &&
      rider.cityId &&
      req.user!.cityId !== String(rider.cityId)
    ) {
      throw new AppError('Rider belongs to another city', 403);
    }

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

/**
 * Delivery Partner: Create settlement order for remaining COD after deducting rider earnings (e.g. ₹25/trip)
 */
router.post('/rider-create-settlement-order', requireAuth, requireRole('delivery_partner'), async (req: AuthRequest, res, next) => {
  try {
    const rider = await User.findById(req.user!.id);
    if (!rider || !rider.riderProfile) throw new AppError('Delivery partner not found', 404);

    const cashInHandPaise = rider.riderProfile.cashInHandPaise ?? 0;
    const earningsBalancePaise = rider.riderProfile.earningsBalancePaise ?? 0;
    if (cashInHandPaise <= 0) {
      throw new AppError('No COD cash-in-hand pending to settle', 400);
    }

    const deductedEarningsPaise = Math.min(cashInHandPaise, earningsBalancePaise);
    const netPayablePaise = Math.max(0, cashInHandPaise - deductedEarningsPaise);

    const razorpayOrder =
      netPayablePaise > 0
        ? await createRazorpayOrder(netPayablePaise, `RIDER_SETTLE_${Date.now()}`, {
            riderId: String(rider._id),
            type: 'rider_cod_settlement',
          })
        : null;

    res.json({
      cashInHandPaise,
      earningsBalancePaise,
      deductedEarningsPaise,
      netPayablePaise,
      razorpayOrderId: razorpayOrder?.id || null,
      razorpayKeyId: isRazorpayLive() ? env.razorpayKeyId : null,
      isLive: Boolean(razorpayOrder?.isLive),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Delivery Partner: Settle COD to TownYaar (deducts rider's earnings balance e.g. ₹25 and pays remaining to TownYaar)
 */
router.post('/rider-settle-to-townyaar', requireAuth, requireRole('delivery_partner'), async (req: AuthRequest, res, next) => {
  try {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature, paymentMode } = z
      .object({
        razorpayOrderId: z.string().optional(),
        razorpayPaymentId: z.string().optional(),
        razorpaySignature: z.string().optional(),
        paymentMode: z.enum(['razorpay', 'upi_instant']).default('upi_instant'),
      })
      .parse(req.body);

    const rider = await User.findById(req.user!.id);
    if (!rider || !rider.riderProfile) throw new AppError('Delivery partner not found', 404);

    const cashInHandPaise = rider.riderProfile.cashInHandPaise ?? 0;
    const earningsBalancePaise = rider.riderProfile.earningsBalancePaise ?? 0;
    if (cashInHandPaise <= 0) {
      throw new AppError('No COD cash-in-hand pending to settle', 400);
    }

    const deductedEarningsPaise = Math.min(cashInHandPaise, earningsBalancePaise);
    const remainingPaidPaise = Math.max(0, cashInHandPaise - deductedEarningsPaise);

    if (
      remainingPaidPaise > 0 &&
      isRazorpayLive() &&
      razorpayOrderId &&
      !razorpayOrderId.startsWith('order_sandbox_')
    ) {
      if (
        !razorpayPaymentId ||
        !razorpaySignature ||
        !verifyRazorpaySignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)
      ) {
        throw new AppError('Invalid Razorpay payment signature', 400);
      }
    }

    const cityId =
      rider.cityId || (await City.findOne().select('_id').lean())?._id;
    if (!cityId) throw new AppError('Rider has no assigned city for ledger entry', 400);

    rider.riderProfile.cashInHandPaise = 0;
    rider.riderProfile.earningsBalancePaise = Math.max(0, earningsBalancePaise - deductedEarningsPaise);
    await rider.save();

    const ledgerDocs: Array<Record<string, unknown>> = [];
    if (deductedEarningsPaise > 0) {
      ledgerDocs.push({
        cityId,
        entityType: 'rider',
        entityId: rider._id,
        entryType: 'RIDER_EARNING_PAID',
        direction: 'debit',
        amountPaise: deductedEarningsPaise,
        note: `Rider trip earnings (₹${(deductedEarningsPaise / 100).toFixed(2)}) deducted against COD cash`,
        createdBy: req.user!.id as never,
      });
    }
    if (remainingPaidPaise > 0) {
      ledgerDocs.push({
        cityId,
        entityType: 'rider',
        entityId: rider._id,
        entryType: 'RIDER_CASH_DEPOSITED',
        direction: 'credit',
        amountPaise: remainingPaidPaise,
        note:
          paymentMode === 'razorpay' && razorpayPaymentId
            ? `Paid remaining ₹${(remainingPaidPaise / 100).toFixed(2)} to TownYaar via Razorpay (${razorpayPaymentId})`
            : `Paid remaining ₹${(remainingPaidPaise / 100).toFixed(2)} to TownYaar (${paymentMode})`,
        createdBy: req.user!.id as never,
      });
    }

    const entries = await LedgerEntry.insertMany(ledgerDocs);

    await recordActivity({
      cityId,
      gridId: rider.riderProfile.gridId || undefined,
      actorId: rider._id,
      actorRole: 'delivery_partner',
      actorName: rider.name,
      action: 'RIDER_SETTLED_TO_TOWNYAAR',
      message: `Rider ${rider.name} deducted ₹${(deductedEarningsPaise / 100).toFixed(0)} earning & paid ₹${(remainingPaidPaise / 100).toFixed(0)} to TownYaar`,
    });

    res.json({
      rider,
      entries,
      deductedEarningsPaise,
      remainingPaidPaise,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Delivery Partner: Withdraw net positive earnings when earningsBalancePaise > cashInHandPaise
 */
router.post('/rider-self-payout', requireAuth, requireRole('delivery_partner'), async (req: AuthRequest, res, next) => {
  try {
    const { payoutDestination } = z
      .object({
        payoutDestination: z.string().min(3).default('Registered UPI / Bank'),
      })
      .parse(req.body);

    const rider = await User.findById(req.user!.id);
    if (!rider || !rider.riderProfile) throw new AppError('Delivery partner not found', 404);

    const netAvailable = Math.max(
      0,
      (rider.riderProfile.earningsBalancePaise ?? 0) - (rider.riderProfile.cashInHandPaise ?? 0)
    );
    if (netAvailable <= 0) {
      throw new AppError('No net withdrawable earnings available', 400);
    }

    const cityId = rider.cityId || (await City.findOne().select('_id').lean())?._id;
    if (!cityId) throw new AppError('Rider has no assigned city for ledger entry', 400);

    rider.riderProfile.earningsBalancePaise -= netAvailable;
    await rider.save();

    const entry = await LedgerEntry.create({
      cityId,
      entityType: 'rider',
      entityId: rider._id,
      entryType: 'RIDER_EARNING_PAID',
      direction: 'debit',
      amountPaise: netAvailable,
      note: `Rider self-payout to ${payoutDestination}`,
      createdBy: req.user!.id as never,
    });

    res.json({ rider, entry, paidPaise: netAvailable });
  } catch (err) {
    next(err);
  }
});

/**
 * Store Owner: Payout anytime from the app
 */
router.post('/store-self-payout', requireAuth, requireRole('store_owner', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const { storeId, amountPaise, payoutMethod, payoutDestination, bankDetails } = z
      .object({
        storeId: z.string(),
        amountPaise: z.number().int().positive().optional(),
        payoutMethod: z.enum(['upi', 'bank_transfer']).default('upi'),
        payoutDestination: z.string().optional(),
        bankDetails: z
          .object({
            accountHolderName: z.string().min(2, 'Enter account holder name'),
            accountNumber: z
              .string()
              .regex(/^\d{9,18}$/, 'Account number must be 9 to 18 digits'),
            ifscCode: z
              .string()
              .transform((s) => s.trim().toUpperCase())
              .refine((s) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(s), 'Invalid 11-character IFSC code'),
            bankName: z.string().optional(),
          })
          .optional(),
      })
      .parse(req.body);

    const store = await Store.findById(storeId);
    if (!store) throw new AppError('Store not found', 404);
    if (req.user!.role === 'store_owner' && String(store.ownerId) !== req.user!.id) {
      throw new AppError('You do not own this store', 403);
    }

    if (payoutMethod === 'upi' && (!payoutDestination || payoutDestination.trim().length < 3)) {
      throw new AppError('Enter a valid UPI ID', 400);
    }
    if (payoutMethod === 'bank_transfer' && !bankDetails && (!payoutDestination || payoutDestination.trim().length < 5)) {
      throw new AppError('Enter Account Holder Name, Account Number, and IFSC Code', 400);
    }

    const requested = amountPaise ?? store.payableBalancePaise;
    const settleAmount = Math.min(requested, store.payableBalancePaise);
    if (settleAmount <= 0) {
      throw new AppError('Store has zero payable balance to withdraw', 400);
    }

    store.payableBalancePaise -= settleAmount;
    await store.save();

    const destNote =
      payoutMethod === 'bank_transfer' && bankDetails
        ? `${bankDetails.accountHolderName} • A/C ****${bankDetails.accountNumber.slice(-4)} • IFSC ${bankDetails.ifscCode}${bankDetails.bankName ? ` (${bankDetails.bankName})` : ''}`
        : payoutDestination?.trim() || 'Registered UPI';

    const entry = await LedgerEntry.create({
      cityId: store.cityId,
      entityType: 'store',
      entityId: store._id,
      entryType: 'STORE_PAYOUT_SETTLED',
      direction: 'debit',
      amountPaise: settleAmount,
      note: `Store instant payout via ${payoutMethod.toUpperCase()} (${destNote})`,
      createdBy: req.user!.id as never,
    });

    const [sLng, sLat] = store.location?.coordinates || [79.0, 29.0];
    await recordActivity({
      cityId: store.cityId,
      storeId: store._id,
      actorId: req.user!.id,
      actorRole: 'store_owner',
      actorName: store.name,
      action: 'STORE_PAYOUT_SETTLED',
      message: `${store.name} withdrew ₹${(settleAmount / 100).toFixed(2)} via ${payoutMethod.toUpperCase()}`,
      location: { lat: sLat, lng: sLng },
    });

    res.json({ store, entry, paidPaise: settleAmount });
  } catch (err) {
    next(err);
  }
});

export default router;
