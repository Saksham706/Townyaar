import crypto from 'crypto';

export const GRID_SIZE_KM = 6;
// 1 degree of latitude is ~111.32 km everywhere on Earth
const KM_PER_DEG_LAT = 111.32;

export interface GridBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface GridCell {
  gridId: string;
  row: number;
  col: number;
  sizeKm: number;
  center: { lat: number; lng: number };
  bounds: GridBounds;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // Multiply by 1.25 road-tortuosity factor for small/hill towns
  return Number((R * c * 1.25).toFixed(2));
}
/**
 * Maps any (lat, lng) into a deterministic 6km x 6km square grid cell.
 * Uses a city/origin reference latitude so adjacent squares tile cleanly without gaps.
 */
export function getGridCell(
  lat: number,
  lng: number,
  originLat = 29.0,
  originLng = 79.0
): GridCell {
  const latStep = GRID_SIZE_KM / KM_PER_DEG_LAT;
  const cosLat = Math.max(0.2, Math.cos((originLat * Math.PI) / 180));
  const lngStep = GRID_SIZE_KM / (KM_PER_DEG_LAT * cosLat);

  const row = Math.floor((lat - originLat) / latStep);
  const col = Math.floor((lng - originLng) / lngStep);

  const minLat = Number((originLat + row * latStep).toFixed(6));
  const maxLat = Number((originLat + (row + 1) * latStep).toFixed(6));
  const minLng = Number((originLng + col * lngStep).toFixed(6));
  const maxLng = Number((originLng + (col + 1) * lngStep).toFixed(6));

  return {
    gridId: `SQ_${row}_${col}`,
    row,
    col,
    sizeKm: GRID_SIZE_KM,
    center: {
      lat: Number(((minLat + maxLat) / 2).toFixed(6)),
      lng: Number(((minLng + maxLng) / 2).toFixed(6)),
    },
    bounds: { minLat, maxLat, minLng, maxLng },
  };
}

/**
 * Generates a (2*rings + 1) x (2*rings + 1) matrix of adjacent 6km x 6km square cells
 * centered around (centerLat, centerLng).
 */
export function buildCityGrid(
  centerLat: number,
  centerLng: number,
  rings = 2,
  originLat = 29.0,
  originLng = 79.0
): GridCell[] {
  const centerCell = getGridCell(centerLat, centerLng, originLat, originLng);
  const latStep = GRID_SIZE_KM / KM_PER_DEG_LAT;
  const cosLat = Math.max(0.2, Math.cos((originLat * Math.PI) / 180));
  const lngStep = GRID_SIZE_KM / (KM_PER_DEG_LAT * cosLat);

  const cells: GridCell[] = [];
  for (let r = centerCell.row - rings; r <= centerCell.row + rings; r++) {
    for (let c = centerCell.col - rings; c <= centerCell.col + rings; c++) {
      const minLat = Number((originLat + r * latStep).toFixed(6));
      const maxLat = Number((originLat + (r + 1) * latStep).toFixed(6));
      const minLng = Number((originLng + c * lngStep).toFixed(6));
      const maxLng = Number((originLng + (c + 1) * lngStep).toFixed(6));
      cells.push({
        gridId: `SQ_${r}_${c}`,
        row: r,
        col: c,
        sizeKm: GRID_SIZE_KM,
        center: {
          lat: Number(((minLat + maxLat) / 2).toFixed(6)),
          lng: Number(((minLng + maxLng) / 2).toFixed(6)),
        },
        bounds: { minLat, maxLat, minLng, maxLng },
      });
    }
  }
  return cells;
}

/**
 * Computes shortest multi-leg delivery trip distance: Rider -> Store -> Customer.
 */
export function shortestTripDistanceKm(
  riderLat: number,
  riderLng: number,
  storeLat: number,
  storeLng: number,
  customerLat: number,
  customerLng: number
): { riderToStoreKm: number; storeToCustomerKm: number; totalTripKm: number } {
  const riderToStoreKm = haversineDistanceKm(riderLat, riderLng, storeLat, storeLng);
  const storeToCustomerKm = haversineDistanceKm(storeLat, storeLng, customerLat, customerLng);
  return {
    riderToStoreKm,
    storeToCustomerKm,
    totalTripKm: Number((riderToStoreKm + storeToCustomerKm).toFixed(2)),
  };
}

export function generate4DigitOtp(): string {
  return String(crypto.randomInt(1000, 10000));
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}
