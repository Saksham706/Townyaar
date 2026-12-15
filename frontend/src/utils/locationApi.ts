export interface GeoResult {
  lat: number;
  lng: number;
  area?: string;
  state?: string;
}

/**
 * Free, no-API-key reverse geocoding (BigDataCloud primary, Nominatim fallback)
 */
export async function reverseGeocodeCoords(
  lat: number,
  lng: number
): Promise<{ area: string; state: string }> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
    );
    if (res.ok) {
      const data = await res.json();
      const area = data.locality || data.city || data.principalSubdivision || '';
      const state = data.principalSubdivision || '';
      if (area) return { area, state };
    }
  } catch {
    // fallback to Nominatim
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`
    );
    if (res.ok) {
      const data = await res.json();
      const addr = data?.address || {};
      const area =
        addr.suburb ||
        addr.neighbourhood ||
        addr.town ||
        addr.city ||
        addr.village ||
        addr.state_district ||
        '';
      return { area, state: addr.state || '' };
    }
  } catch {
    // ignore
  }

  return { area: '', state: '' };
}

/**
 * Free, no-API-key IP-based location fallback (ipwho.is primary, ipapi.co fallback)
 * Used when browser GPS permission is denied, blocked, or unavailable.
 */
export async function detectLocationByIP(): Promise<GeoResult | null> {
  try {
    const res = await fetch('https://ipwho.is/');
    if (res.ok) {
      const data = await res.json();
      if (data.success !== false && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
        return {
          lat: data.latitude,
          lng: data.longitude,
          area: data.city || '',
          state: data.region || '',
        };
      }
    }
  } catch {
    // fallback to ipapi.co
  }

  try {
    const res = await fetch('https://ipapi.co/json/');
    if (res.ok) {
      const data = await res.json();
      if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
        return {
          lat: data.latitude,
          lng: data.longitude,
          area: data.city || '',
          state: data.region || '',
        };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Free, no-API-key forward geocoding for manual city/area/pincode lookup
 * (Photon Komoot primary, Nominatim fallback)
 */
export async function forwardGeocodeQuery(query: string): Promise<GeoResult | null> {
  try {
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1`
    );
    if (res.ok) {
      const data = await res.json();
      const feat = data?.features?.[0];
      const coords = feat?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        const lng = Number(coords[0]);
        const lat = Number(coords[1]);
        const props = feat?.properties || {};
        if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
          return {
            lat,
            lng,
            area: props.city || props.name || props.town || '',
            state: props.state || '',
          };
        }
      }
    }
  } catch {
    // fallback to Nominatim
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(query)}&limit=1`
    );
    if (res.ok) {
      const results = await res.json();
      if (Array.isArray(results) && results.length > 0) {
        const lat = Number(results[0].lat);
        const lng = Number(results[0].lon);
        if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
          return { lat, lng };
        }
      }
    }
  } catch {
    // ignore
  }

  return null;
}

export interface PincodeLookupResult {
  valid: boolean;
  pincode: string;
  area: string;
  district: string;
  state: string;
  lat?: number;
  lng?: number;
}

/**
 * Free India Post Pincode API + coordinate geocoding
 */
export async function lookupIndianPincode(pincode: string): Promise<PincodeLookupResult> {
  const clean = pincode.replace(/\D/g, '').slice(0, 6);
  if (clean.length !== 6) {
    return { valid: false, pincode: clean, area: '', district: '', state: '' };
  }

  let area = '';
  let district = '';
  let state = '';
  let valid = false;

  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`);
    if (res.ok) {
      const data = await res.json();
      const first = Array.isArray(data) ? data[0] : null;
      const po = first?.PostOffice?.[0];
      if (first?.Status === 'Success' && po) {
        valid = true;
        area = po.Block && po.Block !== 'NA' ? po.Block : po.Name || po.District || '';
        district = po.District || '';
        state = po.State || '';
      }
    }
  } catch {
    // fallback to forward geocoder below
  }

  const geo = await forwardGeocodeQuery(
    area && state ? `${clean}, ${area}, ${state}, India` : `${clean}, India`
  );

  if (!valid && geo) {
    valid = true;
    area = geo.area || clean;
    state = geo.state || '';
  }

  return {
    valid,
    pincode: clean,
    area: area || district || clean,
    district,
    state,
    lat: geo?.lat,
    lng: geo?.lng,
  };
}
