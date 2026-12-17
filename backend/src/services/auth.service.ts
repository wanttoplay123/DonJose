import bcrypt from 'bcryptjs';
import type { Rol } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/errors';
import { firmarToken } from '../utils/jwt';

export interface UsuarioPublico {
  id: number;
  nombre: string;
  email: string;
  rol: Rol;
}

function aPublico(usuario: { id: number; nombre: string; email: string; rol: Rol }): UsuarioPublico {
  return { id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol };
}

export async function login(
  email: string,
  password: string,
): Promise<{ token: string; usuario: UsuarioPublico }> {
  const usuario = await prisma.usuario.findUnique({ where: { email: email.toLowerCase() } });
  const credencialesInvalidas = new AppError(
    401,
    'CREDENCIALES_INVALIDAS',
    'Correo o contraseña incorrectos.',
  );

  if (!usuario || !usuario.activo) throw credencialesInvalidas;

  const coincide = await bcrypt.compare(password, usuario.passwordHash);
  if (!coincide) throw credencialesInvalidas;

  const token = firmarToken({
    sub: usuario.id,
    email: usuario.email,
    nombre: usuario.nombre,
    rol: usuario.rol,
  });

  return { token, usuario: aPublico(usuario) };
}

export async function perfil(id: number): Promise<UsuarioPublico> {
  const usuario = await prisma.usuario.findUnique({ where: { id } });
  if (!usuario || !usuario.activo) {
    throw new AppError(401, 'NO_AUTENTICADO', 'Usuario no válido.');
  }
  return aPublico(usuario);
}
