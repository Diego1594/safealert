const router = require('express').Router();
const Sos = require('../models/Sos');
const { role } = require('../middleware/auth');
const realtime = require('../services/realtime');
const { wrap, posOf, isId, num, validLat, validLng, fail } = require('../utils/helpers');

const ACTIVOS = ['pendiente', 'asignado'];
const who = 'nombre apellido telefono';
const view = (s) => {
  const o = s.toJSON();
  if (o.usuario && o.usuario.nombre) { o.nombre = `${o.usuario.nombre} ${o.usuario.apellido}`; o.telefono = o.usuario.telefono; o.usuario = String(o.usuario._id); }
  return o;
};

router.get('/mine', role('residente', 'visitante'), wrap(async (req, res) => {
  res.json({ sos: await Sos.findOne({ usuario: req.user._id, estado: { $in: ACTIVOS } }) });
}));

router.post('/', role('residente', 'visitante'), wrap(async (req, res) => {
  if (await Sos.exists({ usuario: req.user._id, estado: { $in: ACTIVOS } })) throw fail(409, 'Ya tienes un SOS activo.');
  const pos = posOf(req.user);
  const lat = req.body.lat === undefined ? pos.lat : num(req.body.lat), lng = req.body.lng === undefined ? pos.lng : num(req.body.lng);
  if (!validLat(lat) || !validLng(lng)) throw fail(400, 'Ubicación no válida.');
  const mensaje = typeof req.body.mensaje === 'string' && req.body.mensaje.trim() ? req.body.mensaje.trim().slice(0, 300) : undefined;
  const sos = await Sos.create({ usuario: req.user._id, mensaje, lat, lng });
  realtime.toRoles(['serenazgo'], 'sos', { id: String(sos._id), nombre: `${req.user.nombre} ${req.user.apellido}` });
  res.status(201).json({ sos });
}));

router.patch('/mine/cancel', role('residente', 'visitante'), wrap(async (req, res) => {
  await Sos.updateMany({ usuario: req.user._id, estado: { $in: ACTIVOS } }, { estado: 'cancelado' });
  realtime.toRoles(['serenazgo'], 'refresh', { motivo: 'sos_cancelado' });
  res.json({ ok: true });
}));

router.get('/', role('serenazgo'), wrap(async (req, res) => {
  const list = await Sos.find({ estado: { $in: ACTIVOS } }).sort({ createdAt: 1 }).populate('usuario', who);
  res.json({ sos: list.map(view) });
}));

router.patch('/:id', role('serenazgo'), wrap(async (req, res) => {
  if (!isId(req.params.id)) throw fail(400, 'Id no válido.');
  if (!['asignado', 'atendido'].includes(req.body.estado)) throw fail(400, 'Estado no válido.');
  const sos = await Sos.findOneAndUpdate({ _id: req.params.id, estado: { $in: ACTIVOS } }, { estado: req.body.estado, atendidoPor: req.user._id }, { new: true });
  if (!sos) throw fail(404, 'SOS no encontrado o ya cerrado.');
  realtime.toUsers([sos.usuario], 'family', { msg: req.body.estado === 'asignado' ? '🚓 Serenazgo atiende tu SOS' : '✅ Tu SOS fue marcado como atendido' });
  res.json({ sos });
}));

module.exports = router;
