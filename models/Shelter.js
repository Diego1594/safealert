const { Schema, model } = require('mongoose');

const ShelterSchema = new Schema({
  nombre: { type: String, required: true, trim: true },
  direccion: { type: String, required: true, trim: true },
  capacidad: { type: Number, required: true, min: 1 },
  ocupacion: { type: Number, default: 0, min: 0 },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  cerrado: { type: Boolean, default: false },
}, { timestamps: true });

ShelterSchema.plugin(require('./plugin'));
module.exports = model('Shelter', ShelterSchema);
