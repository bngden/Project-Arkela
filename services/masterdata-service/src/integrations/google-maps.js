'use strict';

const { env } = require('@arkela/common');

const GEOCODE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';

/**
 * MDS-31 Klien Google Geocoding: alamat (atau place_id) -> { place_id, lat, lng }.
 * - Hasil di-cache per place_id (alamat yang sama tidak memanggil API dua kali).
 * - Tanpa API key, galat jaringan, timeout, atau status non-OK -> mengembalikan null (BUKAN melempar),
 *   sehingga pemanggil dapat meminta pin manual (SRS Tabel 10.1) tanpa menggagalkan transaksi bisnis.
 */
function createMapsClient({ logger, fetchImpl = fetch, apiKey = env('GOOGLE_MAPS_API_KEY', ''), timeoutMs = 3000, maxCache = 5000 } = {}) {
  const byPlaceId = new Map();
  const placeIdByAddress = new Map();

  const remember = (map, key, value) => {
    if (map.size >= maxCache) map.delete(map.keys().next().value);
    map.set(key, value);
  };

  async function call(params) {
    if (!apiKey) return null;
    try {
      const url = `${GEOCODE_URL}?${new URLSearchParams({ ...params, key: apiKey, region: 'id', language: 'id' })}`;
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      if (body.status !== 'OK' || !body.results || !body.results[0]) {
        if (logger && body.status !== 'ZERO_RESULTS') logger.warn({ status: body.status }, 'geocoding tidak berhasil');
        return null;
      }
      const hit = body.results[0];
      return { place_id: hit.place_id, lat: hit.geometry.location.lat, lng: hit.geometry.location.lng };
    } catch (err) {
      if (logger) logger.warn({ err: err.message }, 'geocoding gagal; gunakan pin manual');
      return null;
    }
  }

  const normalize = (address) => String(address).trim().toLowerCase().replace(/\s+/g, ' ');

  /** Geokode teks alamat. */
  async function geocode(address) {
    const key = normalize(address);
    const cachedId = placeIdByAddress.get(key);
    if (cachedId && byPlaceId.has(cachedId)) return byPlaceId.get(cachedId);
    const result = await call({ address: String(address) });
    if (result) {
      remember(byPlaceId, result.place_id, result);
      remember(placeIdByAddress, key, result.place_id);
    }
    return result;
  }

  /** Cari titik dari place_id (mis. hasil Places Autocomplete di klien). */
  async function lookupPlaceId(placeId) {
    if (byPlaceId.has(placeId)) return byPlaceId.get(placeId);
    const result = await call({ place_id: placeId });
    if (result) remember(byPlaceId, result.place_id, result);
    return result;
  }

  return { geocode, lookupPlaceId, isConfigured: () => Boolean(apiKey) };
}

module.exports = { createMapsClient };
