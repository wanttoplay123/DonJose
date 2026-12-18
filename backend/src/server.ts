import { app } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { asegurarDatosIniciales } from './services/datosIniciales';

async function main(): Promise<void> {
  await prisma.$connect();

  // Bootstrap idempotente: deja credenciales (y datos demo) en una BD recién migrada.
  // Si falla, la API igual arranca para no tumbar el servicio; el error queda en logs.
  try {
    await asegurarDatosIniciales();
  } catch (error) {
    console.error('[bootstrap] No se pudieron asegurar los datos iniciales:', error);
  }

  app.listen(env.port, () => {
    console.log(`API Sistema de Abonos escuchando en http://localhost:${env.port}`);
  });
}

main().catch((error) => {
  console.error('No se pudo iniciar la API:', error);
  process.exit(1);
});
