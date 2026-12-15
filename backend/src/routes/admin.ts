import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User';
import { Order, OrderStatus } from '../models/Order';
import { Store } from '../models/Store';
import { City } from '../models/City';
import { MasterProduct } from '../models/MasterProduct';
import { LedgerEntry } from '../models/LedgerEntry';
import { ActivityLog } from '../models/ActivityLog';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { buildCityGrid, getGridCell } from '../utils/geo';

const router = Router();

type AnalyticsPeriod = 'today' | 'yesterday' | 'weekly' | 'monthly' | 'yearly';

function buildTimeWindow(period: AnalyticsPeriod) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  if (period === 'today') {
    const buckets = Array.from({ length: 12 }, (_, idx) => {
      const startHour = idx * 2;
      const from = new Date(startOfToday.getTime() + startHour * 3600 * 1000);
      const to = new Date(from.getTime() + 2 * 3600 * 1000 - 1);
      return {
        label: `${String(startHour).padStart(2, '0')}:00`,
        from,
        to,
      };
    });
    return { start: startOfToday, end: now, buckets };
  }

  if (period === 'yesterday') {
    const start = new Date(startOfToday.getTime() - 24 * 3600 * 1000);
    const end = new Date(startOfToday.getTime() - 1);
    const buckets = Array.from({ length: 12 }, (_, idx) => {
      const startHour = idx * 2;
      const from = new Date(start.getTime() + startHour * 3600 * 1000);
      const to = new Date(from.getTime() + 2 * 3600 * 1000 - 1);
      return {
        label: `${String(startHour).padStart(2, '0')}:00`,
        from,
        to,
      };
    });
    return { start, end, buckets };
  }

  if (period === 'weekly') {
    const start = new Date(startOfToday.getTime() - 6 * 24 * 3600 * 1000);
    const buckets = Array.from({ length: 7 }, (_, idx) => {
      const from = new Date(start.getTime() + idx * 24 * 3600 * 1000);
      const to = new Date(from.getTime() + 24 * 3600 * 1000 - 1);
      return {
        label: from.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }),
        from,
        to,
      };
    });
    return { start, end: now, buckets };
  }

  if (period === 'monthly') {
    const start = new Date(startOfToday.getTime() - 29 * 24 * 3600 * 1000);
    const buckets = Array.from({ length: 30 }, (_, idx) => {
      const from = new Date(start.getTime() + idx * 24 * 3600 * 1000);
      const to = new Date(from.getTime() + 24 * 3600 * 1000 - 1);
      return {
        label: from.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        from,
        to,
      };
    });
    return { start, end: now, buckets };
  }

  // yearly: last 12 months including current month
  const start = new Date(now.getFullYear(), now.getMonth() - 11, 1, 0, 0, 0, 0);
  const buckets = Array.from({ length: 12 }, (_, idx) => {
    const from = new Date(start.getFullYear(), start.getMonth() + idx, 1, 0, 0, 0, 0);
    const to = new Date(from.getFullYear(), from.getMonth() + 1, 0, 23, 59, 59, 999);
    return {
      label: from.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      from,
      to,
    };
  });
  return { start, end: now, buckets };
}

