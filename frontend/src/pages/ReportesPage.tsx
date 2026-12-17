import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest, descargarArchivo } from '../api/client';
import type { ReporteGanancias } from '../api/types';
import { EstadoBadge } from '../components/EstadoBadge';
import { formatCOP } from '../lib/format';
import { btnPequeno, inputClass, labelClass } from '../lib/ui';

function TarjetaReporte({
  titulo,
  descripcion,
  children,
  descargando,
  onDescargar,
}: {
  titulo: string;
  descripcion: string;
  children?: ReactNode;
  descargando: string;
  onDescargar: (formato: 'csv' | 'pdf') => void;
}) {
  return (
    <article className="flex flex-col rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <h2 className="text-sm font-semibold text-slate-900">{titulo}</h2>
      <p className="mt-1 text-xs text-slate-500">{descripcion}</p>
      {children && <div className="mt-3 flex flex-wrap items-end gap-3">{children}</div>}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          className={btnPequeno}
          disabled={descargando !== ''}
          onClick={() => onDescargar('csv')}
        >
          {descargando === 'csv' ? 'Descargando…' : 'CSV'}
        </button>
        <button
          type="button"
          className={btnPequeno}
          disabled={descargando !== ''}
          onClick={() => onDescargar('pdf')}
        >
          {descargando === 'pdf' ? 'Descargando…' : 'PDF'}
        </button>
      </div>
    </article>
  );
}

