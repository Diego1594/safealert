const { Schema, model } = require('mongoose');

const UserSchema = new Schema({
  nombre: { type: String, required: true, trim: true, maxlength: 40 },
  apellido: { type: String, required: true, trim: true, maxlength: 40 },
  // Identificador público para vincular familiares (único, en minúsculas)
  usuario: { type: String, required: true, unique: true, lowercase: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  telefono: { type: String, trim: true },
  rol: { type: String, enum: ['residente', 'visitante', 'serenazgo'], required: true },
  estado: { type: String, enum: ['a_salvo', 'evacuando', 'sin_confirmar'], default: 'sin_confirmar' },
  ubicacion: { type: new Schema({ lat: Number, lng: Number, actualizada: Date }, { _id: false }), default: undefined },
  // La ubicación solo se comparte con familiares vinculados si el usuario lo activa.
  compartirUbicacion: { type: Boolean, default: false },
}, { timestamps: true });

UserSchema.index({ nombre: 1, apellido: 1 });
UserSchema.plugin(require('./plugin'));
module.exports = model('User', UserSchema);
