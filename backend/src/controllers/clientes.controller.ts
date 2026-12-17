import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler';
import {
  actualizarClienteSchema,
  crearClienteSchema,
  idSchema,
  paginacionSchema,
} from '../schemas';
import * as clientesService from '../services/clientes.service';

const busquedaSchema = z.string().trim().max(100).optional();

export const listar = asyncHandler(async (req, res) => {
  const { page, pageSize } = paginacionSchema.parse(req.query);
  const buscar = busquedaSchema.parse(req.query.buscar);
  const resultado = await clientesService.listar({ buscar, page, pageSize });
  res.json(resultado);
});

export const obtener = asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const cliente = await clientesService.obtener(id);
  res.json({ data: cliente });
});

export const crear = asyncHandler(async (req, res) => {
  const datos = crearClienteSchema.parse(req.body);
  const cliente = await clientesService.crear(datos);
  res.status(201).json({ data: cliente });
});

export const actualizar = asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const datos = actualizarClienteSchema.parse(req.body);
  const cliente = await clientesService.actualizar(id, datos);
  res.json({ data: cliente });
});

export const eliminar = asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const cliente = await clientesService.desactivar(id);
  res.json({ data: cliente });
});
