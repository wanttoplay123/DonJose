import { Router } from 'express';
import { autenticar, autorizar } from '../middlewares/auth';
import * as creditosController from '../controllers/creditos.controller';

const router = Router();

router.use(autenticar);
router.get('/', creditosController.listar);
router.post('/', creditosController.crear);
router.get('/:id', creditosController.obtener);
router.post('/:id/abonos', creditosController.registrarAbono);
router.get('/:id/abonos', creditosController.listarAbonos);
router.post('/:id/castigar', autorizar('ADMIN'), creditosController.castigar);

export default router;
