const router = require('express').Router();
const Contact = require('../models/Contact');
const { sendWelcome } = require('../services/whatsapp');
const { wrap, str, fail } = require('../utils/helpers');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/', wrap(async (req, res) => {
  const { nombre, email, telefono, mensaje, whatsappAutorizado } = req.body || {};
  const digits = String(telefono || '').replace(/\D/g, '');
  if (!str(nombre, 2, 80)) throw fail(400, 'Escribe tu nombre completo.');
  if (!str(email, 5, 120) || !EMAIL.test(email.trim())) throw fail(400, 'Escribe un correo válido.');
  if (!/^\+?[\d\s()-]+$/.test(String(telefono || '')) || digits.length < 9 || digits.length > 15) throw fail(400, 'Escribe un celular válido de entre 9 y 15 dígitos.');
  if (!str(mensaje, 10, 800)) throw fail(400, 'Cuéntanos un poco más (mínimo 10 caracteres).');

  const consent = whatsappAutorizado === true;
  const doc = await Contact.create({ nombre, email, telefono, mensaje, whatsappAutorizado: consent });

  let whatsapp = 'no_solicitado';
  if (consent) {
    whatsapp = await sendWelcome({ nombre: doc.nombre, telefono: doc.telefono }); // solo con autorización expresa
    doc.whatsappEstado = whatsapp;
    await doc.save();
  }
  res.status(201).json({ ok: true, whatsapp });
}));

module.exports = router;
