const { Schema, model } = require('mongoose');

const TIPOS = ['bloqueo', 'derrumbe', 'inundacion', 'heridos', 'incendio', 'otro'];
const ESTADOS = ['pendiente', 'revision', 'verificado', 'rechazado'];

const ReportSchema = new Schema({
  tipo: { type: String, enum: TIPOS, required: true },
  descripcion: { type: String, required: true, trim: true, minlength: 10, maxlength: 500 },
  referencia: { type: String, required: true, trim: true, maxlength: 120 },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  estado: { type: String, enum: ESTADOS, default: 'pendiente', index: true },
  prioridad: { type: String, enum: ['alta', 'media', 'baja'], default: 'media' },
  creadoPor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  revisadoPor: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

ReportSchema.plugin(require('./plugin'));
// Si creadoPor viene poblado, se expone "autor" (nombre + inicial) y se deja solo el id.
ReportSchema.set('toJSON', {
  versionKey: false,
  transform(doc, ret) {
    ret.id = String(ret._id); delete ret._id;
    if (ret.creadoPor && ret.creadoPor.nombre) {
      ret.autor = `${ret.creadoPor.nombre} ${(ret.creadoPor.apellido || '').charAt(0)}.`.trim();
      ret.creadoPor = String(ret.creadoPor._id);
    }
    return ret;
  },
});
const Report = model('Report', ReportSchema);
Report.TIPOS = TIPOS; Report.ESTADOS = ESTADOS;
module.exports = Report;
