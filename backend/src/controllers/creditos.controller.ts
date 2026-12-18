import { asyncHandler } from '../utils/asyncHandler';
import {
  crearAbonoSchema,
  crearCreditoSchema,
  idSchema,
  listaCreditosQuerySchema,
} from '../schemas';
import * as creditosService from '../services/creditos.service';

export const listar = asyncHandler(async (req, res) => {
  const { page, pageSize, clienteId, estado, buscar } = listaCreditosQuerySchema.parse(req.query);
  const resultado = await creditosService.listar({ page, pageSize, clienteId, estado, buscar });
  res.json(resultado);
});

export const crear = asyncHandler(async (req, res) => {
  const datos = crearCreditoSchema.parse(req.body);
  const credito = await creditosService.crear(datos, req.usuario!.id);
  res.status(201).json({ data: credito });
});

export const obtener = asyncHandler(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const credito = await creditosService.obtener(id);
  res.json({ data: credito });
});

export const registrarAbono = asyncHandler(async (req, res) => {
  const creditoId = idSchema.parse(req.params.id);
  const datos = crearAbonoSchema.parse(req.body);
  const resultado = await creditosService.registrarAbono(creditoId, datos, req.usuario!.id);
  res.status(201).json({ data: resultado });
});

export const listarAbonos = asyncHandler(async (req, res) => {
  const creditoId = idSchema.parse(req.params.id);
  const abonos = await creditosService.listarAbonosCredito(creditoId);
  res.json({ data: abonos });
});

export const castigar = asyncHandler(async (req, res) => {
  const creditoId = idSchema.parse(req.params.id);
  const credito = await creditosService.castigar(creditoId);
  res.json({ data: credito });
});
