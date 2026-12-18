import type { MetodoPago, Prisma, Usuario } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma';
import { splitAmount } from '../utils/money';
import {
  calcularEstadosCuotas,
  calcularEstadoCredito,
  calcularMontoInteres,
  sumarMeses,
} from './calculos';

type Db = Prisma.TransactionClient;

interface AbonoDemo {
  monto: number;
  diasAtras: number;
  metodoPago: MetodoPago;
  referencia?: string;
  nota?: string;
  usuario: 'ADMIN' | 'COBRADOR';
}

interface EscenarioDemo {
  nombre: string;
  cliente: { nombre: string; documento: string; telefono: string; direccion: string; notas?: string };
  capital: number; // centavos
  porcentaje?: number;
  montoInteresManual?: number; // centavos (alternativa al porcentaje)
  inicioMesesAtras: number;
  cuotas: number;
  abonos: AbonoDemo[];
  castigar?: boolean;
}

export interface ResumenDemo {
  cliente: string;
  estado: string;
  saldo: string;
  detalle: string;
}

export interface UsuariosDemo {
  admin: Usuario;
  cobrador: Usuario;
}

export interface ResultadoBootstrap {
  usuariosCreados: boolean;
  clientesDemoCreados: boolean;
}

/**
 * Seis casos que cubren todos los estados y situaciones del sistema:
 * PARCIAL (con interés), EN_MORA > 90 días (pérdida potencial),
 * CASTIGADO (pérdida realizada), PENDIENTE sin abonos, PAGADO sin interés
 * e interés manual con cuota no exacta.
 */
const escenarios: EscenarioDemo[] = [
  {
    nombre: 'María Gómez — PARCIAL con interés del 20%',
    cliente: {
      nombre: 'María Gómez',
      documento: '10203040',
      telefono: '3001234567',
      direccion: 'Calle 10 # 5-20, Bogotá',
      notas: 'Clienta puntual',
    },
    capital: 100_000_000, // $1.000.000
    porcentaje: 20, // interés $200.000
    inicioMesesAtras: 2,
    cuotas: 4,
    abonos: [
      { monto: 30_000_000, diasAtras: 30, metodoPago: 'EFECTIVO', usuario: 'COBRADOR' },
      {
        monto: 30_000_000,
        diasAtras: 10,
        metodoPago: 'TRANSFERENCIA',
        referencia: 'TRX-00123',
        usuario: 'COBRADOR',
      },
    ],
  },
  {
    nombre: 'Carlos Pérez — EN_MORA con más de 90 días (pérdida potencial)',
    cliente: {
      nombre: 'Carlos Pérez',
      documento: '50607080',
      telefono: '3109876543',
      direccion: 'Carrera 7 # 45-10, Medellín',
    },
    capital: 50_000_000, // $500.000
    porcentaje: 15, // interés $75.000
    inicioMesesAtras: 5,
    cuotas: 3,
    abonos: [
      {
        monto: 10_000_000,
        diasAtras: 120,
        metodoPago: 'EFECTIVO',
        nota: 'Abono inicial',
        usuario: 'COBRADOR',
      },
    ],
  },
  {
    nombre: 'Ana Rodríguez — CASTIGADO (pérdida realizada)',
    cliente: {
      nombre: 'Ana Rodríguez',
      documento: '43876512',
      telefono: '3205551122',
      direccion: 'Calle 45 # 20-30, Cali',
      notas: 'Crédito castigado por incobrable',
    },
    capital: 80_000_000, // $800.000
    porcentaje: 25, // interés $200.000
    inicioMesesAtras: 4,
    cuotas: 2,
    abonos: [{ monto: 20_000_000, diasAtras: 90, metodoPago: 'EFECTIVO', usuario: 'COBRADOR' }],
    castigar: true,
  },
  {
    nombre: 'Luis Martínez — PENDIENTE sin abonos',
    cliente: {
      nombre: 'Luis Martínez',
      documento: '79845123',
      telefono: '3007778899',
      direccion: 'Av. 68 # 12-45, Bogotá',
    },
    capital: 60_000_000, // $600.000
    porcentaje: 10, // interés $60.000
    inicioMesesAtras: 0,
    cuotas: 6,
    abonos: [],
  },
  {
    nombre: 'Sofía Herrera — PAGADO sin interés (0%)',
    cliente: {
      nombre: 'Sofía Herrera',
      documento: '1122334455',
      telefono: '3182223344',
      direccion: 'Carrera 15 # 80-15, Bogotá',
    },
    capital: 30_000_000, // $300.000
    porcentaje: 0,
    inicioMesesAtras: 2,
    cuotas: 1,
    abonos: [
      {
        monto: 30_000_000,
        diasAtras: 15,
        metodoPago: 'TRANSFERENCIA',
        referencia: 'TRX-00456',
        usuario: 'ADMIN',
      },
    ],
  },
  {
    nombre: 'Jorge Ramírez — PARCIAL con interés manual ($50.000) y 3 cuotas',
    cliente: {
      nombre: 'Jorge Ramírez',
      documento: '71234567',
      telefono: '3019998877',
      direccion: 'Calle 30 # 10-05, Barranquilla',
    },
    capital: 45_000_000, // $450.000
    montoInteresManual: 5_000_000, // $50.000 (sin porcentaje)
    inicioMesesAtras: 1,
    cuotas: 3,
    abonos: [{ monto: 16_666_700, diasAtras: 5, metodoPago: 'EFECTIVO', usuario: 'COBRADOR' }],
  },
];

