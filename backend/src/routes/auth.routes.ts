import { Router } from 'express';
import { autenticar } from '../middlewares/auth';
import * as authController from '../controllers/auth.controller';

const router = Router();

router.post('/login', authController.login);
router.get('/me', autenticar, authController.me);

export default router;
