import { Types } from 'mongoose';
import { User, IUser } from '../models/User';
import { City } from '../models/City';
import { getGridCell, haversineDistanceKm, shortestTripDistanceKm } from '../utils/geo';

export interface RiderMatchResult {
  rider: IUser;
  riderToStoreKm: number;
  storeToCustomerKm: number;
  totalTripKm: number;
  sameGrid: boolean;
  riderGridId: string;
}

/**
 * Finds the nearest eligible online delivery partner for a store -> customer order.
 * Prioritizes:
 *  1) Online, active, not COD-blocked (if COD)
 *  2) Same 6km x 6km square grid as the store
 *  3) Shortest Haversine distance from rider -> store
 */
export async function findNearestAvailableRider(params: {
  cityId: Types.ObjectId | string;
  storeLat: number;
  storeLng: number;
  customerLat: number;
  customerLng: number;
  paymentMethod: string;
}): Promise<RiderMatchResult | null> {
  const { cityId, storeLat, storeLng, customerLat, customerLng, paymentMethod } = params;

  const city = await City.findById(cityId).lean();
  const cashLimitPaise = city?.riderCashLimitPaise ?? 200000;
  const originLat = city?.center?.lat ?? 29.0;
  const originLng = city?.center?.lng ?? 79.0;
  const storeGrid = getGridCell(storeLat, storeLng, originLat, originLng);

  const onlineRiders = await User.find({
    role: 'delivery_partner',
    isActive: true,
    cityId,
    'riderProfile.isOnline': true,
  });

  const eligible = onlineRiders.filter((r) => {
    if (paymentMethod !== 'cod') return true;
    const cash = r.riderProfile?.cashInHandPaise ?? 0;
    return cash < cashLimitPaise;
  });

  if (eligible.length === 0) return null;

  const scored: RiderMatchResult[] = eligible.map((rider) => {
    const coords = rider.riderProfile?.location?.coordinates;
    const hasCoords = Array.isArray(coords) && coords.length === 2;
    const rLat = hasCoords ? coords[1] : storeLat;
    const rLng = hasCoords ? coords[0] : storeLng;
    const riderGrid = rider.riderProfile?.gridId || getGridCell(rLat, rLng, originLat, originLng).gridId;
    const trip = hasCoords
      ? shortestTripDistanceKm(rLat, rLng, storeLat, storeLng, customerLat, customerLng)
      : {
          riderToStoreKm: 0,
          storeToCustomerKm: haversineDistanceKm(storeLat, storeLng, customerLat, customerLng),
          totalTripKm: haversineDistanceKm(storeLat, storeLng, customerLat, customerLng),
        };

    return {
      rider,
      riderToStoreKm: trip.riderToStoreKm,
      storeToCustomerKm: trip.storeToCustomerKm,
      totalTripKm: trip.totalTripKm,
      sameGrid: riderGrid === storeGrid.gridId,
      riderGridId: riderGrid,
    };
  });

  scored.sort((a, b) => {
    if (a.sameGrid !== b.sameGrid) return a.sameGrid ? -1 : 1;
    if (a.riderToStoreKm !== b.riderToStoreKm) return a.riderToStoreKm - b.riderToStoreKm;
    return (a.rider.riderProfile?.totalDeliveries ?? 0) - (b.rider.riderProfile?.totalDeliveries ?? 0);
  });

  return scored[0];
}
