const { Schema, model } = require('mongoose');

const ContactSchema = new Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
  telefono: { type: String, required: true, trim: true, maxlength: 20 },
  mensaje: { type: String, required: true, trim: true, maxlength: 800 },
  whatsappAutorizado: { type: Boolean, default: false },
  whatsappEstado: { type: String, enum: ['no_solicitado', 'enviado', 'simulado', 'error'], default: 'no_solicitado' },
}, { timestamps: true });

ContactSchema.plugin(require('./plugin'));
module.exports = model('Contact', ContactSchema);
