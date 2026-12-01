const express = require('express');
const cors = require('cors');  // ✅ Línea que faltaba
const app = express();

const PORT = process.env.PORT || 3000;

const corsOptions = { 
  origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
};
s
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const apiRoutes = require('./routes');
app.use('/api', apiRoutes);

app.get('/', (req, res) => {
  res.json({
    mensaje: '¡Bienvenido a FluxPOS API!',
    version: '1.0.0',
    rutas_disponibles: [
      '/api/health',
      '/api/usuarios',
      '/api/productos',
      '/api/ventas',
      '/api/inventario',
      '/api/reportes'
    ]
  });
});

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
