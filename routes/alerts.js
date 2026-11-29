const router = require('express').Router();
const Alert = require('../models/Alert');
const { role } = require('../middleware/auth');
const realtime = require('../services/realtime');
const { wrap, haversine, posOf, isId, num, validLat, validLng, str, fail } = require('../utils/helpers');

const NOMBRE = { huaico: 'Huaico', sismo: 'Sismo', inundacion: 'Inundación', lluvia: 'Lluvia intensa', gas: 'Fuga de gas', incendio: 'Incendio', otro: 'Otra emergencia' };

// Serenazgo ve todas; residentes y visitantes solo las que cubren su ubicación (últimas 48 h).
router.get('/', wrap(async (req, res) => {
  if (req.user.rol === 'serenazgo') return res.json({ alerts: await Alert.find().sort({ createdAt: -1 }).limit(100) });
  const list = await Alert.find({ createdAt: { $gte: new Date(Date.now() - 48 * 3600e3) } }).sort({ createdAt: -1 }).limit(200);
  const pos = posOf(req.user);
  res.json({ alerts: list.filter((a) => haversine(pos, a.centro) <= a.radioM) });
}));

router.post('/', role('serenazgo'), wrap(async (req, res) => {
  const b = req.body || {};
  const lat = num(b.lat), lng = num(b.lng), radioM = b.radioM === undefined ? 1500 : num(b.radioM);
  if (!Alert.TIPOS.includes(b.tipo)) throw fail(400, 'Tipo de alerta no válido.');
  if (!Alert.NIVELES.includes(b.nivel)) throw fail(400, 'Nivel no válido.');
  if (!str(b.zona, 2, 80)) throw fail(400, 'Indica la zona (2 a 80 caracteres).');
  if (!str(b.mensaje, 5, 500)) throw fail(400, 'Escribe el mensaje (5 a 500 caracteres).');
  if (!validLat(lat) || !validLng(lng)) throw fail(400, 'Ubicación no válida.');
  if (!Number.isFinite(radioM) || radioM < 100 || radioM > 20000) throw fail(400, 'El radio debe estar entre 100 y 20 000 m.');

  const alert = await Alert.create({
    tipo: b.tipo, nivel: b.nivel, zona: b.zona.trim(), mensaje: b.mensaje.trim(), centro: { lat, lng }, radioM,
    titulo: `${NOMBRE[b.tipo]} · ${b.zona.trim()}`, creadaPor: req.user._id,
  });
  realtime.toZone(alert.centro, alert.radioM, 'alert', alert.toJSON()); // llega solo a quien está en la zona
  res.status(201).json({ alert });
}));

router.patch('/:id/resolve', role('serenazgo'), wrap(async (req, res) => {
  if (!isId(req.params.id)) throw fail(400, 'Id no válido.');
  const alert = await Alert.findByIdAndUpdate(req.params.id, { estado: 'resuelta' }, { new: true });
  if (!alert) throw fail(404, 'Alerta no encontrada.');
  realtime.toZone(alert.centro, alert.radioM, 'refresh', { motivo: 'alerta_resuelta' });
  res.json({ alert });
}));

module.exports = router;
