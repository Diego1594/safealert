const router = require('express').Router();
const Family = require('../models/Family');
const realtime = require('../services/realtime');
const { wrap, num, validLat, validLng, fail } = require('../utils/helpers');

router.patch('/location', wrap(async (req, res) => {
  const lat = num(req.body.lat), lng = num(req.body.lng);
  if (!validLat(lat) || !validLng(lng)) throw fail(400, 'Ubicación no válida.');
  req.user.ubicacion = { lat, lng, actualizada: new Date() };
  await req.user.save();
  realtime.updatePos(req.user._id, { lat, lng });
  res.json({ ok: true });
}));

router.patch('/status', wrap(async (req, res) => {
  const estado = req.body.estado;
  if (!['a_salvo', 'evacuando', 'sin_confirmar'].includes(estado)) throw fail(400, 'Estado no válido.');
  req.user.estado = estado;
  await req.user.save();
  await notifyFamily(req.user, estado);
  res.json({ user: req.user });
}));

router.patch('/settings', wrap(async (req, res) => {
  if (typeof req.body.compartirUbicacion !== 'boolean') throw fail(400, 'Valor no válido.');
  req.user.compartirUbicacion = req.body.compartirUbicacion;
  await req.user.save();
  res.json({ user: req.user });
}));

const LABEL = { a_salvo: 'está a salvo', evacuando: 'está evacuando', sin_confirmar: 'volvió a "sin confirmar"' };
async function notifyFamily(user, estado) {
  const links = await Family.find({ estado: 'aceptado', $or: [{ solicitante: user._id }, { destinatario: user._id }] });
  const ids = links.map((l) => (String(l.solicitante) === String(user._id) ? l.destinatario : l.solicitante));
  realtime.toUsers(ids, 'family', { msg: `👨‍👩‍👧 ${user.nombre} ${user.apellido} ${LABEL[estado]}` });
}
module.exports = router;
module.exports.notifyFamily = notifyFamily;
