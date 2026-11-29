// Tiempo real con Server-Sent Events (sin dependencias extra).
// Nota: los clientes viven en memoria; con varias instancias haría falta Redis/pub-sub.
const { haversine, posOf } = require('../utils/helpers');

const clients = new Set();
let seq = 0;

function add(req, res, user) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive', 'X-Accel-Buffering': 'no',
  });
  res.write('retry: 5000\n\n');
  const c = { id: ++seq, res, userId: String(user._id), rol: user.rol, pos: posOf(user) };
  clients.add(c);
  const heartbeat = setInterval(() => res.write(': hb\n\n'), 25000);
  req.on('close', () => { clearInterval(heartbeat); clients.delete(c); });
}

const send = (c, event, data) => c.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

module.exports = {
  add,
  updatePos(userId, pos) { clients.forEach((c) => { if (c.userId === String(userId)) c.pos = pos; }); },
  toUsers(ids, event, data) { const s = new Set(ids.map(String)); clients.forEach((c) => s.has(c.userId) && send(c, event, data)); },
  toRoles(roles, event, data) { clients.forEach((c) => roles.includes(c.rol) && send(c, event, data)); },
  // Serenazgo recibe todo; residentes y visitantes solo si están dentro del radio.
  toZone(center, radioM, event, data) {
    clients.forEach((c) => { if (c.rol === 'serenazgo' || haversine(c.pos, center) <= radioM) send(c, event, data); });
  },
};
