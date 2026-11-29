const router = require('express').Router();
const Alert = require('../models/Alert');
const Report = require('../models/Report');
const Shelter = require('../models/Shelter');
const Sos = require('../models/Sos');
const User = require('../models/User');
const { wrap } = require('../utils/helpers');

router.get('/', wrap(async (req, res) => {
  const [alertasActivas, porEstado, porTipo, sosActivos, shelters, porRol] = await Promise.all([
    Alert.countDocuments({ estado: 'activa' }),
    Report.aggregate([{ $group: { _id: '$estado', n: { $sum: 1 } } }]),
    Report.aggregate([{ $group: { _id: '$tipo', n: { $sum: 1 } } }]),
    Sos.countDocuments({ estado: { $in: ['pendiente', 'asignado'] } }),
    Shelter.find(),
    User.aggregate([{ $group: { _id: '$rol', n: { $sum: 1 } } }]),
  ]);
  const map = (a) => Object.fromEntries(a.map((x) => [x._id, x.n]));
  const estados = map(porEstado);
  res.json({
    alertasActivas, sosActivos,
    reportes: { total: Object.values(estados).reduce((a, b) => a + b, 0), porEstado: estados, porTipo: map(porTipo) },
    refugios: { total: shelters.length, disponibles: shelters.filter((s) => !s.cerrado && s.ocupacion < s.capacidad).length,
      evacuados: shelters.reduce((a, s) => a + s.ocupacion, 0) },
    usuarios: map(porRol),
  });
}));

module.exports = router;
