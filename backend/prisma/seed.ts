import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { splitAmount } from '../src/utils/money';

const prisma = new PrismaClient();

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}

async function main(): Promise<void> {
  const passwordAdmin = await bcrypt.hash('Admin123*', 10);
  const passwordCobrador = await bcrypt.hash('Cobrador123*', 10);

  const admin = await prisma.usuario.upsert({
    where: { email: 'admin@abonos.co' },
    update: {},
    create: {
      nombre: 'Administrador',
      email: 'admin@abonos.co',
      passwordHash: passwordAdmin,
      rol: 'ADMIN',
    },
  });

  const cobrador = await prisma.usuario.upsert({
    where: { email: 'cobrador@abonos.co' },
    update: {},
    create: {
      nombre: 'Cobrador Demo',
      email: 'cobrador@abonos.co',
      passwordHash: passwordCobrador,
      rol: 'COBRADOR',
    },
  });

  const maria = await prisma.cliente.upsert({
    where: { documento: '10203040' },
    update: {},
    create: {
      nombre: 'María Gómez',
      documento: '10203040',
      telefono: '3001234567',
      direccion: 'Calle 10 # 5-20, Bogotá',
    },
  });

  const carlos = await prisma.cliente.upsert({
    where: { documento: '50607080' },
    update: {},
    create: {
      nombre: 'Carlos Pérez',
      documento: '50607080',
      telefono: '3109876543',
      direccion: 'Carrera 7 # 45-10, Medellín',
    },
  });

  const yaHayCreditos = (await prisma.credito.count()) > 0;
  if (yaHayCreditos) {
    console.log('Ya existen créditos; se omite la creación de datos de ejemplo.');
  } else {
    const inicio = new Date('2026-10-17T12:00:00.000Z');

    const creditoMaria = await prisma.credito.create({
      data: {
        clienteId: maria.id,
        montoCapital: 100_000_000, // $1.000.000
        interesPorcentaje: 20,
        montoInteres: 20_000_000, // $200.000
        montoTotal: 120_000_000, // $1.200.000
        fechaInicio: inicio,
        numeroCuotas: 4,
        estado: 'PARCIAL',
        creadoPorId: admin.id,
        cuotas: {
          create: splitAmount(120_000_000, 4).map((monto, index) => ({
            numero: index + 1,
            monto,
            fechaVencimiento: addMonths(inicio, index + 1),
          })),
        },
      },
    });

    await prisma.abono.createMany({
      data: [
        {
          creditoId: creditoMaria.id,
          monto: 30_000_000,
          fecha: new Date('2026-11-17T15:00:00.000Z'),
          metodoPago: 'EFECTIVO',
          registradoPorId: cobrador.id,
        },
        {
          creditoId: creditoMaria.id,
          monto: 30_000_000,
          fecha: new Date('2026-12-10T10:30:00.000Z'),
          metodoPago: 'TRANSFERENCIA',
          referencia: 'TRX-00123',
          registradoPorId: cobrador.id,
        },
      ],
    });

    const creditoCarlos = await prisma.credito.create({
      data: {
        clienteId: carlos.id,
        montoCapital: 50_000_000, // $500.000
        interesPorcentaje: 15,
        montoInteres: 7_500_000, // $75.000
        montoTotal: 57_500_000, // $575.000
        fechaInicio: inicio,
        numeroCuotas: 3,
        estado: 'PARCIAL',
        creadoPorId: admin.id,
        cuotas: {
          create: splitAmount(57_500_000, 3).map((monto, index) => ({
            numero: index + 1,
            monto,
            fechaVencimiento: addMonths(inicio, index + 1),
          })),
        },
      },
    });

    await prisma.abono.create({
      data: {
        creditoId: creditoCarlos.id,
        monto: 20_000_000,
        fecha: new Date('2026-12-05T09:00:00.000Z'),
        metodoPago: 'EFECTIVO',
        registradoPorId: cobrador.id,
      },
    });

    console.log('Datos de ejemplo creados.');
  }

  console.log('Usuarios de prueba:');
  console.log('  admin@abonos.co     / Admin123*     (ADMIN)');
  console.log('  cobrador@abonos.co  / Cobrador123*  (COBRADOR)');
  console.log('Clientes: María Gómez (10203040), Carlos Pérez (50607080)');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
