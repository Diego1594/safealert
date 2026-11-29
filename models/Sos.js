const { Schema, model } = require('mongoose');

const SosSchema = new Schema({
  usuario: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  mensaje: { type: String, trim: true, maxlength: 300, default: 'Solicito ayuda' },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  estado: { type: String, enum: ['pendiente', 'asignado', 'atendido', 'cancelado'], default: 'pendiente', index: true },
  atendidoPor: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

SosSchema.plugin(require('./plugin'));
module.exports = model('Sos', SosSchema);