/** Crea las dos cuentas demo (ADMIN y COBRADOR). */
export async function crearUsuariosDemo(db: Db): Promise<UsuariosDemo> {
  const [passwordAdmin, passwordCobrador] = await Promise.all([
    bcrypt.hash('Admin123*', 10),
    bcrypt.hash('Cobrador123*', 10),
  ]);

  const admin = await db.usuario.create({
    data: {
      nombre: 'Administrador',
      email: 'admin@abonos.co',
      passwordHash: passwordAdmin,
      rol: 'ADMIN',
    },
  });

  const cobrador = await db.usuario.create({
    data: {
      nombre: 'Cobrador Demo',
      email: 'cobrador@abonos.co',
      passwordHash: passwordCobrador,
      rol: 'COBRADOR',
    },
  });

  return { admin, cobrador };
}

/** Crea los 6 clientes con sus créditos, cuotas y abonos de ejemplo. */
export async function sembrarEscenariosDemo(
  db: Db,
  params: { adminId: number; cobradorId: number; ahora?: Date },
): Promise<ResumenDemo[]> {
  const ahora = params.ahora ?? new Date();
  const resumen: ResumenDemo[] = [];

  for (const escenario of escenarios) {
    const cliente = await db.cliente.create({
      data: {
        nombre: escenario.cliente.nombre,
        documento: escenario.cliente.documento,
        telefono: escenario.cliente.telefono,
        direccion: escenario.cliente.direccion,
        notas: escenario.cliente.notas ?? null,
      },
    });

    const montoInteres = calcularMontoInteres(
      escenario.capital,
      escenario.porcentaje ?? null,
      escenario.montoInteresManual ?? null,
    );
    const montoTotal = escenario.capital + montoInteres;

    const inicio = sumarMeses(ahora, -escenario.inicioMesesAtras);
    inicio.setUTCHours(12, 0, 0, 0);

    const montos = splitAmount(montoTotal, escenario.cuotas);
    const cuotasBase = montos.map((monto, indice) => ({
      monto,
      fechaVencimiento: sumarMeses(inicio, indice + 1),
    }));

    const totalAbonado = escenario.abonos.reduce((suma, abono) => suma + abono.monto, 0);
    const estadosCuotas = calcularEstadosCuotas(cuotasBase, totalAbonado, ahora);
    const estado = escenario.castigar
      ? 'CASTIGADO'
      : calcularEstadoCredito({ montoTotal, totalAbonado, cuotas: cuotasBase, ahora });

    const credito = await db.credito.create({
      data: {
        clienteId: cliente.id,
        montoCapital: escenario.capital,
        interesPorcentaje: escenario.porcentaje ?? null,
        montoInteres,
        montoTotal,
        fechaInicio: inicio,
        numeroCuotas: escenario.cuotas,
        estado,
        fechaCastigo: escenario.castigar ? ahora : null,
        creadoPorId: params.adminId,
        cuotas: {
          create: cuotasBase.map((cuota, indice) => ({
            numero: indice + 1,
            monto: cuota.monto,
            fechaVencimiento: cuota.fechaVencimiento,
            estado: estadosCuotas[indice],
          })),
        },
      },
    });

    for (const abono of escenario.abonos) {
      const fecha = new Date(ahora.getTime() - abono.diasAtras * 86_400_000);
      await db.abono.create({
        data: {
          creditoId: credito.id,
          monto: abono.monto,
          fecha,
          metodoPago: abono.metodoPago,
          referencia: abono.referencia ?? null,
          nota: abono.nota ?? null,
          registradoPorId: abono.usuario === 'ADMIN' ? params.adminId : params.cobradorId,
        },
      });
    }

    const saldo = montoTotal - totalAbonado;
    resumen.push({
      cliente: `${cliente.nombre} (crédito #${credito.id})`,
      estado,
      saldo: `$${Math.round(saldo / 100).toLocaleString('es-CO')}`,
      detalle: `capital $${Math.round(escenario.capital / 100).toLocaleString('es-CO')} · interés $${Math.round(montoInteres / 100).toLocaleString('es-CO')} · abonado $${Math.round(totalAbonado / 100).toLocaleString('es-CO')}`,
    });
  }

  return resumen;
}

/**
 * Bootstrap idempotente para bases recién migradas:
 * - Si no hay usuarios, crea admin@abonos.co y cobrador@abonos.co.
 * - Si además no hay clientes, siembra los 6 casos demo.
 * - Si ya existen usuarios, no hace nada (nunca sobrescribe datos reales).
 * Usa un advisory lock para evitar duplicados si arrancan varias instancias.
 */
export async function asegurarDatosIniciales(): Promise<ResultadoBootstrap> {
  const usuariosExistentes = await prisma.usuario.count();
  if (usuariosExistentes > 0) {
    return { usuariosCreados: false, clientesDemoCreados: false };
  }

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(918273645)');

      const totalUsuarios = await tx.usuario.count();
      if (totalUsuarios > 0) {
        return { usuariosCreados: false, clientesDemoCreados: false };
      }

      const { admin, cobrador } = await crearUsuariosDemo(tx);
      console.log('[bootstrap] Usuarios demo creados: admin@abonos.co (ADMIN), cobrador@abonos.co (COBRADOR)');

      const totalClientes = await tx.cliente.count();
      if (totalClientes > 0) {
        return { usuariosCreados: true, clientesDemoCreados: false };
      }

      const resumen = await sembrarEscenariosDemo(tx, {
        adminId: admin.id,
        cobradorId: cobrador.id,
        ahora: new Date(),
      });
      console.log(`[bootstrap] Datos demo creados: ${resumen.length} clientes con créditos, cuotas y abonos`);

      return { usuariosCreados: true, clientesDemoCreados: true };
    },
    { maxWait: 15_000, timeout: 60_000 },
  );
}
