import jwt from 'jsonwebtoken';
import type { Rol } from '@prisma/client';
import { env } from '../config/env';

export interface TokenPayload {
  sub: number;
  email: string;
  nombre: string;
  rol: Rol;
}

export function firmarToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verificarToken(token: string): TokenPayload {
  return jwt.verify(token, env.jwtSecret) as unknown as TokenPayload;
}
