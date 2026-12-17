import { prisma } from '../config/prisma';
import { AppError, NotFoundError } from '../utils/errors';

export interface ListarClientesInput {
  buscar?: string;
  page: number;
  pageSize: number;
}

export interface DatosCliente {
  nombre: string;
  documento: string;
  telefono?: string | null;
  direccion?: string | null;
  notas?: string | null;
}

export async function listar({ buscar, page, pageSize }: ListarClientesInput) {
  const filtro = buscar?.trim();
  const where = {
    activo: true,
    ...(filtro
      ? {
          OR: [
            { nombre: { contains: filtro } },
            { documento: { contains: filtro } },
            { telefono: { contains: filtro } },
          ],
        }
      : {}),
  };

  const [total, clientes] = await Promise.all([
    prisma.cliente.count({ where }),
    prisma.cliente.findMany({
      where,
      orderBy: { nombre: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        creditos: {
          select: { estado: true, montoTotal: true, abonos: { select: { monto: true } } },
        },
      },
    }),
  ]);

  const data = clientes.map((cliente) => {
    const { creditos, ...resto } = cliente;
    const saldoPendiente = creditos.reduce((acc, credito) => {
      const abonado = credito.abonos.reduce((suma, abono) => suma + abono.monto, 0);
      return acc + Math.max(0, credito.montoTotal - abonado);
    }, 0);
    const creditosActivos = creditos.filter(
      (credito) => credito.estado !== 'PAGADO' && credito.estado !== 'CASTIGADO',
    ).length;
    return {
      ...resto,
      creditosActivos,
      saldoPendiente,
    };
  });

  return { data, meta: { page, pageSize, total, totalPaginas: Math.ceil(total / pageSize) } };
}

export async function obtener(id: number) {
  const cliente = await prisma.cliente.findUnique({
    where: { id },
    include: {
      creditos: {
        orderBy: { creadoEn: 'desc' },
        select: {
          id: true,
          montoCapital: true,
          montoInteres: true,
          montoTotal: true,
          estado: true,
          fechaInicio: true,
          numeroCuotas: true,
          abonos: { select: { monto: true } },
        },
      },
    },
  });
  if (!cliente) throw new NotFoundError('Cliente no encontrado.');
  return cliente;
}

export async function crear(datos: DatosCliente) {
  const existente = await prisma.cliente.findUnique({ where: { documento: datos.documento } });
  if (existente) {
    throw new AppError(409, 'DOCUMENTO_DUPLICADO', 'Ya existe un cliente con ese documento.');
  }
  return prisma.cliente.create({ data: datos });
}

export async function actualizar(id: number, datos: Partial<DatosCliente>) {
  const cliente = await prisma.cliente.findUnique({ where: { id } });
  if (!cliente) throw new NotFoundError('Cliente no encontrado.');

  if (datos.documento && datos.documento !== cliente.documento) {
    const existente = await prisma.cliente.findUnique({ where: { documento: datos.documento } });
    if (existente) {
      throw new AppError(409, 'DOCUMENTO_DUPLICADO', 'Ya existe un cliente con ese documento.');
    }
  }

  return prisma.cliente.update({ where: { id }, data: datos });
}

export async function desactivar(id: number) {
  const cliente = await prisma.cliente.findUnique({ where: { id } });
  if (!cliente) throw new NotFoundError('Cliente no encontrado.');
  return prisma.cliente.update({ where: { id }, data: { activo: false } });
}
