const crypto = require('crypto');
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { startSession, endSession, auth } = require('../middleware/auth');
const { wrap, str, fail } = require('../utils/helpers');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ['residente', 'visitante', 'serenazgo'];
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

router.post('/register', wrap(async (req, res) => {
  const b = req.body || {};
  if (!str(b.nombre, 2, 40)) throw fail(400, 'Escribe tu nombre (2 a 40 caracteres).');
  if (!str(b.apellido, 2, 40)) throw fail(400, 'Escribe tu apellido (2 a 40 caracteres).');
  const usuario = String(b.usuario || '').trim().toLowerCase();
  if (!/^[a-z0-9._]{3,24}$/.test(usuario)) throw fail(400, 'El usuario debe tener 3 a 24 caracteres: letras, números, punto o guion bajo.');
  if (!str(b.email, 5, 120) || !EMAIL.test(b.email.trim())) throw fail(400, 'Escribe un correo válido.');
  if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 72) throw fail(400, 'La contraseña debe tener entre 8 y 72 caracteres.');
  if (!ROLES.includes(b.rol)) throw fail(400, 'Elige tu segmento: Residente, Visitante o Serenazgo.');
  if (b.telefono && !/^\+?[\d\s()-]{9,20}$/.test(b.telefono)) throw fail(400, 'El celular no es válido.');

  // Evita que cualquiera se autoproclame Serenazgo y emita alertas a toda la ciudad.
  if (b.rol === 'serenazgo') {
    const code = process.env.SERENAZGO_INVITE_CODE;
    if (!code) throw fail(403, 'El registro de Serenazgo no está habilitado.');
    if (!safeEqual(b.codigoSerenazgo || '', code)) throw fail(403, 'Código de Serenazgo incorrecto.');
  }

  try {
    const user = await User.create({
      nombre: b.nombre, apellido: b.apellido, usuario, email: b.email, telefono: b.telefono || undefined,
      rol: b.rol, passwordHash: await bcrypt.hash(b.password, 12),
    });
    startSession(user, res);
    res.status(201).json({ user });
  } catch (e) {
    if (e.code === 11000) throw fail(409, e.keyPattern && e.keyPattern.usuario ? 'Ese usuario ya existe.' : 'Ya existe una cuenta con ese correo.');
    throw e;
  }
}));

router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body || {};
  const user = typeof email === 'string' && typeof password === 'string'
    ? await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash') : null;
  // Mismo mensaje para correo inexistente o contraseña errónea.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw fail(401, 'Correo o contraseña incorrectos.');
  startSession(user, res);
  res.json({ user }); // el frontend redirige según user.rol
}));

router.post('/logout', (req, res) => { endSession(res); res.json({ ok: true }); });
router.get('/me', auth, (req, res) => res.json({ user: req.user }));

module.exports = router;
