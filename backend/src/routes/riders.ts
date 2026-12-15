import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User';
import { Order } from '../models/Order';
import { City } from '../models/City';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { getGridCell, shortestTripDistanceKm } from '../utils/geo';
import { emitRiderLocationEvent } from '../services/socket';
import { recordActivity } from '../services/activity';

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
    const isOnline = Boolean(rider.riderProfile?.isOnline);

    if (!isOnline) {
      res.json({
        orders: [],
        isOnline: false,
        cashInHandPaise,
        cashLimitPaise,
        codBlocked: cashInHandPaise >= cashLimitPaise,
      });
      return;
    }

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

    const originLat = city?.center?.lat ?? 29.0;
    const originLng = city?.center?.lng ?? 79.0;
    const rCoords = rider.riderProfile?.location?.coordinates;
    const hasRiderCoords = Array.isArray(rCoords) && rCoords.length === 2;
    const riderLat = hasRiderCoords ? rCoords[1] : originLat;
    const riderLng = hasRiderCoords ? rCoords[0] : originLng;
    const riderGrid = getGridCell(riderLat, riderLng, originLat, originLng);

    const enrichedOrders = orders
      .map((o) => {
        const storeObj = o.storeId as unknown as { location?: { coordinates?: [number, number] } };
        const [sLng, sLat] = storeObj?.location?.coordinates || [originLng, originLat];
        const cLat = o.deliveryAddress?.lat ?? sLat;
        const cLng = o.deliveryAddress?.lng ?? sLng;
        const trip = shortestTripDistanceKm(riderLat, riderLng, sLat, sLng, cLat, cLng);
        const storeGrid = getGridCell(sLat, sLng, originLat, originLng);
        return {
          ...o,
          riderToStoreKm: trip.riderToStoreKm,
          storeToCustomerKm: trip.storeToCustomerKm,
          totalTripKm: trip.totalTripKm,
          sameGrid: storeGrid.gridId === riderGrid.gridId,
        };
      })
      .sort((a, b) => {
        if (a.sameGrid !== b.sameGrid) return a.sameGrid ? -1 : 1;
        return a.totalTripKm - b.totalTripKm;
      });

    res.json({
      orders: enrichedOrders,
      isOnline: true,
      cashInHandPaise,
      cashLimitPaise,
      codBlocked: cashInHandPaise >= cashLimitPaise,
      riderGridId: riderGrid.gridId,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Rider updates live GPS/map location -> maps to 6km x 6km square grid & notifies admins
 */
router.post('/location', requireAuth, requireRole('delivery_partner'), async (req: AuthRequest, res, next) => {
  try {
    const { lat, lng } = z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
      })
      .parse(req.body);

    const rider = await User.findById(req.user!.id);
    if (!rider) throw new AppError('Rider not found', 404);

    const city = rider.cityId ? await City.findById(rider.cityId).lean() : null;
    const originLat = city?.center?.lat ?? 29.0;
    const originLng = city?.center?.lng ?? 79.0;
    const cell = getGridCell(lat, lng, originLat, originLng);

    if (!rider.riderProfile) {
      rider.riderProfile = {
        isOnline: true,
        vehicleType: 'bike',
        vehicleNumber: '',
        cashInHandPaise: 0,
        earningsBalancePaise: 0,
        totalDeliveries: 0,
      };
    }

    rider.riderProfile.location = {
      type: 'Point',
      coordinates: [lng, lat],
    };
    rider.riderProfile.gridId = cell.gridId;
    rider.riderProfile.lastLocationAt = new Date();
    await rider.save();

    emitRiderLocationEvent({
      riderId: String(rider._id),
      cityId: rider.cityId,
      gridId: cell.gridId,
      lat,
      lng,
      name: rider.name,
    });

    await recordActivity({
      cityId: rider.cityId,
      gridId: cell.gridId,
      actorId: rider._id,
      actorRole: 'delivery_partner',
      actorName: rider.name,
      action: 'RIDER_LOCATION_UPDATED',
      message: `Rider ${rider.name} active in 6km² zone ${cell.gridId}`,
      location: { lat, lng },
    });

    res.json({ user: rider, gridCell: cell });
  } catch (err) {
    next(err);
  }
});

export default router;
