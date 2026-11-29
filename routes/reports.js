const router = require('express').Router();
const Report = require('../models/Report');
const { role } = require('../middleware/auth');
const realtime = require('../services/realtime');
const { wrap, haversine, posOf, isId, num, validLat, validLng, str, fail } = require('../utils/helpers');

const NEAR_M = 3000;
const PRIO = { heridos: 'alta', incendio: 'alta', derrumbe: 'alta', inundacion: 'alta', bloqueo: 'media', otro: 'baja' };

// Serenazgo: todos. Otros: los propios + los verificados a menos de 3 km.
router.get('/', wrap(async (req, res) => {
  const populate = 'nombre apellido';
  if (req.user.rol === 'serenazgo') return res.json({ reports: await Report.find().sort({ createdAt: -1 }).limit(300).populate('creadoPor', populate) });
  const pos = posOf(req.user);
  const list = await Report.find({ $or: [{ creadoPor: req.user._id }, { estado: 'verificado' }] }).sort({ createdAt: -1 }).limit(200).populate('creadoPor', populate);
  res.json({ reports: list.filter((r) => String(r.creadoPor._id || r.creadoPor) === String(req.user._id) || haversine(pos, r) <= NEAR_M) });
}));

router.post('/', wrap(async (req, res) => {
  const b = req.body || {};
  const lat = num(b.lat), lng = num(b.lng);
  if (!Report.TIPOS.includes(b.tipo)) throw fail(400, 'Selecciona el tipo de incidente.');
  if (!str(b.referencia, 3, 120)) throw fail(400, 'Indica una ubicación de referencia (3 a 120 caracteres).');
  if (!str(b.descripcion, 10, 500)) throw fail(400, 'La descripción debe tener entre 10 y 500 caracteres.');
  if (!validLat(lat) || !validLng(lng)) throw fail(400, 'Ubicación no válida.');
  const report = await Report.create({
    tipo: b.tipo, referencia: b.referencia.trim(), descripcion: b.descripcion.trim(), lat, lng,
    prioridad: PRIO[b.tipo], creadoPor: req.user._id,
  });
  realtime.toRoles(['serenazgo'], 'report', { id: String(report._id), tipo: report.tipo, referencia: report.referencia });
  res.status(201).json({ report });
}));

router.patch('/:id', role('serenazgo'), wrap(async (req, res) => {
  if (!isId(req.params.id)) throw fail(400, 'Id no válido.');
  if (!Report.ESTADOS.includes(req.body.estado)) throw fail(400, 'Estado no válido.');
  const report = await Report.findByIdAndUpdate(req.params.id, { estado: req.body.estado, revisadoPor: req.user._id }, { new: true });
  if (!report) throw fail(404, 'Reporte no encontrado.');
  if (report.estado === 'verificado') realtime.toZone({ lat: report.lat, lng: report.lng }, NEAR_M, 'refresh', { motivo: 'reporte_verificado' });
  res.json({ report });
}));

module.exports = router;
