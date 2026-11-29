const mongoose = require('mongoose');

const DEFAULT = {
  lat: Number(process.env.DEFAULT_LAT) || -12.0262,
  lng: Number(process.env.DEFAULT_LNG) || -76.9051,
};

// Envuelve handlers async para que los errores lleguen al middleware de errores.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Distancia en metros entre dos puntos {lat,lng}.
function haversine(a, b) {
  const R = 6371000, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Ubicación conocida del usuario o la zona por defecto.
const posOf = (u) => (u && u.ubicacion && u.ubicacion.lat != null ? { lat: u.ubicacion.lat, lng: u.ubicacion.lng } : DEFAULT);

const isId = (v) => mongoose.isValidObjectId(v) && String(new mongoose.Types.ObjectId(v)) === String(v);
const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
const validLat = (v) => Number.isFinite(v) && v >= -90 && v <= 90;
const validLng = (v) => Number.isFinite(v) && v >= -180 && v <= 180;
const str = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.trim().length <= max;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fail = (status, message) => Object.assign(new Error(message), { status });

module.exports = { DEFAULT, wrap, haversine, posOf, isId, num, validLat, validLng, str, escapeRegex, fail };
