const router = require('express').Router();
const Shelter = require('../models/Shelter');
const { role } = require('../middleware/auth');
const realtime = require('../services/realtime');
const { notifyFamily } = require('./me');
const { wrap, isId, fail } = require('../utils/helpers');

router.get('/', wrap(async (req, res) => res.json({ shelters: await Shelter.find().sort({ nombre: 1 }) })));

// Confirmar llegada: ocupa un cupo de forma atómica y marca al usuario "a salvo".
router.post('/:id/arrive', wrap(async (req, res) => {
  if (!isId(req.params.id)) throw fail(400, 'Id no válido.');
  const s = await Shelter.findOneAndUpdate(
    { _id: req.params.id, cerrado: false, $expr: { $lt: ['$ocupacion', '$capacidad'] } },
    { $inc: { ocupacion: 1 } }, { new: true });
  if (!s) throw fail(409, 'Este refugio está lleno o cerrado.');
  req.user.estado = 'a_salvo';
  await req.user.save();
  await notifyFamily(req.user, 'a_salvo');
  realtime.toRoles(['serenazgo'], 'refresh', { motivo: 'refugio' });
  res.json({ shelter: s, user: req.user });
}));

// Serenazgo: ajusta ocupación (delta) o abre/cierra.
router.patch('/:id', role('serenazgo'), wrap(async (req, res) => {
  if (!isId(req.params.id)) throw fail(400, 'Id no válido.');
  const s = await Shelter.findById(req.params.id);
  if (!s) throw fail(404, 'Refugio no encontrado.');
  if (req.body.delta !== undefined) {
    if (!Number.isInteger(req.body.delta) || Math.abs(req.body.delta) > 100) throw fail(400, 'Ajuste no válido.');
    s.ocupacion = Math.max(0, Math.min(s.capacidad, s.ocupacion + req.body.delta));
  }
  if (typeof req.body.cerrado === 'boolean') s.cerrado = req.body.cerrado;
  await s.save();
  res.json({ shelter: s });
}));

module.exports = router;
