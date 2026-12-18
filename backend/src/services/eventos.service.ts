import type { Response } from 'express';

/**
 * Conexiones SSE abiertas por los clientes del frontend.
 * Cada mutación exitosa de la API emite un evento `datos` para que
 * todas las pestañas/dispositivos invaliden sus consultas y se actualicen.
 */
const clientes = new Map<number, Response>();
let secuencia = 0;

export function agregarClienteEventos(res: Response): () => void {
  const id = ++secuencia;
  clientes.set(id, res);
  return () => {
    clientes.delete(id);
  };
}

function escribirSeguro(id: number, res: Response, contenido: string): void {
  try {
    res.write(contenido);
  } catch {
    clientes.delete(id);
  }
}

export function notificarCambio(motivo = 'datos'): void {
  if (clientes.size === 0) return;
  const payload = `event: datos\ndata: ${JSON.stringify({
    motivo,
    fecha: new Date().toISOString(),
  })}\n\n`;
  for (const [id, res] of clientes) {
    escribirSeguro(id, res, payload);
  }
}

export function cantidadClientesEventos(): number {
  return clientes.size;
}

// Latido periódico para evitar que proxies (Render) cierren conexiones SSE inactivas.
const latido = setInterval(() => {
  if (clientes.size === 0) return;
  for (const [id, res] of clientes) {
    escribirSeguro(id, res, ': latido\n\n');
  }
}, 15_000);
latido.unref();
