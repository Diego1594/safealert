const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { wrap } = require('../utils/helpers');

const COOKIE = 'sa_token';

function startSession(user, res) {
  const token = jwt.sign({ id: String(user._id) }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.cookie(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 24 * 3600 * 1000,
  });
}
const endSession = (res) => res.clearCookie(COOKIE);

const auth = wrap(async (req, res, next) => {
  const token = req.cookies && req.cookies[COOKIE];
  if (!token) return res.status(401).json({ error: 'Inicia sesión para continuar' });
  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); } catch { return res.status(401).json({ error: 'Sesión expirada' }); }
  const user = await User.findById(payload.id);
  if (!user) return res.status(401).json({ error: 'Sesión no válida' });
  req.user = user;
  next();
});

const role = (...roles) => (req, res, next) =>
  roles.includes(req.user.rol) ? next() : res.status(403).json({ error: 'No tienes permiso para esta acción' });

module.exports = { startSession, endSession, auth, role };
