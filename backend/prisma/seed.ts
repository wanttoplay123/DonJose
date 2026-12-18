import { prisma } from '../src/config/prisma';
import { crearUsuariosDemo, sembrarEscenariosDemo } from '../src/services/datosIniciales';

async function main(): Promise<void> {
  console.log('Limpiando datos anteriores…');
  await prisma.auditoria.deleteMany();
  await prisma.abono.deleteMany();
  await prisma.cuota.deleteMany();
  await prisma.credito.deleteMany();
  await prisma.cliente.deleteMany();
  await prisma.usuario.deleteMany();

  const { admin, cobrador } = await crearUsuariosDemo(prisma);
  const resumen = await sembrarEscenariosDemo(prisma, {
    adminId: admin.id,
    cobradorId: cobrador.id,
  });

  console.table(resumen);
  console.log('\nUsuarios de prueba:');
  console.log('  admin@abonos.co     / Admin123*     (ADMIN)');
  console.log('  cobrador@abonos.co  / Cobrador123*  (COBRADOR)');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
