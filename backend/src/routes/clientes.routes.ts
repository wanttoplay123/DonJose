import { Router } from 'express';
import { autenticar, autorizar } from '../middlewares/auth';
import * as clientesController from '../controllers/clientes.controller';

const router = Router();

router.use(autenticar);
router.get('/', clientesController.listar);
router.post('/', clientesController.crear);
router.get('/:id', clientesController.obtener);
router.put('/:id', clientesController.actualizar);
router.delete('/:id', autorizar('ADMIN'), clientesController.eliminar);

export default router;
