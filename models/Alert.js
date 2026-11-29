const { Schema, model } = require('mongoose');

const TIPOS = ['huaico', 'sismo', 'inundacion', 'lluvia', 'gas', 'incendio', 'otro'];
const NIVELES = ['critico', 'alto', 'medio', 'info'];

const AlertSchema = new Schema({
  tipo: { type: String, enum: TIPOS, required: true },
  nivel: { type: String, enum: NIVELES, required: true },
  titulo: { type: String, required: true, trim: true, maxlength: 140 },
  mensaje: { type: String, required: true, trim: true, maxlength: 500 },
  zona: { type: String, required: true, trim: true, maxlength: 80 },
  centro: { type: new Schema({ lat: { type: Number, required: true }, lng: { type: Number, required: true } }, { _id: false }), required: true },
  radioM: { type: Number, required: true, min: 100, max: 20000, default: 1500 },
  fuente: { type: String, default: 'Serenazgo' },
  estado: { type: String, enum: ['activa', 'resuelta'], default: 'activa', index: true },
  creadaPor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

AlertSchema.plugin(require('./plugin'));
const Alert = model('Alert', AlertSchema);
Alert.TIPOS = TIPOS; Alert.NIVELES = NIVELES;
module.exports = Alert;
