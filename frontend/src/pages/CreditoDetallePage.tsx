import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { apiRequest, descargarArchivo } from '../api/client';
import type { CreditoDetalle } from '../api/types';
import { EstadoBadge } from '../components/EstadoBadge';
import { ModalAbono } from '../components/ModalAbono';
import { Modal } from '../components/Modal';
import { useAuth } from '../hooks/useAuth';
import {
  ETIQUETAS_METODO,
  calcularPorcentajeCobro,
  formatCOP,
  formatFecha,
  formatFechaHora,
  formatTasaInteres,
} from '../lib/format';
import { btnPequeno, btnPrimario, btnSecundario, cardClass, cardPaddedClass } from '../lib/ui';

export function CreditoDetallePage() {
  const { id } = useParams<{ id: string }>();
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const [modalAbierto, setModalAbierto] = useState(false);
  const [error, setError] = useState('');
  const [descargando, setDescargando] = useState('');

  const consulta = useQuery({
    queryKey: ['credito', id],
    queryFn: async () => {
      const respuesta = await apiRequest<{ data: CreditoDetalle }>(`/creditos/${id}`);
      return respuesta.data;
    },
    enabled: Boolean(id),
  });

  async function castigar() {
    if (!consulta.data) return;
    if (!window.confirm('¿Castigar este crédito como incobrable? Generará pérdida realizada y no admitirá más abonos.')) return;
    setError('');
    try {
      await apiRequest(`/creditos/${consulta.data.id}/castigar`, { method: 'POST' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['credito', id] }),
        queryClient.invalidateQueries({ queryKey: ['creditos'] }),
        queryClient.invalidateQueries({ queryKey: ['resumen'] }),
        queryClient.invalidateQueries({ queryKey: ['linea-tiempo'] }),
        queryClient.invalidateQueries({ queryKey: ['ganancias-perdidas'] }),
        queryClient.invalidateQueries({ queryKey: ['estado-cuenta', String(consulta.data.cliente.id)] }),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo castigar el crédito.');
    }
  }

  async function descargarEstadoCuenta(formato: 'xlsx' | 'pdf') {
    if (!consulta.data) return;
    setDescargando(formato);
    setError('');
    try {
      await descargarArchivo(
        `/reportes/estado-cuenta/${consulta.data.cliente.id}?formato=${formato}`,
        `estado_cuenta_${consulta.data.cliente.documento}.${formato}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo descargar el estado de cuenta.');
    } finally {
      setDescargando('');
    }
  }

  if (consulta.isLoading) return <p className="text-sm text-slate-500">Cargando crédito…</p>;
  if (consulta.isError || !consulta.data) {
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
          No se encontró el crédito.
        </p>
        <Link to="/creditos" className={btnSecundario}>
          ← Volver a créditos
        </Link>
      </div>
    );
  }

  const c = consulta.data;
  const r = c.resumen;
  const puedeAbonar = r.saldo > 0 && c.estado !== 'CASTIGADO' && c.estado !== 'PAGADO';
  const progreso = calcularPorcentajeCobro(r.abonado, c.montoTotal, r.saldo);
  const progresoInteres =
    c.montoInteres > 0 ? Math.min(100, Math.round((r.gananciaRealizada / c.montoInteres) * 100)) : 100;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 text-sm">
        <Link
          to="/creditos"
          className="inline-flex min-h-[44px] items-center font-medium text-slate-500 hover:text-slate-800"
        >
          ← Volver a créditos
        </Link>
        <Link
          to={`/clientes/${c.cliente.id}`}
          className="inline-flex min-h-[44px] items-center font-medium text-slate-500 hover:text-slate-800"
        >
          Ver cuenta del cliente →
        </Link>
      </div>

      <header className="flex flex-col gap-3 min-[480px]:flex-row min-[480px]:items-start min-[480px]:justify-between min-[480px]:gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Crédito #{c.id}</h1>
            <EstadoBadge estado={c.estado} />
          </div>
          <p className="mt-1 break-words text-sm text-slate-600">
            {c.cliente.nombre} · CC {c.cliente.documento}
            {c.cliente.telefono ? ` · Tel. ${c.cliente.telefono}` : ''}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Inicio {formatFecha(c.fechaInicio)} · {c.numeroCuotas} cuota(s) · Registrado por {c.creadoPor.nombre}
          </p>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 min-[420px]:grid-cols-2 min-[480px]:flex min-[480px]:w-auto min-[480px]:flex-wrap">
          {puedeAbonar && (
            <button
              type="button"
              className={`${btnPrimario} w-full min-[480px]:w-auto`}
              onClick={() => setModalAbierto(true)}
            >
              + Registrar abono
            </button>
          )}
          {c.estado !== 'PAGADO' && c.estado !== 'CASTIGADO' && (
            <>
              <button
                type="button"
                className={`${btnPequeno} w-full min-[480px]:w-auto`}
                disabled={descargando !== ''}
                onClick={() => descargarEstadoCuenta('pdf')}
              >
                {descargando === 'pdf' ? 'Descargando…' : 'Estado de cuenta PDF'}
              </button>
              <button
                type="button"
                className={`${btnPequeno} w-full min-[480px]:w-auto`}
                disabled={descargando !== ''}
                onClick={() => descargarEstadoCuenta('xlsx')}
              >
                {descargando === 'xlsx' ? 'Descargando…' : 'Estado de cuenta Excel'}
              </button>
            </>
          )}
          {usuario?.rol === 'ADMIN' && puedeAbonar && (
            <button
              type="button"
              className={`${btnPequeno} w-full !text-red-600 hover:!bg-red-50 min-[420px]:col-span-2 min-[480px]:col-span-1 min-[480px]:w-auto`}
              onClick={castigar}
            >
              Castigar crédito
            </button>
          )}
        </div>
      </header>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Capital</p>
          <p className="mt-1 break-words text-base font-extrabold tabular-nums sm:text-lg">{formatCOP(c.montoCapital)}</p>
        </div>
        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Interés</p>
          <p className="mt-1 break-words text-base font-extrabold tabular-nums sm:text-lg">{formatCOP(c.montoInteres)}</p>
          <p className="text-xs text-slate-500">{formatTasaInteres(c.interesPorcentaje)}</p>
        </div>
        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total</p>
          <p className="mt-1 break-words text-base font-extrabold tabular-nums sm:text-lg">{formatCOP(c.montoTotal)}</p>
        </div>
        <div className="min-w-0 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 shadow-card sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Abonado</p>
          <p className="mt-1 break-words text-base font-extrabold tabular-nums text-emerald-600 sm:text-lg">
            {formatCOP(r.abonado)}
          </p>
        </div>
        <div className="col-span-2 min-w-0 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-3.5 shadow-card sm:col-span-1 sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Saldo</p>
          <p className="mt-1 break-words text-base font-extrabold tabular-nums text-amber-700 sm:text-lg">
            {formatCOP(r.saldo)}
          </p>
        </div>
      </section>

      <section className={cardPaddedClass}>
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-slate-700">Progreso de pago</span>
          <span className="font-semibold text-slate-900">{progreso}%</span>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progreso}%` }} />
        </div>
        <div className="mt-4 flex items-center justify-between text-xs">
          <span className="text-slate-500">
            Interés reconocido {formatCOP(r.gananciaRealizada)} de {formatCOP(c.montoInteres)}
          </span>
          <span className="font-semibold text-slate-700">{progresoInteres}%</span>
        </div>
        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${progresoInteres}%` }} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Interés total</p>
            <p className="break-words text-sm font-semibold tabular-nums text-slate-700 sm:text-base">
              {formatCOP(c.montoInteres)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Ganancia realizada</p>
            <p className="break-words text-sm font-semibold tabular-nums text-emerald-600 sm:text-base">
              {formatCOP(r.gananciaRealizada)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Ganancia pendiente</p>
            <p className="break-words text-sm font-semibold tabular-nums text-blue-600 sm:text-base">
              {formatCOP(r.gananciaPendiente)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Pérdida realizada</p>
            <p className="break-words text-sm font-semibold tabular-nums text-red-600 sm:text-base">
              {formatCOP(r.perdidaRealizada)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Pérdida potencial</p>
            <p className="break-words text-sm font-semibold tabular-nums text-amber-600 sm:text-base">
              {formatCOP(r.perdidaPotencial)}
            </p>
          </div>
        </div>
        <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-500">
          El interés se reconoce en proporción a lo abonado del total: al haber pagado {progreso}% del crédito
          (hoy {formatCOP(r.abonado)} de {formatCOP(c.montoTotal)}), corresponde reconocer{' '}
          {formatCOP(r.gananciaRealizada)} de {formatCOP(c.montoInteres)} de interés
          {r.gananciaPendiente > 0 ? <> y queda {formatCOP(r.gananciaPendiente)} pendiente hasta completar el pago.</> : <>.</>}
        </p>
      </section>

      <section className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <article className={`${cardClass} overflow-hidden`}>
          <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 sm:px-5">
            Cuotas ({c.cuotas.length})
          </h2>
          <div className="divide-y divide-slate-100 md:hidden">
            {c.cuotas.map((cuota) => (
              <div key={cuota.id} className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">Cuota #{cuota.numero}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Vence {formatFecha(cuota.fechaVencimiento)}
                  </p>
                  <div className="mt-1.5">
                    <EstadoBadge estado={cuota.estado} />
                  </div>
                </div>
                <p className="shrink-0 text-sm font-bold tabular-nums text-slate-900">
                  {formatCOP(cuota.monto)}
                </p>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2">#</th>
                  <th className="px-4 py-2">Vencimiento</th>
                  <th className="px-4 py-2 text-right">Monto</th>
                  <th className="px-4 py-2">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {c.cuotas.map((cuota) => (
                  <tr key={cuota.id}>
                    <td className="px-4 py-2 font-medium">{cuota.numero}</td>
                    <td className="px-4 py-2">{formatFecha(cuota.fechaVencimiento)}</td>
                    <td className="px-4 py-2 text-right">{formatCOP(cuota.monto)}</td>
                    <td className="px-4 py-2">
                      <EstadoBadge estado={cuota.estado} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className={`${cardClass} overflow-hidden`}>
          <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 sm:px-5">
            Abonos ({c.abonos.length})
          </h2>
          {c.abonos.length === 0 ? (
            <p className="p-4 text-sm text-slate-500 sm:p-5">Todavía no hay abonos registrados.</p>
          ) : (
            <>
              <div className="divide-y divide-slate-100 md:hidden">
                {c.abonos.map((abono) => (
                  <article key={abono.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">{formatFecha(abono.fecha)}</p>
                        <p className="mt-0.5 text-sm text-slate-700">
                          {ETIQUETAS_METODO[abono.metodoPago] ?? abono.metodoPago}
                        </p>
                        {abono.referencia && (
                          <p className="break-words text-xs text-slate-500">Ref: {abono.referencia}</p>
                        )}
                      </div>
                      <p className="shrink-0 text-base font-bold tabular-nums text-slate-900">
                        {formatCOP(abono.monto)}
                      </p>
                    </div>
                    <p className="text-xs text-slate-600">
                      Registró {abono.registradoPor.nombre}
                      {abono.creadoEn ? ` · ${formatFechaHora(abono.creadoEn)}` : ''}
                    </p>
                  </article>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="w-12 px-4 py-2 text-center">#</th>
                      <th className="px-4 py-2">Fecha</th>
                      <th className="px-4 py-2 text-right">Monto</th>
                      <th className="px-4 py-2">Método</th>
                      <th className="px-4 py-2">Registró</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {c.abonos.map((abono, idx) => (
                      <tr key={abono.id}>
                        <td className="px-4 py-2 text-center text-xs font-bold tabular-nums text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-2">
                          <p>{formatFecha(abono.fecha)}</p>
                          {abono.referencia && (
                            <p className="text-xs text-slate-500">Ref: {abono.referencia}</p>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right font-medium">{formatCOP(abono.monto)}</td>
                        <td className="px-4 py-2">
                          {ETIQUETAS_METODO[abono.metodoPago] ?? abono.metodoPago}
                        </td>
                        <td className="px-4 py-2 text-xs text-slate-600">
                          <p>{abono.registradoPor.nombre}</p>
                          {abono.creadoEn && (
                            <p className="text-slate-400">{formatFechaHora(abono.creadoEn)}</p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </article>
      </section>

      {c.fechaCastigo && (
        <p className="text-xs text-slate-500">Crédito castigado el {formatFecha(c.fechaCastigo)}.</p>
      )}

      {modalAbierto && (
        <Modal titulo={`Registrar abono · Crédito #${c.id}`} onClose={() => setModalAbierto(false)}>
          <ModalAbono credito={c} onCerrar={() => setModalAbierto(false)} />
        </Modal>
      )}
    </div>
  );
}
