import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { obtenerToken, urlApi } from '../api/client';
import { useAuth } from '../hooks/useAuth';

const RECONEXION_MS = 3000;
const REFRESCO_MIN_MS = 150;

/**
 * Sincronización en tiempo real entre dispositivos/pestañas:
 * - Abre un stream SSE autenticado contra /api/eventos.
 * - Cuando cualquier dispositivo crea/edita un abono, crédito o cliente, la API emite
 *   `datos` y aquí se invalidan todas las consultas activas (React Query las recarga).
 * - Si el stream se cae o la API está dormida, reintenta cada 3 s; además el polling
 *   de React Query y el refresco al recuperar foco cubren cualquier caso.
 */
export function SincronizacionTiempoReal() {
  const queryClient = useQueryClient();
  const { usuario } = useAuth();
  const autenticado = Boolean(usuario);

  useEffect(() => {
    if (!autenticado) return;

    let cancelado = false;
    let controlador: AbortController | null = null;
    let temporizadorReconexion: number | undefined;
    let ultimoRefresco = 0;

    const refrescarTodo = (forzar = false) => {
      if (!forzar && document.visibilityState === 'hidden') return;
      const ahora = Date.now();
      if (ahora - ultimoRefresco < REFRESCO_MIN_MS) return;
      ultimoRefresco = ahora;
      void queryClient.invalidateQueries();
    };

    const conectar = async () => {
      if (cancelado) return;
      const token = obtenerToken();
      if (!token) {
        temporizadorReconexion = window.setTimeout(() => void conectar(), RECONEXION_MS);
        return;
      }

      controlador = new AbortController();
      try {
        const respuesta = await fetch(urlApi('/eventos'), {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          cache: 'no-store',
          signal: controlador.signal,
        });
        if (!respuesta.ok || !respuesta.body) {
          throw new Error(`Stream SSE no disponible (${respuesta.status})`);
        }

        const lector = respuesta.body.getReader();
        const decodificador = new TextDecoder();
        let buffer = '';

        while (!cancelado) {
          const { value, done } = await lector.read();
          if (done) break;
          buffer += decodificador.decode(value, { stream: true }).replace(/\r\n/g, '\n');

          let corte = buffer.indexOf('\n\n');
          while (corte >= 0) {
            const bloque = buffer.slice(0, corte);
            buffer = buffer.slice(corte + 2);
            const evento = bloque
              .split('\n')
              .find((linea) => linea.startsWith('event:'))
              ?.slice(6)
              .trim();
            if (evento === 'datos') refrescarTodo();
            corte = buffer.indexOf('\n\n');
          }
        }
      } catch {
        // Red caída, API fría o conexión abortada: se reintenta más abajo.
      } finally {
        if (!cancelado) {
          temporizadorReconexion = window.setTimeout(() => void conectar(), RECONEXION_MS);
        }
      }
    };

    const alCambiarVisibilidad = () => {
      if (document.visibilityState === 'visible') refrescarTodo(true);
    };
    const alEnfocar = () => refrescarTodo(true);

    void conectar();
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    window.addEventListener('focus', alEnfocar);

    return () => {
      cancelado = true;
      if (temporizadorReconexion !== undefined) window.clearTimeout(temporizadorReconexion);
      controlador?.abort();
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
      window.removeEventListener('focus', alEnfocar);
    };
  }, [autenticado, queryClient]);

  return null;
}
