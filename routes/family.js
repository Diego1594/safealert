const router = require('express').Router();
const Family = require('../models/Family');
const User = require('../models/User');
const realtime = require('../services/realtime');
const { wrap, isId, str, escapeRegex, fail } = require('../utils/helpers');

const PUB = 'nombre apellido usuario estado compartirUbicacion ubicacion';
const RELACIONES = ['padre', 'madre', 'hermano/a', 'hijo/a', 'pareja', 'otro'];
const par = (a, b) => [String(a), String(b)].sort().join('_');
const brief = (u) => ({ id: String(u._id), nombre: u.nombre, apellido: u.apellido, usuario: u.usuario });

router.get('/', wrap(async (req, res) => {
  const me = String(req.user._id);
  const links = await Family.find({ $or: [{ solicitante: me }, { destinatario: me }] }).populate('solicitante destinatario', PUB);
  const out = { linked: [], incoming: [], outgoing: [] };
  for (const l of links) {
    const mine = String(l.solicitante._id) === me;
    const other = mine ? l.destinatario : l.solicitante;
    if (l.estado === 'aceptado') {
      const share = other.compartirUbicacion && other.ubicacion && other.ubicacion.lat != null;
      out.linked.push({ id: String(l._id), relacion: l.relacion, user: {
        ...brief(other), estado: other.estado,
        ubicacion: share ? { lat: other.ubicacion.lat, lng: other.ubicacion.lng, actualizada: other.ubicacion.actualizada } : null, // solo si la persona lo permite
      } });
    } else (mine ? out.outgoing : out.incoming).push({ id: String(l._id), relacion: l.relacion, user: brief(other) });
  }
  res.json(out);
}));

// Buscar por nombre, apellido o usuario. Solo datos públicos (nunca correo ni teléfono).
router.get('/search', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 3 || q.length > 40) throw fail(400, 'Escribe al menos 3 caracteres.');
  const rx = new RegExp(escapeRegex(q), 'i');
  const users = await User.find({ _id: { $ne: req.user._id }, $or: [{ usuario: rx }, { nombre: rx }, { apellido: rx }] }).select('nombre apellido usuario').limit(10);
  res.json({ users: users.map(brief) });
}));

router.post('/request', wrap(async (req, res) => {
  const { userId, relacion } = req.body || {};
  if (!isId(userId) || String(userId) === String(req.user._id)) throw fail(400, 'Persona no válida.');
  if (relacion && !RELACIONES.includes(relacion)) throw fail(400, 'Relación no válida.');
  const target = await User.findById(userId);
  if (!target) throw fail(404, 'No encontramos a esa persona.');
  try {
    await Family.create({ solicitante: req.user._id, destinatario: target._id, par: par(req.user._id, target._id), relacion: relacion || 'otro' });
  } catch (e) {
    if (e.code === 11000) throw fail(409, 'Ya existe una solicitud o vínculo con esta persona.');
    throw e;
  }
  realtime.toUsers([target._id], 'family', { msg: `👨‍👩‍👧 ${req.user.nombre} ${req.user.apellido} quiere conectarse contigo como familiar` });
  res.status(201).json({ ok: true });
}));

router.post('/:id/accept', wrap(async (req, res) => {
  if (!isId(req.params.id)) throw fail(400, 'Id no válido.');
  const l = await Family.findOneAndUpdate({ _id: req.params.id, destinatario: req.user._id, estado: 'pendiente' }, { estado: 'aceptado' });
  if (!l) throw fail(404, 'Solicitud no encontrada.');
  realtime.toUsers([l.solicitante], 'family', { msg: `✅ ${req.user.nombre} ${req.user.apellido} aceptó tu solicitud familiar` });
  res.json({ ok: true });
}));

// Rechazar, cancelar o desvincular: cualquiera de las dos partes.
router.delete('/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) throw fail(400, 'Id no válido.');
  const l = await Family.findOneAndDelete({ _id: req.params.id, $or: [{ solicitante: req.user._id }, { destinatario: req.user._id }] });
  if (!l) throw fail(404, 'Vínculo no encontrado.');
  res.json({ ok: true });
}));

module.exports = router;
