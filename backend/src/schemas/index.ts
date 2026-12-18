import { z } from 'zod';
import { esFechaCalendarioValida } from '../utils/periodos';

const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v));

const fechaISO = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Fecha inválida');
const fechaCalendario = z
  .string()
  .refine(esFechaCalendarioValida, 'Fecha inválida (usa el formato YYYY-MM-DD)');

export const loginSchema = z.object({
  email: z.string().trim().email('Correo electrónico inválido'),
  password: z.string().min(1, 'La contraseña es obligatoria'),
});

export const crearClienteSchema = z.object({
  nombre: z.string().trim().min(2, 'El nombre es obligatorio').max(120),
  documento: z.string().trim().min(3, 'El documento es obligatorio').max(30),
  telefono: textoOpcional(30),
  direccion: textoOpcional(200),
  notas: textoOpcional(500),
});

export const actualizarClienteSchema = z.object({
  nombre: z.string().trim().min(2).max(120).optional(),
  documento: z.string().trim().min(3).max(30).optional(),
  telefono: textoOpcional(30),
  direccion: textoOpcional(200),
  notas: textoOpcional(500),
});

export const crearCreditoSchema = z.object({
  clienteId: z.number().int().positive('Cliente inválido'),
  montoCapital: z.number().int().positive('El capital debe ser mayor que cero'),
  interesPorcentaje: z.number().min(0).max(1000).optional().nullable(),
  montoInteres: z.number().int().min(0).optional().nullable(),
  fechaInicio: fechaISO.optional(),
  numeroCuotas: z.number().int().min(1).max(120).default(1),
});

export const crearAbonoSchema = z.object({
  monto: z.number().int().positive('El monto del abono debe ser mayor que cero'),
  fecha: fechaISO.optional(),
  metodoPago: z.enum(['EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'OTRO']).optional(),
  referencia: textoOpcional(100),
  nota: textoOpcional(300),
});

export const idSchema = z.coerce.number().int().positive('ID inválido');

export const paginacionSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const listaCreditosQuerySchema = paginacionSchema.extend({
  clienteId: z.coerce.number().int().positive().optional(),
  estado: z.enum(['PENDIENTE', 'PARCIAL', 'PAGADO', 'EN_MORA', 'CASTIGADO']).optional(),
  buscar: z.string().trim().max(120).optional(),
});

export const reporteRangoQuerySchema = z.object({
  desde: fechaISO.optional(),
  hasta: fechaISO.optional(),
  clienteId: z.coerce.number().int().positive().optional(),
  diasMinimos: z.coerce.number().int().min(0).default(30),
  formato: z.enum(['json', 'csv', 'xlsx', 'pdf']).default('json'),
});

export const estadoCuentaQuerySchema = z.object({
  formato: z.enum(['json', 'csv', 'xlsx', 'pdf']).default('json'),
});

export const reporteGananciasQuerySchema = z
  .object({
    periodo: z
      .enum(['todo', 'dia', 'semana', 'mes', 'trimestre', 'semestre', 'anio', 'personalizado'])
      .optional(),
    fecha: fechaCalendario.optional(),
    desde: fechaCalendario.optional(),
    hasta: fechaCalendario.optional(),
    formato: z.enum(['json', 'csv', 'xlsx', 'pdf']).default('json'),
  })
  .superRefine((valor, ctx) => {
    const periodo = valor.periodo ?? (valor.desde || valor.hasta ? 'personalizado' : 'todo');
    if (periodo !== 'personalizado') return;

    if (!valor.desde) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['desde'],
        message: 'Indica la fecha desde del rango personalizado.',
      });
    }
    if (!valor.hasta) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['hasta'],
        message: 'Indica la fecha hasta del rango personalizado.',
      });
    }
    if (valor.desde && valor.hasta && valor.desde > valor.hasta) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['hasta'],
        message: 'La fecha hasta no puede ser anterior a la fecha desde.',
      });
    }
  })
  .transform((valor) => ({
    ...valor,
    periodo:
      valor.periodo ??
      (valor.desde || valor.hasta ? ('personalizado' as const) : ('todo' as const)),
  }));
