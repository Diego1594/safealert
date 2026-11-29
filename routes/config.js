const router = require("express").Router();
const { DEFAULT } = require("../utils/helpers");

// Configuración pública para el frontend.
router.get("/", (req, res) => {
  res.json({ defaultCenter: DEFAULT });
});
module.exports = router;
