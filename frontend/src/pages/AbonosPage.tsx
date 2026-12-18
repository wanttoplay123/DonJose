import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiRequest, descargarArchivo } from '../api/client';
import type { ReporteAbonos } from '../api/types';
import { IconBanknote, IconCheckCircle, IconDownload } from '../components/Icons';
import { KpiCard } from '../components/KpiCard';
import { ETIQUETAS_METODO, formatCOP, formatFecha } from '../lib/format';
import {
  btnPequeno,
  btnSecundario,
  cardClass,
  cardPaddedClass,
  inputClass,
  labelClass,
} from '../lib/ui';

const COLOR_METODO: Record<string, string> = {
  EFECTIVO: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  TRANSFERENCIA: 'bg-sky-50 text-sky-700 ring-sky-200',
  TARJETA: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  OTRO: 'bg-slate-100 text-slate-700 ring-slate-200',
};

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

  async function descargar(formato: 'xlsx' | 'pdf') {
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
  const filas = data?.filas ?? [];
  const totalMonto = data?.totales.monto ?? 0;
  const promedio = filas.length > 0 ? Math.round(totalMonto / filas.length) : 0;

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-end min-[420px]:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Abonos
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Historial de pagos recibidos con método, referencia y rango de fechas
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 min-[420px]:flex min-[420px]:w-auto">
          <button
            type="button"
            className={`${btnPequeno} w-full min-[420px]:w-auto`}
            disabled={descargando !== ''}
            onClick={() => descargar('xlsx')}
          >
            <IconDownload className="h-3.5 w-3.5" />
            {descargando === 'xlsx' ? 'Descargando…' : 'Excel'}
          </button>
          <button
            type="button"
            className={`${btnPequeno} w-full min-[420px]:w-auto`}
            disabled={descargando !== ''}
            onClick={() => descargar('pdf')}
          >
            <IconDownload className="h-3.5 w-3.5" />
            {descargando === 'pdf' ? 'Descargando…' : 'PDF'}
          </button>
        </div>
      </header>

      {data && (
        <section className="grid gap-3 sm:grid-cols-3">
          <KpiCard
            titulo="Total recaudado"
            valor={formatCOP(totalMonto)}
            tono="verde"
            icono={<IconCheckCircle className="h-4 w-4" />}
            detalle={desde || hasta ? 'Según rango filtrado' : 'Histórico completo'}
          />
          <KpiCard
            titulo="Pagos registrados"
            valor={String(filas.length)}
            tono="indigo"
            icono={<IconBanknote className="h-4 w-4" />}
            detalle="Abonos encontrados"
          />
          <KpiCard
            titulo="Ticket promedio"
            valor={formatCOP(promedio)}
            tono="azul"
            detalle="Promedio por cada abono"
          />
        </section>
      )}

      <div
        className={`${cardPaddedClass} grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-end sm:gap-4`}
      >
        <div className="w-full sm:w-auto">
          <label className={labelClass} htmlFor="desde">
            Desde
          </label>
          <input
            id="desde"
            type="date"
            className={inputClass}
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-auto">
          <label className={labelClass} htmlFor="hasta">
            Hasta
          </label>
          <input
            id="hasta"
            type="date"
            className={inputClass}
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </div>
        {(desde || hasta) && (
          <button
            type="button"
            className={`${btnSecundario} w-full min-[420px]:col-span-2 sm:w-auto`}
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
        <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">
          {error}
        </p>
      )}

      <div className={`${cardClass} overflow-hidden`}>
        {consulta.isLoading ? (
          <p className="p-4 text-sm text-slate-500 sm:p-5">Cargando abonos…</p>
        ) : consulta.isError ? (
          <p className="p-4 text-sm text-rose-600 sm:p-5">No se pudieron cargar los abonos.</p>
        ) : filas.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-5">
            No hay abonos en ese rango de fechas.
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {filas.map((fila, indice) => (
                <article
                  key={fila.id ?? `${fila.fecha}-${indice}`}
                  className="space-y-2.5 border-l-4 border-l-emerald-500 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">
                        {fila.fecha ? formatFecha(fila.fecha) : '—'}
                      </p>
                      <p className="mt-0.5 break-words text-sm font-bold text-slate-900">
                        {fila.cliente}
                      </p>
                      <p className="text-xs text-slate-500">CC {fila.documento}</p>
                    </div>
                    <p className="shrink-0 text-right text-base font-extrabold tabular-nums text-emerald-700">
                      {formatCOP(fila.monto)}
                    </p>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-slate-50/80 p-3 text-xs">
                    <div className="min-w-0">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Crédito
                      </dt>
                      <dd className="mt-0.5">
                        {fila.creditoId != null ? (
                          <Link
                            to={`/creditos/${fila.creditoId}`}
                            className="font-semibold text-indigo-600 underline-offset-2 hover:underline"
                          >
                            #{fila.creditoId}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Método
                      </dt>
                      <dd className="mt-0.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${
                            COLOR_METODO[fila.metodoPago] ?? COLOR_METODO.OTRO
                          }`}
                        >
                          {ETIQUETAS_METODO[fila.metodoPago] ?? fila.metodoPago}
                        </span>
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Referencia
                      </dt>
                      <dd className="mt-0.5 break-words text-slate-600">{fila.referencia || '—'}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Registró
                      </dt>
                      <dd className="mt-0.5 break-words text-slate-600">{fila.registradoPor}</dd>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Nota
                      </dt>
                      <dd className="mt-0.5 break-words text-slate-600">{fila.nota || '—'}</dd>
                    </div>
                  </dl>
                </article>
              ))}
              {data && (
                <div className="flex items-center justify-between gap-3 bg-slate-50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Total · {data.filas.length} abono(s)
                  </p>
                  <p className="text-base font-extrabold tabular-nums text-emerald-700">
                    {formatCOP(data.totales.monto)}
                  </p>
                </div>
              )}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="w-12 px-4 py-3.5 text-center">#</th>
                    <th className="px-4 py-3.5">Fecha</th>
                    <th className="px-4 py-3.5">Cliente</th>
                    <th className="px-4 py-3.5">Crédito</th>
                    <th className="px-4 py-3.5 text-right">Monto</th>
                    <th className="px-4 py-3.5">Método</th>
                    <th className="px-4 py-3.5">Referencia</th>
                    <th className="px-4 py-3.5">Nota</th>
                    <th className="px-4 py-3.5">Registró</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filas.map((fila, indice) => (
                    <tr
                      key={fila.id ?? `${fila.fecha}-${indice}`}
                      className="transition hover:bg-indigo-50/25"
                    >
                      <td className="px-4 py-3.5 text-center text-xs font-bold tabular-nums text-slate-400">
                        {indice + 1}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-700">
                        {formatFecha(fila.fecha)}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900">{fila.cliente}</p>
                        <p className="text-xs text-slate-500">CC {fila.documento}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        {fila.creditoId != null && (
                          <Link
                            to={`/creditos/${fila.creditoId}`}
                            className="font-semibold text-indigo-600 underline-offset-2 hover:underline"
                          >
                            #{fila.creditoId}
                          </Link>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold tabular-nums text-emerald-700">
                        {formatCOP(fila.monto)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                            COLOR_METODO[fila.metodoPago] ?? COLOR_METODO.OTRO
                          }`}
                        >
                          {ETIQUETAS_METODO[fila.metodoPago] ?? fila.metodoPago}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {fila.referencia || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">{fila.nota || '—'}</td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-600">
                        {fila.registradoPor}
                      </td>
                    </tr>
                  ))}
                </tbody>
                {data && data.filas.length > 0 && (
                  <tfoot className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900">
                    <tr>
                      <td className="px-4 py-3.5" colSpan={4}>
                        TOTAL · {data.filas.length} abono(s)
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-emerald-700">
                        {formatCOP(data.totales.monto)}
                      </td>
                      <td className="px-4 py-3.5" colSpan={4} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
