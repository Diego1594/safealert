require("dotenv").config();
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const { auth, role } = require("./middleware/auth");

for (const k of ["MONGODB_URI", "JWT_SECRET"]) {
  if (!process.env[k]) {
    console.error(`Falta ${k} en el archivo .env (copia .env.example a .env).`);
    process.exit(1);
  }
}

const app = express();
app.set("trust proxy", 1);
// CSP desactivada porque Google Maps carga scripts, estilos e imágenes de varios dominios de Google.
app.use(
  helmet({
    contentSecurityPolicy: false,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }),
);
app.use(express.json({ limit: "50kb" }));
app.use(cookieParser());

const limiter = (windowMs, limit) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Demasiados intentos. Inténtalo más tarde." },
  });
app.use("/api/auth/login", limiter(15 * 60 * 1000, 20));
app.use("/api/auth/register", limiter(60 * 60 * 1000, 20));
app.use("/api/contact", limiter(60 * 60 * 1000, 10));

app.use("/api/config", require("./routes/config"));
app.use("/api/contact", require("./routes/contact"));
app.use("/api/auth", require("./routes/auth"));
app.use("/api/me", auth, require("./routes/me"));
app.use("/api/alerts", auth, require("./routes/alerts"));
app.use("/api/reports", auth, require("./routes/reports"));
app.use("/api/shelters", auth, require("./routes/shelters"));
app.use("/api/sos", auth, require("./routes/sos"));
app.use(
  "/api/family",
  auth,
  role("residente", "visitante"),
  require("./routes/family"),
);
app.use("/api/stats", auth, role("serenazgo"), require("./routes/stats"));
app.use("/api/stream", auth, require("./routes/stream"));
app.use("/api", (req, res) =>
  res.status(404).json({ error: "Ruta no encontrada" }),
);

app.use(express.static(path.join(__dirname, "public")));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.status) return res.status(err.status).json({ error: err.message });
  if (err.name === "ValidationError")
    return res.status(400).json({ error: "Datos no válidos." });
  console.error(err);
  res.status(500).json({ error: "Error interno del servidor" });
});

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    const port = process.env.PORT || 3000;
    app.listen(port, () =>
      console.log(`SafeAlert en http://localhost:${port}`),
    );
  })
  .catch((e) => {
    console.error("No se pudo conectar a MongoDB:", e.message);
    process.exit(1);
  });
