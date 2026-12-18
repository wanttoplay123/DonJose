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

  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`API Sistema de Abonos escuchando en el puerto ${env.port}`);
  });

  // Mantener vivas las conexiones del proxy de Render más tiempo que su idle timeout
  // evita 502 intermitentes por reutilización de sockets ya cerrados por Node.
  server.keepAliveTimeout = 120_000;
  server.headersTimeout = 125_000;
}

main().catch((error) => {
  console.error('No se pudo iniciar la API:', error);
  process.exit(1);
});