export function ReportesPage() {
  const [descargando, setDescargando] = useState('');
  const [error, setError] = useState('');
  const [abonosDesde, setAbonosDesde] = useState('');
  const [abonosHasta, setAbonosHasta] = useState('');
  const [diasMorosos, setDiasMorosos] = useState('30');

  const consulta = useQuery({
    queryKey: ['ganancias-perdidas'],
    queryFn: async () => {
      const respuesta = await apiRequest<{ data: ReporteGanancias }>(
        '/reportes/ganancias-perdidas?formato=json',
      );
      return respuesta.data;
    },
  });

  async function descargar(clave: string, ruta: string, nombre: string) {
    setDescargando(clave);
    setError('');
    try {
      await descargarArchivo(ruta, nombre);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo descargar el reporte.');
    } finally {
      setDescargando('');
    }
  }

  const parametrosAbonos = `${abonosDesde ? `desde=${abonosDesde}&` : ''}${abonosHasta ? `hasta=${abonosHasta}&` : ''}`;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reportes</h1>
        <p className="mt-1 text-sm text-slate-500">
          Descargas en CSV y PDF con los mismos totales que se ven en pantalla
        </p>
      </header>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>
      )}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <TarjetaReporte
          titulo="Cartera"
          descripcion="Todos los créditos con capital, interés, abonado, saldo y estado."
          descargando={descargando === 'cartera' ? 'csv' : descargando === 'cartera-pdf' ? 'pdf' : ''}
          onDescargar={(formato) =>
            descargar(
              formato === 'csv' ? 'cartera' : 'cartera-pdf',
              `/reportes/cartera?formato=${formato}`,
              `cartera.${formato}`,
            )
          }
        />
        <TarjetaReporte
          titulo="Ganancias y pérdidas"
          descripcion="Resumen financiero y detalle por crédito: ganancias y pérdidas."
          descargando={descargando === 'gyp' ? 'csv' : descargando === 'gyp-pdf' ? 'pdf' : ''}
          onDescargar={(formato) =>
            descargar(
              formato === 'csv' ? 'gyp' : 'gyp-pdf',
              `/reportes/ganancias-perdidas?formato=${formato}`,
              `ganancias_perdidas.${formato}`,
            )
          }
        />
        <TarjetaReporte
          titulo="Abonos por rango"
          descripcion="Pagos recibidos entre dos fechas."
          descargando={descargando === 'abonos' ? 'csv' : descargando === 'abonos-pdf' ? 'pdf' : ''}
          onDescargar={(formato) =>
            descargar(
              formato === 'csv' ? 'abonos' : 'abonos-pdf',
              `/reportes/abonos?formato=${formato}&${parametrosAbonos}`,
              `abonos.${formato}`,
            )
          }
        >
          <div>
            <label className={labelClass}>Desde</label>
            <input type="date" className={inputClass} value={abonosDesde} onChange={(e) => setAbonosDesde(e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>Hasta</label>
            <input type="date" className={inputClass} value={abonosHasta} onChange={(e) => setAbonosHasta(e.target.value)} />
          </div>
        </TarjetaReporte>
        <TarjetaReporte
          titulo="Clientes morosos"
          descripcion="Créditos en mora según días mínimos de atraso."
          descargando={descargando === 'morosos' ? 'csv' : descargando === 'morosos-pdf' ? 'pdf' : ''}
          onDescargar={(formato) =>
            descargar(
              formato === 'csv' ? 'morosos' : 'morosos-pdf',
              `/reportes/morosos?formato=${formato}&diasMinimos=${Number(diasMorosos) || 0}`,
              `morosos.${formato}`,
            )
          }
        >
          <div>
            <label className={labelClass}>Días mínimos de atraso</label>
            <input
              type="number"
              min={0}
              className={`${inputClass} max-w-[110px]`}
              value={diasMorosos}
              onChange={(e) => setDiasMorosos(e.target.value)}
            />
          </div>
        </TarjetaReporte>
      </section>

      <section className="rounded-2xl bg-white p-0 shadow-sm ring-1 ring-slate-200">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-700">Detalle de ganancias y pérdidas por crédito</h2>
          <p className="text-xs text-slate-500">También disponible en Clientes → Estado PDF/CSV por cliente</p>
        </div>

        {consulta.isLoading ? (
          <p className="p-5 text-sm text-slate-500">Cargando reporte…</p>
        ) : consulta.isError || !consulta.data ? (
          <p className="p-5 text-sm text-red-600">No se pudo cargar el reporte.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Crédito</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3 text-right">Capital</th>
                  <th className="px-4 py-3 text-right">Interés</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Abonado</th>
                  <th className="px-4 py-3 text-right">Saldo</th>
                  <th className="px-4 py-3 text-right">Gan. realizada</th>
                  <th className="px-4 py-3 text-right">Gan. pendiente</th>
                  <th className="px-4 py-3 text-right">Pérd. realizada</th>
                  <th className="px-4 py-3 text-right">Pérd. potencial</th>
                  <th className="px-4 py-3">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {consulta.data.filas.map((fila) => (
                  <tr key={fila.creditoId ?? fila.cliente} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium">#{fila.creditoId}</td>
                    <td className="px-4 py-3">{fila.cliente}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(fila.capital)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(fila.interes)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(fila.total)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">{formatCOP(fila.abonado)}</td>
                    <td className="px-4 py-3 text-right font-medium">{formatCOP(fila.saldo)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">{formatCOP(fila.gananciaRealizada)}</td>
                    <td className="px-4 py-3 text-right text-blue-700">{formatCOP(fila.gananciaPendiente)}</td>
                    <td className="px-4 py-3 text-right text-red-600">{formatCOP(fila.perdidaRealizada)}</td>
                    <td className="px-4 py-3 text-right text-amber-600">{formatCOP(fila.perdidaPotencial)}</td>
                    <td className="px-4 py-3">
                      <EstadoBadge estado={fila.estado} />
                    </td>
                  </tr>
                ))}
                {consulta.data.filas.length === 0 && (
                  <tr>
                    <td colSpan={12} className="px-4 py-8 text-center text-sm text-slate-500">
                      Sin créditos todavía.
                    </td>
                  </tr>
                )}
              </tbody>
              {consulta.data.filas.length > 0 && (
                <tfoot className="border-t border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900">
                  <tr>
                    <td className="px-4 py-3" colSpan={2}>
                      TOTAL
                    </td>
                    <td className="px-4 py-3 text-right">{formatCOP(consulta.data.totales.capital)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(consulta.data.totales.interes)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(consulta.data.totales.total)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(consulta.data.totales.abonado)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(consulta.data.totales.saldo)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(consulta.data.totales.gananciaRealizada)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(consulta.data.totales.gananciaPendiente)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(consulta.data.totales.perdidaRealizada)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(consulta.data.totales.perdidaPotencial)}</td>
                    <td className="px-4 py-3" />
                  </tr>
                  <tr className="bg-slate-100 text-xs font-medium text-slate-700">
                    <td className="px-4 py-2" colSpan={12}>
                      Balance (ganancia realizada − pérdida realizada):{' '}
                      <span className="font-bold text-slate-900">
                        {formatCOP(consulta.data.resumen.balance)}
                      </span>{' '}
                      · Utilidad proyectada:{' '}
                      <span className="font-bold text-slate-900">
                        {formatCOP(consulta.data.resumen.utilidadProyectada)}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
