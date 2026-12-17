import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const [clientes, creditos, cuotas, abonos, usuarios] = await Promise.all([
    prisma.cliente.count(),
    prisma.credito.count(),
    prisma.cuota.count(),
    prisma.abono.count(),
    prisma.usuario.count(),
  ]);
  console.log(JSON.stringify({ usuarios, clientes, creditos, cuotas, abonos }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
