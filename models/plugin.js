// Serializa _id como id y nunca expone el hash de la contraseña.
module.exports = function jsonPlugin(schema) {
  schema.set('toJSON', {
    versionKey: false,
    transform(doc, ret) {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.passwordHash;
      return ret;
    },
  });
};
