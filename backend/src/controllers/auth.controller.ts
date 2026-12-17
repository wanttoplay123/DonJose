import { asyncHandler } from '../utils/asyncHandler';
import { loginSchema } from '../schemas';
import * as authService from '../services/auth.service';

export const login = asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const resultado = await authService.login(email, password);
  res.json({ data: resultado });
});

export const me = asyncHandler(async (req, res) => {
  const usuario = await authService.perfil(req.usuario!.id);
  res.json({ data: usuario });
});
