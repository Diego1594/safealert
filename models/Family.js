const { Schema, model } = require('mongoose');

// Vínculo familiar entre dos usuarios. "par" (ids ordenados) impide duplicados en ambos sentidos.
const FamilySchema = new Schema({
  solicitante: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  destinatario: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  par: { type: String, required: true, unique: true },
  relacion: { type: String, enum: ['padre', 'madre', 'hermano/a', 'hijo/a', 'pareja', 'otro'], default: 'otro' },
  estado: { type: String, enum: ['pendiente', 'aceptado'], default: 'pendiente' },
}, { timestamps: true });

FamilySchema.plugin(require('./plugin'));
module.exports = model('Family', FamilySchema);
