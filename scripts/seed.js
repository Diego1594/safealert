// Carga refugios de EJEMPLO en Ate, Lima. Reemplázalos por tus datos reales (con coordenadas verificadas).
require('dotenv').config();
const mongoose = require('mongoose');
const Shelter = require('../models/Shelter');

const refugios = [
  { nombre: 'Colegio San Martín', direccion: 'Jr. San Martín 120, Ate', capacidad: 450, ocupacion: 0, lat: -12.0245, lng: -76.9040 },
  { nombre: 'Centro Municipal Ate', direccion: 'Av. Central 450, Ate', capacidad: 300, ocupacion: 0, lat: -12.0290, lng: -76.8980 },
  { nombre: 'Parroquia San Pedro', direccion: 'Jr. Cusco 310, Ate', capacidad: 200, ocupacion: 0, lat: -12.0215, lng: -76.9100 },
  { nombre: 'Coliseo Municipal', direccion: 'Av. Los Héroes 1020, Ate', capacidad: 800, ocupacion: 0, lat: -12.0180, lng: -76.8990 },
  { nombre: 'Losa Deportiva Santa Clara', direccion: 'Calle 5, Urb. Santa Clara, Ate', capacidad: 250, ocupacion: 0, lat: -12.0300, lng: -76.9070 },
];

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  if (await Shelter.countDocuments()) { console.log('Ya hay refugios; no se cargó nada.'); }
  else { await Shelter.insertMany(refugios); console.log(`Se cargaron ${refugios.length} refugios de ejemplo.`); }
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
