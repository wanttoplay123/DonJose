import type { NextFunction, Request, Response } from 'express';
import type { Rol } from '@prisma/client';
import { verificarToken } from '../utils/jwt';

export function autenticar(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({
      error: { code: 'NO_AUTENTICADO', message: 'Debe iniciar sesión para continuar.' },
    });
    return;
  }

  try {
    const payload = verificarToken(header.slice(7));
    req.usuario = {
      id: payload.sub,
      email: payload.email,
      nombre: payload.nombre,
      rol: payload.rol,
    };
    next();
  } catch {
    res.status(401).json({
      error: { code: 'TOKEN_INVALIDO', message: 'Sesión inválida o expirada. Vuelva a iniciar sesión.' },
    });
  }
}

export function autorizar(...roles: Rol[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.usuario || !roles.includes(req.usuario.rol)) {
      res.status(403).json({
        error: { code: 'SIN_PERMISO', message: 'No tiene permiso para realizar esta acción.' },
      });
      return;
    }
    next();
  };
}
