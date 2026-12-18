import type { EstadoCredito, MetodoPago, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError, NotFoundError } from '../utils/errors';
import { formatCOP, splitAmount } from '../utils/money';
import {
  calcularEstadosCuotas,
  calcularEstadoCredito,
  calcularMontoInteres,
  calcularResumenCredito,
  sumarMeses,
} from './calculos';

export interface CrearCreditoInput {
  clienteId: number;
  montoCapital: number;
  interesPorcentaje?: number | null;
  montoInteres?: number | null;
  fechaInicio?: string;
  numeroCuotas: number;
}

export interface CrearAbonoInput {
  monto: number;
  fecha?: string;
  metodoPago?: MetodoPago;
  referencia?: string | null;
  nota?: string | null;
}

export interface ListarCreditosInput {
  clienteId?: number;
  estado?: EstadoCredito;
  buscar?: string;
  page: number;
  pageSize: number;
}

const incluirDetalle = {
  cliente: true,
  cuotas: { orderBy: { numero: 'asc' } },
  abonos: {
    orderBy: { fecha: 'desc' },
    include: { registradoPor: { select: { id: true, nombre: true } } },
  },
  creadoPor: { select: { id: true, nombre: true } },
} satisfies Prisma.CreditoInclude;

export async function listar({ clienteId, estado, buscar, page, pageSize }: ListarCreditosInput) {
  const termino = buscar?.trim().toLowerCase();
  const creditos = await prisma.credito.findMany({
    where: clienteId ? { clienteId } : undefined,
    orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
    include: {
      cliente: { select: { id: true, nombre: true, documento: true } },
      cuotas: { orderBy: { numero: 'asc' } },
      abonos: { select: { monto: true } },
    },
  });

  const ahora = new Date();
  const filas = creditos
    .map((credito) => {
      const abonado = credito.abonos.reduce((suma, abono) => suma + abono.monto, 0);
      const cuotas = credito.cuotas.map((cuota) => ({
        monto: cuota.monto,
        fechaVencimiento: cuota.fechaVencimiento,
      }));
      const resumen = calcularResumenCredito(credito, abonado, cuotas, ahora);
      return {
        id: credito.id,
        cliente: credito.cliente,
        montoCapital: credito.montoCapital,
        interesPorcentaje: credito.interesPorcentaje,
        montoInteres: credito.montoInteres,
        montoTotal: credito.montoTotal,
        fechaInicio: credito.fechaInicio,
        numeroCuotas: credito.numeroCuotas,
        estado: resumen.estadoEfectivo,
        abonado: resumen.abonado,
        saldo: resumen.saldo,
        gananciaRealizada: resumen.gananciaRealizada,
        gananciaPendiente: resumen.gananciaPendiente,
        diasAtraso: resumen.diasAtraso,
        creadoEn: credito.creadoEn,
      };
    })
    .filter((fila) => {
      if (estado && fila.estado !== estado) return false;
      if (!termino) return true;
      return (
        fila.cliente.nombre.toLowerCase().includes(termino) ||
        fila.cliente.documento.toLowerCase().includes(termino) ||
        String(fila.id).includes(termino)
      );
    });

  const total = filas.length;
  const data = filas.slice((page - 1) * pageSize, page * pageSize);

  return { data, meta: { page, pageSize, total, totalPaginas: Math.ceil(total / pageSize) } };
}

export async function obtener(id: number) {
  const credito = await prisma.credito.findUnique({ where: { id }, include: incluirDetalle });
  if (!credito) throw new NotFoundError('Crédito no encontrado.');

  const ahora = new Date();
  const abonado = credito.abonos.reduce((suma, abono) => suma + abono.monto, 0);
  const cuotasBase = credito.cuotas.map((cuota) => ({
    monto: cuota.monto,
    fechaVencimiento: cuota.fechaVencimiento,
  }));
  const resumen = calcularResumenCredito(credito, abonado, cuotasBase, ahora);
  const estadosCuotas = calcularEstadosCuotas(cuotasBase, abonado, ahora);

  return {
    ...credito,
    estado: resumen.estadoEfectivo,
    cuotas: credito.cuotas.map((cuota, indice) => ({
      ...cuota,
      estado: estadosCuotas[indice],
    })),
    resumen,
  };
}

export async function crear(input: CrearCreditoInput, usuarioId: number) {
  const cliente = await prisma.cliente.findUnique({ where: { id: input.clienteId } });
  if (!cliente || !cliente.activo) {
    throw new AppError(400, 'CLIENTE_INVALIDO', 'El cliente no existe o está inactivo.');
  }

  const montoInteres = calcularMontoInteres(
    input.montoCapital,
    input.interesPorcentaje,
    input.montoInteres,
  );
  const montoTotal = input.montoCapital + montoInteres;
  const fechaInicio = input.fechaInicio ? new Date(input.fechaInicio) : new Date();
  const ahora = new Date();

  const montos = splitAmount(montoTotal, input.numeroCuotas);
  const cuotasBase = montos.map((monto, indice) => ({
    monto,
    fechaVencimiento: sumarMeses(fechaInicio, indice + 1),
  }));
  const estados = calcularEstadosCuotas(cuotasBase, 0, ahora);
  const estado = calcularEstadoCredito({ montoTotal, totalAbonado: 0, cuotas: cuotasBase, ahora });

  const credito = await prisma.credito.create({
    data: {
      clienteId: cliente.id,
      montoCapital: input.montoCapital,
      interesPorcentaje: input.interesPorcentaje ?? null,
      montoInteres,
      montoTotal,
      fechaInicio,
      numeroCuotas: input.numeroCuotas,
      estado,
      creadoPorId: usuarioId,
      cuotas: {
        create: cuotasBase.map((cuota, indice) => ({
          numero: indice + 1,
          monto: cuota.monto,
          fechaVencimiento: cuota.fechaVencimiento,
          estado: estados[indice],
        })),
      },
    },
    select: { id: true },
  });

  return obtener(credito.id);
}