router.get(
  '/analytics',
  requireAuth,
  requireRole('city_manager', 'super_admin'),
  async (req: AuthRequest, res, next) => {
    try {
      const periodParam = String(req.query.period || 'monthly') as AnalyticsPeriod;
      const period: AnalyticsPeriod = ['today', 'yesterday', 'weekly', 'monthly', 'yearly'].includes(
        periodParam
      )
        ? periodParam
        : 'monthly';

      const cityFilter: Record<string, unknown> = {};
      let selectedManager: {
        _id: string;
        name: string;
        phone: string;
        cityName: string;
        cityId: string;
      } | null = null;

      if (req.user!.role === 'city_manager' && req.user!.cityId) {
        cityFilter.cityId = req.user!.cityId;
      } else if (req.query.cityManagerId) {
        const manager = await User.findOne({
          _id: String(req.query.cityManagerId),
          role: 'city_manager',
        })
          .populate('cityId', 'name')
          .lean();

        if (!manager) {
          throw new AppError('Selected City Manager not found', 404);
        }
        if (manager.cityId) {
          const cid =
            typeof manager.cityId === 'object' && '_id' in manager.cityId
              ? String((manager.cityId as { _id: unknown })._id)
              : String(manager.cityId);
          const cname =
            typeof manager.cityId === 'object' && 'name' in manager.cityId
              ? String((manager.cityId as { name: string }).name)
              : '';
          cityFilter.cityId = cid;
          selectedManager = {
            _id: String(manager._id),
            name: manager.name,
            phone: manager.phone,
            cityName: cname,
            cityId: cid,
          };
        }
      } else if (req.query.cityId) {
        cityFilter.cityId = String(req.query.cityId);
      }

      const { start, end, buckets } = buildTimeWindow(period);
      const orderWindowFilter = {
        ...cityFilter,
        createdAt: { $gte: start, $lte: end },
      };

      const [
        orders,
        storesCount,
        ridersCount,
        customersCount,
        masterProductsCount,
        citiesCount,
        platformLedger,
        cityManagersRaw,
      ] = await Promise.all([
        Order.find(orderWindowFilter)
          .populate('storeId', 'name')
          .populate('customerId', 'name phone')
          .populate('cityId', 'name')
          .sort({ createdAt: -1 })
          .lean(),
        Store.countDocuments(cityFilter),
        User.countDocuments({ ...cityFilter, role: 'delivery_partner' }),
        User.countDocuments({ ...cityFilter, role: 'customer' }),
        MasterProduct.countDocuments(),
        cityFilter.cityId ? Promise.resolve(1) : City.countDocuments(),
        LedgerEntry.find({
          ...cityFilter,
          entityType: 'platform',
          createdAt: { $gte: start, $lte: end },
        }).lean(),
        User.find({ role: 'city_manager' })
          .select('name phone cityId isActive')
          .populate('cityId', 'name slug')
          .sort({ name: 1 })
          .lean(),
      ]);

      const deliveredOrders = orders.filter((o) => o.status === 'DELIVERED');
      const cancelledOrRejectedOrders = orders.filter((o) =>
        ['CANCELLED', 'REJECTED'].includes(o.status)
      );
      const activeOrdersList = orders.filter(
        (o) => !['DELIVERED', 'REJECTED', 'CANCELLED'].includes(o.status)
      );
      const nonCancelledOrders = orders.filter(
        (o) => !['REJECTED', 'CANCELLED'].includes(o.status)
      );

      // Total payment: delivered orders + prepaid paid orders
      const paidOrDeliveredOrders = orders.filter(
        (o) => o.status === 'DELIVERED' || o.paymentStatus === 'paid'
      );

      const gmvPaise = deliveredOrders.reduce((acc, o) => acc + o.pricing.grandTotalPaise, 0);
      const totalPaymentsPaise = paidOrDeliveredOrders.reduce(
        (acc, o) => acc + o.pricing.grandTotalPaise,
        0
      );
      const grossOrderValuePaise = nonCancelledOrders.reduce(
        (acc, o) => acc + o.pricing.grandTotalPaise,
        0
      );

      const codOrders = deliveredOrders.filter((o) => o.paymentMethod === 'cod').length;
      const upiDoorstepOrders = deliveredOrders.filter(
        (o) => o.paymentMethod === 'upi_on_delivery'
      ).length;
      const onlineOrders = orders.filter(
        (o) => o.paymentMethod === 'online' && !['REJECTED', 'CANCELLED'].includes(o.status)
      ).length;

      const codPaymentsPaise = deliveredOrders
        .filter((o) => o.paymentStatus === 'collected_cod' || o.paymentMethod === 'cod')
        .reduce((acc, o) => acc + o.pricing.grandTotalPaise, 0);
      const upiDoorstepPaymentsPaise = deliveredOrders
        .filter(
          (o) =>
            o.paymentStatus === 'collected_upi_doorstep' || o.paymentMethod === 'upi_on_delivery'
        )
        .reduce((acc, o) => acc + o.pricing.grandTotalPaise, 0);
      const onlinePaymentsPaise = orders
        .filter((o) => o.paymentMethod === 'online' && o.paymentStatus === 'paid')
        .reduce((acc, o) => acc + o.pricing.grandTotalPaise, 0);

      const platformRevenuePaise = platformLedger.reduce(
        (acc, l) => acc + (l.direction === 'credit' ? l.amountPaise : -l.amountPaise),
        0
      );
      const storePayablesPaise = deliveredOrders.reduce(
        (acc, o) => acc + o.pricing.storeNetPaise,
        0
      );
      const riderPayoutsPaise = deliveredOrders.reduce(
        (acc, o) => acc + o.pricing.riderPayoutPaise,
        0
      );

      const avgOrderValuePaise =
        nonCancelledOrders.length > 0
          ? Math.round(grossOrderValuePaise / nonCancelledOrders.length)
          : 0;

      const statusCounts: Record<OrderStatus, number> = {
        PENDING_PAYMENT: 0,
        PENDING_SHOP_ACCEPTANCE: 0,
        ACCEPTED: 0,
        PREPARING: 0,
        READY_FOR_PICKUP: 0,
        OUT_FOR_DELIVERY: 0,
        DELIVERED: 0,
        REJECTED: 0,
        CANCELLED: 0,
      };
      orders.forEach((o) => {
        if (statusCounts[o.status] !== undefined) {
          statusCounts[o.status] += 1;
        }
      });

      const timeSeries = buckets.map((bucket) => {
        const bucketOrders = orders.filter((o) => {
          const t = new Date(o.createdAt).getTime();
          return t >= bucket.from.getTime() && t <= bucket.to.getTime();
        });
        const bucketValid = bucketOrders.filter(
          (o) => !['REJECTED', 'CANCELLED'].includes(o.status)
        );
        const bucketDelivered = bucketOrders.filter((o) => o.status === 'DELIVERED');
        const bucketPaid = bucketOrders.filter(
          (o) => o.status === 'DELIVERED' || o.paymentStatus === 'paid'
        );

        const paymentPaise = bucketPaid.reduce((s, o) => s + o.pricing.grandTotalPaise, 0);
        const codPaise = bucketDelivered
          .filter((o) => o.paymentMethod === 'cod')
          .reduce((s, o) => s + o.pricing.grandTotalPaise, 0);
        const onlineOrUpiPaise = paymentPaise - codPaise;
        const revenuePaise = bucketDelivered.reduce(
          (s, o) =>
            s +
            o.pricing.commissionPaise +
            Math.max(0, o.pricing.deliveryFeePaise - o.pricing.riderPayoutPaise),
          0
        );

        return {
          label: bucket.label,
          orders: bucketValid.length,
          delivered: bucketDelivered.length,
          paymentPaise,
          revenuePaise,
          codPaise,
          onlineOrUpiPaise: Math.max(0, onlineOrUpiPaise),
        };
      });

      const recentOrders = orders.slice(0, 8).map((o) => ({
        _id: o._id,
        orderNumber: o.orderNumber,
        storeName:
          typeof o.storeId === 'object' && o.storeId && 'name' in o.storeId
            ? (o.storeId as { name: string }).name
            : '',
        customerName:
          typeof o.customerId === 'object' && o.customerId && 'name' in o.customerId
            ? (o.customerId as { name: string }).name
            : '',
        cityName:
          typeof o.cityId === 'object' && o.cityId && 'name' in o.cityId
            ? (o.cityId as { name: string }).name
            : '',
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        status: o.status,
        grandTotalPaise: o.pricing.grandTotalPaise,
        createdAt: o.createdAt,
      }));

      res.json({
        period,
        selectedManager,
        cityManagers: cityManagersRaw,
        totalOrders: orders.length,
        deliveredOrders: deliveredOrders.length,
        activeOrders: activeOrdersList.length,
        cancelledOrders: cancelledOrRejectedOrders.length,
        gmvPaise,
        totalPaymentsPaise,
        grossOrderValuePaise,
        platformRevenuePaise,
        storePayablesPaise,
        riderPayoutsPaise,
        avgOrderValuePaise,
        codOrders,
        upiDoorstepOrders,
        onlineOrders,
        codPaymentsPaise,
        upiDoorstepPaymentsPaise,
        onlinePaymentsPaise,
        storesCount,
        ridersCount,
        customersCount,
        masterProductsCount,
        citiesCount,
        statusCounts,
        timeSeries,
        recentOrders,
      });
    } catch (err) {
      next(err);
    }
  }
);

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
        phone: z
          .string()
          .transform((v) => v.replace(/\D/g, '').slice(-10))
          .refine((v) => /^\d{10}$/.test(v), 'Enter a valid 10-digit mobile number'),
        name: z.string().trim().min(2, 'Name must be at least 2 characters'),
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

