import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { apiRequest, descargarArchivo } from '../api/client';
import type { CreditoDetalle, EstadoCuenta } from '../api/types';
import { EstadoBadge } from '../components/EstadoBadge';
import { ModalAbono } from '../components/ModalAbono';
import { Modal } from '../components/Modal';
import { ETIQUETAS_METODO, formatCOP, formatFecha } from '../lib/format';
import { btnPequeno, btnPrimario, btnSecundario, cardClass } from '../lib/ui';

function DatoCuenta({
  etiqueta,
  valor,
  tono = 'text-slate-900',
}: {
  etiqueta: string;
  valor: string;
  tono?: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{etiqueta}</dt>
      <dd className={`mt-0.5 break-words text-sm font-semibold tabular-nums ${tono}`}>{valor}</dd>
    </div>
  );
}

export function ClienteDetallePage() {
  const { id } = useParams<{ id: string }>();
  const [descargando, setDescargando] = useState('');
  const [error, setError] = useState('');
  const [cargandoAbonoId, setCargandoAbonoId] = useState<number | null>(null);
  const [creditoAbono, setCreditoAbono] = useState<CreditoDetalle | null>(null);

  const consulta = useQuery({
    queryKey: ['estado-cuenta', id],
    queryFn: async () => {
      const respuesta = await apiRequest<{ data: EstadoCuenta }>(
        `/reportes/estado-cuenta/${id}?formato=json`,
      );
      return respuesta.data;
    },
    enabled: Boolean(id),
  });

  async function descargar(formato: 'xlsx' | 'pdf') {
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

  async function abrirAbono(creditoId: number) {
    setCargandoAbonoId(creditoId);
    setError('');
    try {
      const respuesta = await apiRequest<{ data: CreditoDetalle }>(`/creditos/${creditoId}`);
      setCreditoAbono(respuesta.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el crédito.');
    } finally {
      setCargandoAbonoId(null);
    }
  }

  if (consulta.isLoading) return <p className="text-sm text-slate-500">Cargando cuenta del cliente…</p>;
  if (consulta.isError || !consulta.data) {
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
          No se encontró el cliente.
        </p>
        <Link to="/clientes" className={btnSecundario}>
          ← Volver a clientes
        </Link>
      </div>
    );
  }

  const data = consulta.data;
  const cliente = data.cliente;
  const t = data.totales;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <Link
          to="/clientes"
          className="inline-flex min-h-[44px] items-center text-sm font-medium text-slate-500 hover:text-slate-800"
        >
          ← Volver a clientes
        </Link>
      </div>

      <header className="flex flex-col gap-3 min-[480px]:flex-row min-[480px]:items-start min-[480px]:justify-between min-[480px]:gap-4">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900">
            {cliente.nombre}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            CC {cliente.documento}
            {cliente.telefono ? ` · Tel. ${cliente.telefono}` : ''}
          </p>
          {cliente.direccion && <p className="text-xs text-slate-500">{cliente.direccion}</p>}
          {cliente.notas && <p className="mt-1 text-xs text-slate-500">Notas: {cliente.notas}</p>}
        </div>
        <div className="grid w-full grid-cols-1 gap-2 min-[420px]:grid-cols-2 min-[480px]:flex min-[480px]:w-auto">
          <button
            type="button"
            className={`${btnPequeno} w-full min-[480px]:w-auto`}
            disabled={descargando !== ''}
            onClick={() => descargar('pdf')}
          >
            {descargando === 'pdf' ? 'Descargando…' : 'Estado de cuenta PDF'}
          </button>
          <button
            type="button"
            className={`${btnPequeno} w-full min-[480px]:w-auto`}
            disabled={descargando !== ''}
            onClick={() => descargar('xlsx')}
          >
            {descargando === 'xlsx' ? 'Descargando…' : 'Estado de cuenta Excel'}
          </button>
        </div>
      </header>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Capital</p>
          <p className="mt-1 break-words text-base font-extrabold tabular-nums sm:text-lg">{formatCOP(t.capital)}</p>
        </div>
        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Intereses</p>
          <p className="mt-1 break-words text-base font-extrabold tabular-nums sm:text-lg">{formatCOP(t.intereses)}</p>
        </div>
        <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total</p>
          <p className="mt-1 break-words text-base font-extrabold tabular-nums sm:text-lg">{formatCOP(t.total)}</p>
        </div>
        <div className="min-w-0 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 shadow-card sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Abonado</p>
          <p className="mt-1 break-words text-base font-extrabold tabular-nums text-emerald-600 sm:text-lg">
            {formatCOP(t.abonado)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-3.5 shadow-card sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Saldo pendiente</p>
          <p className="mt-1 break-words text-base font-extrabold tabular-nums text-amber-700 sm:text-lg">
            {formatCOP(t.saldo)}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 shadow-card sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
            Ganancia realizada
          </p>
          <p className="mt-1 break-words text-base font-extrabold tabular-nums text-emerald-600 sm:text-lg">
            {formatCOP(t.gananciaRealizada)}
          </p>
        </div>
      </section>

      <section className={`${cardClass} overflow-hidden`}>
        <div className="flex flex-col gap-1 border-b border-slate-200 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2 sm:px-5">
          <h2 className="text-sm font-semibold text-slate-700">
            Créditos del cliente ({data.creditos.length})
          </h2>
          <p className="text-xs text-slate-500">
            Para registrar un pago, use «Registrar abono» sobre el crédito que está pagando.
          </p>
        </div>
        {data.creditos.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 sm:p-5">Este cliente no tiene créditos registrados.</p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {data.creditos.map((credito) => {
                const puedeAbonar =
                  credito.saldo > 0 && credito.estado !== 'PAGADO' && credito.estado !== 'CASTIGADO';
                return (
                  <article key={credito.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={`/creditos/${credito.id}`}
                          className="text-sm font-semibold text-slate-900 underline-offset-2 hover:underline"
                        >
                          Crédito #{credito.id}
                        </Link>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatFecha(credito.fechaInicio)} · {credito.numeroCuotas} cuota(s)
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <EstadoBadge estado={credito.estado} />
                        {credito.diasAtraso > 0 && (
                          <p className="text-[11px] text-red-600">{credito.diasAtraso} días de atraso</p>
                        )}
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                      <DatoCuenta etiqueta="Capital" valor={formatCOP(credito.montoCapital)} />
                      <DatoCuenta etiqueta="Interés" valor={formatCOP(credito.montoInteres)} />
                      <DatoCuenta etiqueta="Total" valor={formatCOP(credito.montoTotal)} />
                      <DatoCuenta
                        etiqueta="Abonado"
                        valor={formatCOP(credito.abonado)}
                        tono="text-emerald-700"
                      />
                    </dl>
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Saldo
                      </span>
                      <span className="text-base font-bold tabular-nums text-slate-900">
                        {formatCOP(credito.saldo)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                      {puedeAbonar && (
                        <button
                          type="button"
                          className={`${btnPrimario} w-full`}
                          disabled={cargandoAbonoId !== null}
                          onClick={() => abrirAbono(credito.id)}
                        >
                          {cargandoAbonoId === credito.id ? 'Cargando…' : 'Registrar abono'}
                        </button>
                      )}
                      <Link
                        to={`/creditos/${credito.id}`}
                        className={`${btnSecundario} w-full ${puedeAbonar ? '' : 'min-[420px]:col-span-2'}`}
                      >
                        Ver detalle
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="w-12 px-4 py-3 text-center">#</th>
                    <th className="px-4 py-3">Crédito</th>
                    <th className="px-4 py-3 text-right">Capital</th>
                    <th className="px-4 py-3 text-right">Interés</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Abonado</th>
                    <th className="px-4 py-3 text-right">Saldo</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.creditos.map((credito, idx) => {
                    const puedeAbonar =
                      credito.saldo > 0 && credito.estado !== 'PAGADO' && credito.estado !== 'CASTIGADO';
                    return (
                      <tr key={credito.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 text-center text-xs font-bold tabular-nums text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            to={`/creditos/${credito.id}`}
                            className="font-semibold text-slate-900 underline-offset-2 hover:underline"
                          >
                            Créd. #{credito.id}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {formatFecha(credito.fechaInicio)} · {credito.numeroCuotas} cuota(s)
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right">{formatCOP(credito.montoCapital)}</td>
                        <td className="px-4 py-3 text-right">{formatCOP(credito.montoInteres)}</td>
                        <td className="px-4 py-3 text-right">{formatCOP(credito.montoTotal)}</td>
                        <td className="px-4 py-3 text-right text-emerald-700">
                          {formatCOP(credito.abonado)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">{formatCOP(credito.saldo)}</td>
                        <td className="px-4 py-3">
                          <EstadoBadge estado={credito.estado} />
                          {credito.diasAtraso > 0 && (
                            <p className="mt-1 text-[11px] text-red-600">
                              {credito.diasAtraso} días de atraso
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {puedeAbonar && (
                              <button
                                type="button"
                                className={btnPrimario}
                                disabled={cargandoAbonoId !== null}
                                onClick={() => abrirAbono(credito.id)}
                              >
                                {cargandoAbonoId === credito.id ? 'Cargando…' : 'Registrar abono'}
                              </button>
                            )}
                            <Link to={`/creditos/${credito.id}`} className={btnPequeno}>
                              Ver detalle
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className={`${cardClass} overflow-hidden`}>
        <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 sm:px-5">
          Historial de abonos ({data.abonos.length})
        </h2>
        {data.abonos.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 sm:p-5">Este cliente todavía no tiene abonos.</p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {data.abonos.map((abono) => (
                <article key={abono.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">{formatFecha(abono.fecha)}</p>
                      <p className="mt-0.5 text-sm text-slate-700">
                        Crédito{' '}
                        <Link
                          to={`/creditos/${abono.creditoId}`}
                          className="font-semibold text-slate-900 underline-offset-2 hover:underline"
                        >
                          #{abono.creditoId}
                        </Link>
                      </p>
                    </div>
                    <p className="shrink-0 text-base font-bold tabular-nums text-slate-900">
                      {formatCOP(abono.monto)}
                    </p>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Método
                      </dt>
                      <dd className="mt-0.5 break-words text-slate-700">
                        {ETIQUETAS_METODO[abono.metodoPago] ?? abono.metodoPago}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Registró
                      </dt>
                      <dd className="mt-0.5 break-words text-slate-600">{abono.registradoPor}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Referencia
                      </dt>
                      <dd className="mt-0.5 break-words text-slate-600">{abono.referencia || '—'}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Nota
                      </dt>
                      <dd className="mt-0.5 break-words text-slate-600">{abono.nota || '—'}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="w-12 px-4 py-3 text-center">#</th>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Crédito</th>
                    <th className="px-4 py-3 text-right">Monto</th>
                    <th className="px-4 py-3">Método</th>
                    <th className="px-4 py-3">Referencia</th>
                    <th className="px-4 py-3">Nota</th>
                    <th className="px-4 py-3">Registró</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.abonos.map((abono, idx) => (
                    <tr key={abono.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 text-center text-xs font-bold tabular-nums text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3">{formatFecha(abono.fecha)}</td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/creditos/${abono.creditoId}`}
                          className="font-medium text-slate-700 underline-offset-2 hover:underline"
                        >
                          #{abono.creditoId}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">{formatCOP(abono.monto)}</td>
                      <td className="px-4 py-3">{ETIQUETAS_METODO[abono.metodoPago] ?? abono.metodoPago}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{abono.referencia || '—'}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{abono.nota || '—'}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{abono.registradoPor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {creditoAbono && (
        <Modal
          titulo={`Registrar abono · Crédito #${creditoAbono.id}`}
          onClose={() => setCreditoAbono(null)}
        >
          <ModalAbono credito={creditoAbono} onCerrar={() => setCreditoAbono(null)} />
        </Modal>
      )}
    </div>
  );
}
