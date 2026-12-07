import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User';
import { Order } from '../models/Order';
import { Store } from '../models/Store';
import { City } from '../models/City';
import { MasterProduct } from '../models/MasterProduct';
import { LedgerEntry } from '../models/LedgerEntry';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

router.get('/analytics', requireAuth, requireRole('city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const cityFilter: Record<string, unknown> = {};
    if (req.user!.role === 'city_manager' && req.user!.cityId) {
      cityFilter.cityId = req.user!.cityId;
    } else if (req.query.cityId) {
      cityFilter.cityId = req.query.cityId;
    }

    const [orders, storesCount, ridersCount, masterProductsCount, citiesCount, platformLedger] =
      await Promise.all([
        Order.find(cityFilter).lean(),
        Store.countDocuments(cityFilter),
        User.countDocuments({ ...cityFilter, role: 'delivery_partner' }),
        MasterProduct.countDocuments(),
        City.countDocuments(),
        LedgerEntry.find({ ...cityFilter, entityType: 'platform' }).lean(),
      ]);

    const deliveredOrders = orders.filter((o) => o.status === 'DELIVERED');
    const gmvPaise = deliveredOrders.reduce((acc, o) => acc + o.pricing.grandTotalPaise, 0);
    const platformRevenuePaise = platformLedger.reduce(
      (acc, l) => acc + (l.direction === 'credit' ? l.amountPaise : -l.amountPaise),
      0
    );
    const codOrders = deliveredOrders.filter((o) => o.paymentMethod !== 'online').length;
    const onlineOrders = deliveredOrders.filter((o) => o.paymentMethod === 'online').length;

    res.json({
      totalOrders: orders.length,
      deliveredOrders: deliveredOrders.length,
      activeOrders: orders.filter(
        (o) => !['DELIVERED', 'REJECTED', 'CANCELLED'].includes(o.status)
      ).length,
      gmvPaise,
      platformRevenuePaise,
      codOrders,
      onlineOrders,
      storesCount,
      ridersCount,
      masterProductsCount,
      citiesCount,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/users', requireAuth, requireRole('super_admin', 'city_manager'), async (req: AuthRequest, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === 'city_manager' && req.user!.cityId) {
      filter.cityId = req.user!.cityId;
    } else if (req.query.cityId) {
      filter.cityId = req.query.cityId;
    }
    if (req.query.role) filter.role = req.query.role;

    const users = await User.find(filter)
      .populate('cityId', 'name slug')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.post('/users', requireAuth, requireRole('super_admin', 'city_manager'), async (req: AuthRequest, res, next) => {
  try {
    const data = z
      .object({
        phone: z.string().regex(/^[6-9]\d{9}$/),
        name: z.string().min(2),
        role: z.enum(['customer', 'store_owner', 'delivery_partner', 'city_manager', 'super_admin']),
        cityId: z.string().optional(),
        vehicleType: z.enum(['bike', 'scooter', 'cycle', 'ev']).optional(),
        vehicleNumber: z.string().optional(),
      })
      .parse(req.body);

    if (req.user!.role === 'super_admin') {
      if (!['city_manager', 'store_owner'].includes(data.role)) {
        throw new AppError(
          'Super Admin can only manually create Admin (City Manager) and Store Owner accounts. Delivery Partners and Customers register directly or via City Admin.',
          403
        );
      }
    } else if (req.user!.role === 'city_manager') {
      if (!['delivery_partner', 'store_owner'].includes(data.role)) {
        throw new AppError(
          'Admin can only manually create Delivery Partner and Store Owner accounts',
          403
        );
      }
    }

    const effectiveCityId =
      req.user!.role === 'city_manager' ? req.user!.cityId || data.cityId : data.cityId;

    const exists = await User.findOne({ phone: data.phone });
    if (exists) throw new AppError('User with this phone already exists', 409);

    const user = await User.create({
      phone: data.phone,
      name: data.name,
      role: data.role,
      cityId: effectiveCityId || undefined,
      riderProfile:
        data.role === 'delivery_partner'
          ? {
              isOnline: true,
              vehicleType: data.vehicleType || 'bike',
              vehicleNumber: data.vehicleNumber || '',
              cashInHandPaise: 0,
              earningsBalancePaise: 0,
              totalDeliveries: 0,
            }
          : undefined,
    });

    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id', requireAuth, requireRole('super_admin'), async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(2).optional(),
        role: z
          .enum(['customer', 'store_owner', 'delivery_partner', 'city_manager', 'super_admin'])
          .optional(),
        cityId: z.string().nullable().optional(),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);

    const update: Record<string, unknown> = { ...data };
    if (data.role === 'delivery_partner') {
      const existing = await User.findById(req.params.id);
      if (existing && !existing.riderProfile) {
        update.riderProfile = {
          isOnline: false,
          vehicleType: 'bike',
          vehicleNumber: '',
          cashInHandPaise: 0,
          earningsBalancePaise: 0,
          totalDeliveries: 0,
        };
      }
    }

    const user = await User.findByIdAndUpdate(req.params.id, update, { new: true }).populate(
      'cityId',
      'name slug'
    );
    if (!user) throw new AppError('User not found', 404);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
