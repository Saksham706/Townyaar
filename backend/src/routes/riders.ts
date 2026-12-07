import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User';
import { Order } from '../models/Order';
import { City } from '../models/City';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

/**
 * List delivery partners (for City Manager & Super Admin dispatch)
 */
router.get('/', requireAuth, requireRole('city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const filter: Record<string, unknown> = { role: 'delivery_partner' };
    if (req.user!.role === 'city_manager' && req.user!.cityId) {
      filter.cityId = req.user!.cityId;
    } else if (req.query.cityId) {
      filter.cityId = req.query.cityId;
    }

    const riders = await User.find(filter)
      .populate('cityId', 'name riderCashLimitPaise')
      .sort({ 'riderProfile.isOnline': -1, name: 1 })
      .lean();

    res.json({ riders });
  } catch (err) {
    next(err);
  }
});

/**
 * Rider toggles Online/Offline status
 */
router.post('/toggle-online', requireAuth, requireRole('delivery_partner'), async (req: AuthRequest, res, next) => {
  try {
    const { isOnline } = z.object({ isOnline: z.boolean() }).parse(req.body);
    const rider = await User.findById(req.user!.id);
    if (!rider) throw new AppError('Rider not found', 404);

    if (!rider.riderProfile) {
      rider.riderProfile = {
        isOnline,
        vehicleType: 'bike',
        vehicleNumber: '',
        cashInHandPaise: 0,
        earningsBalancePaise: 0,
        totalDeliveries: 0,
      };
    } else {
      rider.riderProfile.isOnline = isOnline;
    }

    await rider.save();
    res.json({ user: rider });
  } catch (err) {
    next(err);
  }
});

/**
 * Rider views unassigned orders ready in their city + their city cash limit info
 */
router.get('/available-orders', requireAuth, requireRole('delivery_partner'), async (req: AuthRequest, res, next) => {
  try {
    const rider = await User.findById(req.user!.id).lean();
    if (!rider) throw new AppError('Rider not found', 404);

    const city = rider.cityId ? await City.findById(rider.cityId).lean() : null;
    const cashLimitPaise = city?.riderCashLimitPaise ?? 200000;
    const cashInHandPaise = rider.riderProfile?.cashInHandPaise ?? 0;

    const filter: Record<string, unknown> = {
      deliveryPartnerId: { $exists: false },
      status: { $in: ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'] },
    };
    if (rider.cityId) filter.cityId = rider.cityId;

    const orders = await Order.find(filter)
      .populate('storeId', 'name address phone location')
      .populate('customerId', 'name phone')
      .sort({ createdAt: 1 })
      .lean();

    res.json({
      orders,
      cashInHandPaise,
      cashLimitPaise,
      codBlocked: cashInHandPaise >= cashLimitPaise,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