router.delete('/users/:id', requireAuth, requireRole('super_admin'), async (req: AuthRequest, res, next) => {
  try {
    if (String(req.params.id) === req.user!.id) {
      throw new AppError('You cannot delete your own active Super Admin account', 400);
    }
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) throw new AppError('User not found', 404);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

/**
 * 6km x 6km Square Grid Live Overview for Location Admins & Super Admin
 */
router.get('/grid-overview', requireAuth, requireRole('city_manager', 'super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const currentUser = await User.findById(req.user!.id).lean();
    const requestedCityId = req.query.cityId ? String(req.query.cityId) : '';

    let targetCity = null;
    if (req.user!.role === 'city_manager' && currentUser?.cityId) {
      targetCity = await City.findById(currentUser.cityId).lean();
    } else if (requestedCityId) {
      targetCity = await City.findById(requestedCityId).lean();
    } else {
      targetCity = await City.findOne({ isActive: true }).lean();
    }

    const originLat = targetCity?.center?.lat ?? 29.0;
    const originLng = targetCity?.center?.lng ?? 79.0;
    const rings = Math.min(4, Math.max(1, Number(req.query.rings) || 2));
    const gridCells = buildCityGrid(originLat, originLng, rings, originLat, originLng);

    const assignedGridIds =
      req.user!.role === 'city_manager' ? currentUser?.assignedGridIds || [] : [];

    const cityFilter: Record<string, unknown> = targetCity ? { cityId: targetCity._id } : {};

    const [storesRaw, ridersRaw, activeOrdersRaw, activitiesRaw] = await Promise.all([
      Store.find(cityFilter).select('name address location deliveryRadiusKm isOpen isApproved ownerId').populate('ownerId', 'name phone').lean(),
      User.find({ ...cityFilter, role: 'delivery_partner', isActive: true })
        .select('name phone riderProfile cityId')
        .lean(),
      Order.find({
        ...cityFilter,
        status: { $nin: ['DELIVERED', 'CANCELLED', 'REJECTED'] },
      })
        .populate('customerId', 'name phone')
        .populate('storeId', 'name address location')
        .populate('deliveryPartnerId', 'name phone riderProfile')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      ActivityLog.find(
        assignedGridIds.length > 0
          ? { ...cityFilter, gridId: { $in: assignedGridIds } }
          : cityFilter
      )
        .sort({ createdAt: -1 })
        .limit(60)
        .lean(),
    ]);

    const stores = storesRaw.map((s) => {
      const [sLng, sLat] = s.location?.coordinates || [originLng, originLat];
      const cell = getGridCell(sLat, sLng, originLat, originLng);
      return { ...s, lat: sLat, lng: sLng, gridId: cell.gridId };
    });

    const riders = ridersRaw.map((r) => {
      const coords = r.riderProfile?.location?.coordinates;
      const hasCoords = Array.isArray(coords) && coords.length === 2;
      const rLat = hasCoords ? coords[1] : originLat;
      const rLng = hasCoords ? coords[0] : originLng;
      const cell = getGridCell(rLat, rLng, originLat, originLng);
      return {
        _id: r._id,
        name: r.name,
        phone: r.phone,
        isOnline: Boolean(r.riderProfile?.isOnline),
        vehicleType: r.riderProfile?.vehicleType || 'bike',
        lat: rLat,
        lng: rLng,
        hasLiveCoords: hasCoords,
        gridId: r.riderProfile?.gridId || cell.gridId,
        lastLocationAt: r.riderProfile?.lastLocationAt,
      };
    });

    const filterByGrid = (gridId?: string) =>
      assignedGridIds.length === 0 || (gridId ? assignedGridIds.includes(gridId) : false);

    res.json({
      city: targetCity,
      gridCells,
      assignedGridIds,
      stores: stores.filter((s) => filterByGrid(s.gridId)),
      riders: riders.filter((r) => filterByGrid(r.gridId)),
      activeOrders: activeOrdersRaw.filter((o) =>
        filterByGrid(o.storeGridId || o.customerGridId)
      ),
      activities: activitiesRaw,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Super Admin assigns 6km x 6km square grid IDs to a Location Admin (city_manager)
 */
router.patch('/managers/:id/grids', requireAuth, requireRole('super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const { assignedGridIds, cityId } = z
      .object({
        assignedGridIds: z.array(z.string()),
        cityId: z.string().optional(),
      })
      .parse(req.body);

    const update: Record<string, unknown> = { assignedGridIds };
    if (cityId) update.cityId = cityId;

    const manager = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'city_manager' },
      update,
      { new: true }
    )
      .populate('cityId', 'name slug')
      .lean();

    if (!manager) throw new AppError('Location Admin (city_manager) not found', 404);
    res.json({ manager });
  } catch (err) {
    next(err);
  }
});

export default router;
