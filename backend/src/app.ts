import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import routes from './routes';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';
import { notificarCambio } from './services/eventos.service';

export const app = express();

// La API se consume desde el sitio estático en otro origen (Render),
// así que se desactiva la restricción same-origin de helmet y se exponen
// las cabeceras de descarga para que el frontend lea el nombre de archivo.
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);
app.use(
  cors({
    origin: env.corsOrigins,
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
  }),
);
app.use(express.json({ limit: '1mb' }));
if (!env.isProduction) {
  app.use(morgan('dev'));
}

// Sincronización en tiempo real: avisa por SSE a todos los dispositivos conectados
// después de cualquier mutación exitosa (abonos, créditos, clientes, castigos, etc.).
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');

  const esMutacion = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (esMutacion) {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        notificarCambio(`${req.method} ${req.originalUrl.split('?')[0]}`);
      }
    });
  }
  next();
});

app.use('/api', routes);

app.use(notFoundHandler);
app.use(errorHandler);
