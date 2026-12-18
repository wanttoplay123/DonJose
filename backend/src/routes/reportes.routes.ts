import { Router } from 'express';
import { autenticar } from '../middlewares/auth';
import * as reportesController from '../controllers/reportes.controller';

const router = Router();

router.use(autenticar);
router.get('/resumen', reportesController.obtenerResumen);
router.get('/cartera', reportesController.obtenerCartera);
router.get('/abonos', reportesController.obtenerAbonos);
router.get('/ganancias-perdidas', reportesController.obtenerGananciasPerdidas);
router.get('/morosos', reportesController.obtenerMorosos);
router.get('/estado-cuenta/:clienteId', reportesController.obtenerEstadoCuenta);
router.get('/linea-tiempo', reportesController.obtenerLineaTiempo);

export default router;
