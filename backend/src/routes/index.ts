import { Router } from 'express';
import authRoutes from './auth.routes';
import clientesRoutes from './clientes.routes';
import creditosRoutes from './creditos.routes';
import reportesRoutes from './reportes.routes';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'sistema-abonos-api',
    version: '0.1.0',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/clientes', clientesRoutes);
router.use('/creditos', creditosRoutes);
router.use('/reportes', reportesRoutes);

export default router;
