import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiRequest, descargarArchivo } from '../api/client';
import type { ReporteAbonos } from '../api/types';
import { ETIQUETAS_METODO, formatCOP, formatFecha } from '../lib/format';
import { btnPequeno, btnSecundario, cardClass, inputClass, labelClass } from '../lib/ui';

export function AbonosPage() {
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [descargando, setDescargando] = useState('');
  const [error, setError] = useState('');

  const parametros = `${desde ? `desde=${desde}&` : ''}${hasta ? `hasta=${hasta}&` : ''}`;

  const consulta = useQuery({
    queryKey: ['abonos-reporte', desde, hasta],
    queryFn: async () => {
      const respuesta = await apiRequest<{ data: ReporteAbonos }>(
        `/reportes/abonos?formato=json&${parametros}`,
      );
      return respuesta.data;
    },
  });

  async function descargar(formato: 'csv' | 'pdf') {
    setDescargando(formato);
    setError('');
    try {
      await descargarArchivo(`/reportes/abonos?formato=${formato}&${parametros}`, `abonos.${formato}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo descargar el reporte.');
    } finally {
      setDescargando('');
    }
  }

  const data = consulta.data;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Abonos</h1>
          <p className="mt-1 text-sm text-slate-500">Historial de pagos recibidos por rango de fechas</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={btnPequeno} disabled={descargando !== ''} onClick={() => descargar('csv')}>
            {descargando === 'csv' ? 'Descargando…' : 'Descargar CSV'}
          </button>
          <button type="button" className={btnPequeno} disabled={descargando !== ''} onClick={() => descargar('pdf')}>
            {descargando === 'pdf' ? 'Descargando…' : 'Descargar PDF'}
          </button>
        </div>
      </header>

      <div className={`${cardClass} flex flex-wrap items-end gap-4`}>
        <div>
          <label className={labelClass} htmlFor="desde">
            Desde
          </label>
          <input id="desde" type="date" className={inputClass} value={desde} onChange={(e) => setDesde(e.target.value)} />
        </div>
        <div>
          <label className={labelClass} htmlFor="hasta">
            Hasta
          </label>
          <input id="hasta" type="date" className={inputClass} value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        {(desde || hasta) && (
          <button
            type="button"
            className={btnSecundario}
            onClick={() => {
              setDesde('');
              setHasta('');
            }}
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>
      )}

      <div className={`${cardClass} overflow-x-auto p-0`}>
        {consulta.isLoading ? (
          <p className="p-5 text-sm text-slate-500">Cargando abonos…</p>
        ) : consulta.isError ? (
          <p className="p-5 text-sm text-red-600">No se pudieron cargar los abonos.</p>
        ) : (
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Crédito</th>
                <th className="px-4 py-3 text-right">Monto</th>
                <th className="px-4 py-3">Método</th>
                <th className="px-4 py-3">Referencia</th>
                <th className="px-4 py-3">Nota</th>
                <th className="px-4 py-3">Registró</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.filas ?? []).map((fila) => (
                <tr key={fila.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">{formatFecha(fila.fecha)}</td>
                  <td className="px-4 py-3">
                    <p className="text-slate-800">{fila.cliente}</p>
                    <p className="text-xs text-slate-500">CC {fila.documento}</p>
                  </td>
                  <td className="px-4 py-3">
                    {fila.creditoId != null && (
                      <Link to={`/creditos/${fila.creditoId}`} className="font-medium text-slate-700 underline-offset-2 hover:underline">
                        #{fila.creditoId}
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">{formatCOP(fila.monto)}</td>
                  <td className="px-4 py-3">{ETIQUETAS_METODO[fila.metodoPago] ?? fila.metodoPago}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{fila.referencia || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{fila.nota || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{fila.registradoPor}</td>
                </tr>
              ))}
              {data && data.filas.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">
                    No hay abonos en ese rango de fechas.
                  </td>
                </tr>
              )}
            </tbody>
            {data && data.filas.length > 0 && (
              <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                <tr>
                  <td className="px-4 py-3" colSpan={3}>
                    TOTAL · {data.filas.length} abono(s)
                  </td>
                  <td className="px-4 py-3 text-right">{formatCOP(data.totales.monto)}</td>
                  <td className="px-4 py-3" colSpan={4} />
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </div>
    </div>
  );
}