export async function registrarAbono(creditoId: number, input: CrearAbonoInput, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    const credito = await tx.credito.findUnique({
      where: { id: creditoId },
      include: { cuotas: { orderBy: { numero: 'asc' } } },
    });
    if (!credito) throw new NotFoundError('Crédito no encontrado.');

    if (credito.estado === 'CASTIGADO') {
      throw new AppError(409, 'CREDITO_CASTIGADO', 'No se pueden registrar abonos en un crédito castigado.');
    }

    const agregado = await tx.abono.aggregate({
      where: { creditoId },
      _sum: { monto: true },
    });
    const abonado = agregado._sum.monto ?? 0;
    const saldo = credito.montoTotal - abonado;

    if (saldo <= 0) {
      throw new AppError(409, 'CREDITO_PAGADO', 'El crédito ya está pagado en su totalidad.');
    }
    if (input.monto > saldo) {
      throw new AppError(
        400,
        'MONTO_EXCEDE_SALDO',
        `El abono (${formatCOP(input.monto)}) supera el saldo pendiente (${formatCOP(saldo)}).`,
      );
    }

    const fecha = input.fecha ? new Date(input.fecha) : new Date();
    const abono = await tx.abono.create({
      data: {
        creditoId,
        monto: input.monto,
        fecha,
        metodoPago: input.metodoPago ?? 'EFECTIVO',
        referencia: input.referencia ?? null,
        nota: input.nota ?? null,
        registradoPorId: usuarioId,
      },
      include: { registradoPor: { select: { id: true, nombre: true } } },
    });

    const nuevoAbonado = abonado + input.monto;
    const ahora = new Date();
    const cuotasBase = credito.cuotas.map((cuota) => ({
      monto: cuota.monto,
      fechaVencimiento: cuota.fechaVencimiento,
    }));
    const estados = calcularEstadosCuotas(cuotasBase, nuevoAbonado, ahora);

    for (let i = 0; i < credito.cuotas.length; i += 1) {
      const cuota = credito.cuotas[i];
      if (cuota.estado !== estados[i]) {
        await tx.cuota.update({ where: { id: cuota.id }, data: { estado: estados[i] } });
      }
    }

    const nuevoEstado: EstadoCredito =
      nuevoAbonado >= credito.montoTotal
        ? 'PAGADO'
        : calcularEstadoCredito({
            montoTotal: credito.montoTotal,
            totalAbonado: nuevoAbonado,
            cuotas: cuotasBase,
            ahora,
          });

    await tx.credito.update({ where: { id: creditoId }, data: { estado: nuevoEstado } });

    return {
      abono,
      credito: {
        id: creditoId,
        montoTotal: credito.montoTotal,
        abonado: nuevoAbonado,
        saldo: credito.montoTotal - nuevoAbonado,
        estado: nuevoEstado,
      },
    };
  });
}

export async function listarAbonosCredito(creditoId: number) {
  const existe = await prisma.credito.findUnique({ where: { id: creditoId }, select: { id: true } });
  if (!existe) throw new NotFoundError('Crédito no encontrado.');
  return prisma.abono.findMany({
    where: { creditoId },
    orderBy: { fecha: 'desc' },
    include: { registradoPor: { select: { id: true, nombre: true } } },
  });
}

export async function castigar(creditoId: number) {
  const credito = await prisma.credito.findUnique({
    where: { id: creditoId },
    include: { abonos: { select: { monto: true } } },
  });
  if (!credito) throw new NotFoundError('Crédito no encontrado.');
  if (credito.estado === 'PAGADO') {
    throw new AppError(409, 'CREDITO_PAGADO', 'No se puede castigar un crédito pagado.');
  }
  if (credito.estado === 'CASTIGADO') {
    throw new AppError(409, 'CREDITO_CASTIGADO', 'El crédito ya está castigado.');
  }

  const abonado = credito.abonos.reduce((suma, abono) => suma + abono.monto, 0);
  if (abonado >= credito.montoTotal) {
    throw new AppError(409, 'CREDITO_PAGADO', 'El crédito no tiene saldo pendiente.');
  }

  await prisma.credito.update({
    where: { id: creditoId },
    data: { estado: 'CASTIGADO', fechaCastigo: new Date() },
  });

  return obtener(creditoId);
}
