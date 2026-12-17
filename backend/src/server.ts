import { app } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';

async function main(): Promise<void> {
  await prisma.$connect();
  app.listen(env.port, () => {
    console.log(`API Sistema de Abonos escuchando en http://localhost:${env.port}`);
  });
}

main().catch((error) => {
  console.error('No se pudo iniciar la API:', error);
  process.exit(1);
});
