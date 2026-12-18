import type { Request, Response } from 'express';
import { agregarClienteEventos, cantidadClientesEventos } from '../services/eventos.service';

export function suscribir(req: Request, res: Response): void {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  res.write('retry: 3000\n\n');
  res.write(
    `event: conectado\ndata: ${JSON.stringify({
      fecha: new Date().toISOString(),
      clientes: cantidadClientesEventos() + 1,
    })}\n\n`,
  );

  const quitar = agregarClienteEventos(res);
  let cerrado = false;
  const cerrar = () => {
    if (cerrado) return;
    cerrado = true;
    quitar();
    try {
      res.end();
    } catch {
      // conexión ya cerrada por el cliente
    }
  };

  req.on('close', cerrar);
  req.on('aborted', cerrar);
}
