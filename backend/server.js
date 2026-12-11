require('dotenv').config();
const express = require('express');
const cors = require('cors');
const apiRoutes = require('./routes');
const authRoutes = require('./routes/auth.routes');

const app = express();
const PORT = process.env.PORT || 3000;

// Orígenes permitidos: locales en desarrollo + frontend desplegado (CORS_ORIGIN)
const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173'
];

// Si existe la variable CORS_ORIGIN (frontend en la nube), la agregamos
if (process.env.CORS_ORIGIN) {
  allowedOrigins.push(process.env.CORS_ORIGIN);
}

const corsOptions = {
  origin: (origin, callback) => {
    // Sin origen (curl, Postman o llamadas del mismo servidor) se permite
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origen no permitido por la política de CORS'), false);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.json({
    mensaje: '¡Bienvenido a FluxPOS API!',
    version: '1.0.0',
    rutas_disponibles: ['/api/health', '/api/auth/login', '/api/auth/me', '/api/auth/change-password']
  });
});

app.use('/api', apiRoutes);
app.use('/api/auth', authRoutes);

app.use((req, res) => {
  res.status(404).json({
    error: 'Ruta no encontrada',
    mensaje: `La ruta ${req.originalUrl} no existe en esta API`,
    codigo_http: 404
  });
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en el puerto ${PORT}`);
  console.log(`API base: http://localhost:${PORT}/api`);
});

module.exports = app;
