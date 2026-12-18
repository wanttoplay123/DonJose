import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import type { CreditoDetalle, CreditoListado, ListaRespuesta } from '../api/types';
import { EstadoBadge } from '../components/EstadoBadge';
import { IconPlus, IconSearch } from '../components/Icons';
import { Modal } from '../components/Modal';
import { ModalAbono } from '../components/ModalAbono';
import { ModalNuevoCredito } from '../components/ModalNuevoCredito';
import {
  calcularPorcentajeCobro,
  formatCOP,
  formatFecha,
  formatFechaCortaAnio,
  formatTasaInteres,
} from '../lib/format';
import {
  btnAcento,
  btnPequeno,
  btnPrimario,
  btnSecundario,
  cardClass,
  cardPaddedClass,
  inputClass,
} from '../lib/ui';

function DatoCredito({
  etiqueta,
  valor,
  detalle,
  tono = 'text-slate-900',
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
  tono?: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{etiqueta}</dt>
      <dd className={`mt-0.5 break-words text-sm font-bold tabular-nums ${tono}`}>{valor}</dd>
      {detalle && <p className="text-[11px] text-slate-500">{detalle}</p>}
    </div>
  );
}

const OPCIONES_ESTADO = [
  { valor: '', texto: 'Todos', dot: 'bg-slate-400' },
  { valor: 'PENDIENTE', texto: 'Pendiente', dot: 'bg-amber-400' },
  { valor: 'PARCIAL', texto: 'Abonando', dot: 'bg-sky-500' },
  { valor: 'EN_MORA', texto: 'En mora', dot: 'bg-rose-500' },
  { valor: 'PAGADO', texto: 'Pagado', dot: 'bg-emerald-500' },
  { valor: 'CASTIGADO', texto: 'Castigado', dot: 'bg-slate-500' },
];

const BORDE_ESTADO: Record<string, string> = {
  PENDIENTE: 'border-l-amber-400',
  PARCIAL: 'border-l-sky-500',
  EN_MORA: 'border-l-rose-500',
  PAGADO: 'border-l-emerald-500',
  CASTIGADO: 'border-l-slate-400',
};

export function CreditosPage() {
  const [estado, setEstado] = useState('');
  const [buscar, setBuscar] = useState('');
  const [page, setPage] = useState(1);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [creditoAbono, setCreditoAbono] = useState<CreditoDetalle | null>(null);
  const [cargandoAbonoId, setCargandoAbonoId] = useState<number | null>(null);
  const [errorAbono, setErrorAbono] = useState('');

  const consulta = useQuery({
    queryKey: ['creditos', estado, buscar, page],
    queryFn: () =>
      apiRequest<ListaRespuesta<CreditoListado>>(
        `/creditos?page=${page}&pageSize=10${estado ? `&estado=${estado}` : ''}${
          buscar ? `&buscar=${encodeURIComponent(buscar)}` : ''
        }`,
      ),
  });

  async function abrirAbonoRapido(creditoId: number) {
    setCargandoAbonoId(creditoId);
    setErrorAbono('');
    try {
      const resp = await apiRequest<{ data: CreditoDetalle }>(`/creditos/${creditoId}`);
      setCreditoAbono(resp.data);
    } catch (err) {
      setErrorAbono(err instanceof Error ? err.message : 'No se pudo cargar el crédito.');
    } finally {
      setCargandoAbonoId(null);
    }
  }

  const meta = consulta.data?.meta;
  const creditos = consulta.data?.data ?? [];
  const pageSize = meta?.pageSize ?? 10;
  const numeroInicio = meta && meta.total > 0 ? (meta.page - 1) * meta.pageSize + 1 : 0;
  const numeroFin = meta ? Math.min(meta.page * meta.pageSize, meta.total) : 0;
  const totalCapitalPagina = creditos.reduce((suma, credito) => suma + credito.montoCapital, 0);
  const totalCreditoPagina = creditos.reduce((suma, credito) => suma + credito.montoTotal, 0);
  const totalAbonadoPagina = creditos.reduce((suma, credito) => suma + credito.abonado, 0);
  const totalSaldoPagina = creditos.reduce((suma, credito) => suma + credito.saldo, 0);

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-end min-[420px]:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Créditos
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Control por estado, progreso de abonos y cobro rápido en 1 clic
          </p>
        </div>
        <button
          type="button"
          className={`${btnAcento} w-full min-[420px]:w-auto`}
          onClick={() => setModalAbierto(true)}
        >
          <IconPlus className="h-4 w-4" />
          Nuevo crédito
        </button>
      </header>

      <div className={`${cardPaddedClass} space-y-3`}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-md flex-1">
            <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className={`${inputClass} pl-10`}
              placeholder="Buscar por cliente, cédula o #crédito…"
              value={buscar}
              onChange={(e) => {
                setBuscar(e.target.value);
                setPage(1);
              }}
            />
          </div>
          {meta && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              {meta.total} crédito(s)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
          {OPCIONES_ESTADO.map((opcion) => {
            const activo = estado === opcion.valor;
            return (
              <button
                key={opcion.valor || 'TODOS'}
                type="button"
                onClick={() => {
                  setEstado(opcion.valor);
                  setPage(1);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  activo
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${opcion.dot}`} />
                {opcion.texto}
              </button>
            );
          })}
        </div>
      </div>

      {errorAbono && (
        <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">
          {errorAbono}
        </p>
      )}

      <div className={`${cardClass} overflow-hidden`}>
        {consulta.isLoading ? (
          <p className="p-4 text-sm text-slate-500 sm:p-5">Cargando créditos…</p>
        ) : consulta.isError ? (
          <p className="p-4 text-sm text-rose-600 sm:p-5">No se pudieron cargar los créditos.</p>
        ) : creditos.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-5">
            No hay créditos con ese filtro.
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {creditos.map((credito, idx) => {
                const numeroFila = (page - 1) * pageSize + idx + 1;
                const pct = calcularPorcentajeCobro(
                  credito.abonado,
                  credito.montoTotal,
                  credito.saldo,
                );
                const puedeAbonar =
                  credito.saldo > 0 && credito.estado !== 'PAGADO' && credito.estado !== 'CASTIGADO';

                return (
                  <article
                    key={credito.id}
                    className={`space-y-3 border-l-4 p-4 ${
                      BORDE_ESTADO[credito.estado] ?? 'border-l-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold tabular-nums text-white">
                            {numeroFila}
                          </span>
                          <Link
                            to={`/creditos/${credito.id}`}
                            className="text-sm font-extrabold text-slate-900 underline-offset-2 hover:underline"
                          >
                            Crédito #{credito.id}
                          </Link>
                        </div>
                        <p className="mt-0.5 break-words text-sm font-semibold text-slate-800">
                          {credito.cliente.nombre}
                        </p>
                        <p className="text-xs text-slate-500">
                          CC {credito.cliente.documento} · Inicio {formatFecha(credito.fechaInicio)}
                        </p>
                      </div>
                      <EstadoBadge estado={credito.estado} />
                    </div>

                    {credito.diasAtraso > 0 && (
                      <p className="inline-flex rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
                        {credito.diasAtraso} días de atraso
                      </p>
                    )}

                    {/* Barra de progreso */}
                    <div>
                      <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-500">
                        <span>Progreso de pago</span>
                        <span className="tabular-nums text-slate-800">{pct}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${
                            credito.estado === 'PAGADO'
                              ? 'bg-emerald-500'
                              : credito.estado === 'EN_MORA'
                                ? 'bg-rose-500'
                                : 'bg-sky-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-xl bg-slate-50/80 p-3">
                      <DatoCredito etiqueta="Capital" valor={formatCOP(credito.montoCapital)} />
                      <DatoCredito
                        etiqueta="Interés"
                        valor={formatCOP(credito.montoInteres)}
                        detalle={formatTasaInteres(credito.interesPorcentaje)}
                      />
                      <DatoCredito etiqueta="Total" valor={formatCOP(credito.montoTotal)} />
                      <DatoCredito
                        etiqueta="Abonado"
                        valor={formatCOP(credito.abonado)}
                        tono="text-emerald-700"
                      />
                      <DatoCredito
                        etiqueta="Saldo"
                        valor={formatCOP(credito.saldo)}
                        tono={credito.saldo > 0 ? 'text-amber-700' : 'text-emerald-700'}
                      />
                    </dl>

                    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                      {puedeAbonar && (
                        <button
                          type="button"
                          disabled={cargandoAbonoId !== null}
                          onClick={() => abrirAbonoRapido(credito.id)}
                          className={`${btnPrimario} w-full`}
                        >
                          <IconPlus className="h-4 w-4" />
                          {cargandoAbonoId === credito.id ? 'Cargando…' : 'Abonar'}
                        </button>
                      )}
                      <Link
                        to={`/creditos/${credito.id}`}
                        className={`${btnSecundario} w-full ${
                          puedeAbonar ? '' : 'min-[420px]:col-span-2'
                        }`}
                      >
                        Ver detalle
                      </Link>
                    </div>
                  </article>
                );
              })}
              <div className="flex items-center justify-between gap-3 bg-slate-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Total página · {creditos.length} crédito(s)
                </p>
                <p className="shrink-0 text-base font-extrabold tabular-nums text-slate-900">
                  {formatCOP(totalSaldoPagina)}
                </p>
              </div>
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="w-10 px-2 py-3 text-center">#</th>
                    <th className="px-3 py-3">Crédito</th>
                    <th className="px-3 py-3">Cliente</th>
                    <th className="px-3 py-3 text-right">Capital</th>
                    <th className="px-3 py-3 text-right">Total</th>
                    <th className="px-3 py-3 text-right">Abonado</th>
                    <th className="px-3 py-3 text-right">Saldo</th>
                    <th className="px-3 py-3">Estado</th>
                    <th className="px-3 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {creditos.map((credito, idx) => {
                    const numeroFila = (page - 1) * pageSize + idx + 1;
                    const pct = calcularPorcentajeCobro(
                      credito.abonado,
                      credito.montoTotal,
                      credito.saldo,
                    );
                    const puedeAbonar =
                      credito.saldo > 0 &&
                      credito.estado !== 'PAGADO' &&
                      credito.estado !== 'CASTIGADO';

                    return (
                      <tr key={credito.id} className="transition hover:bg-indigo-50/25">
                        <td className="px-2 py-3 text-center text-xs font-bold tabular-nums text-slate-400">
                          {numeroFila}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <Link
                            to={`/creditos/${credito.id}`}
                            className="font-bold text-slate-900 underline-offset-2 hover:underline"
                          >
                            Créd. #{credito.id}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {formatFechaCortaAnio(credito.fechaInicio)}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <Link
                            to={`/clientes/${credito.cliente.id}`}
                            className="font-semibold text-slate-800 hover:underline"
                          >
                            {credito.cliente.nombre}
                          </Link>
                          <p className="whitespace-nowrap text-xs text-slate-500">
                            CC {credito.cliente.documento}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                          <p>{formatCOP(credito.montoCapital)}</p>
                          <p className="text-[11px] leading-snug text-slate-400">
                            +{formatCOP(credito.montoInteres)} ·{' '}
                            {formatTasaInteres(credito.interesPorcentaje)}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">
                          {formatCOP(credito.montoTotal)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-emerald-700">
                          {formatCOP(credito.abonado)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-bold tabular-nums text-slate-900">
                          {formatCOP(credito.saldo)}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <EstadoBadge estado={credito.estado} />
                            <span className="text-[11px] font-bold tabular-nums text-slate-500">
                              {pct}%
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                credito.estado === 'PAGADO'
                                  ? 'bg-emerald-500'
                                  : credito.estado === 'EN_MORA'
                                    ? 'bg-rose-500'
                                    : 'bg-sky-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          {credito.diasAtraso > 0 && (
                            <p className="mt-1 whitespace-nowrap text-[11px] font-semibold text-rose-600">
                              {credito.diasAtraso} días de atraso
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-col items-end gap-1.5">
                            {puedeAbonar && (
                              <button
                                type="button"
                                disabled={cargandoAbonoId !== null}
                                onClick={() => abrirAbonoRapido(credito.id)}
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-50"
                              >
                                <IconPlus className="h-3.5 w-3.5" />
                                {cargandoAbonoId === credito.id ? '…' : 'Abonar'}
                              </button>
                            )}
                            <Link
                              to={`/creditos/${credito.id}`}
                              className={`${btnPequeno} whitespace-nowrap`}
                            >
                              Detalle
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900">
                  <tr>
                    <td className="px-2 py-3" />
                    <td className="px-3 py-3" colSpan={2}>
                      Total página · {creditos.length} crédito(s)
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      {formatCOP(totalCapitalPagina)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      {formatCOP(totalCreditoPagina)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-emerald-700">
                      {formatCOP(totalAbonadoPagina)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      {formatCOP(totalSaldoPagina)}
                    </td>
                    <td className="px-3 py-3" colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>

      {meta && (
        <div className="flex flex-col gap-3 text-sm text-slate-600 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between">
          <span>
            Mostrando {numeroInicio}–{numeroFin} de {meta.total} · Página {meta.page} de{' '}
            {Math.max(1, meta.totalPaginas)}
          </span>
          <div className="grid w-full grid-cols-2 gap-2 min-[420px]:flex min-[420px]:w-auto">
            <button
              type="button"
              className={`${btnSecundario} w-full min-[420px]:w-auto`}
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Anterior
            </button>
            <button
              type="button"
              className={`${btnSecundario} w-full min-[420px]:w-auto`}
              disabled={page >= meta.totalPaginas}
              onClick={() => setPage((p) => p + 1)}
            >
              Siguiente
            </button>
          </div>
        </div>
      )}

      {modalAbierto && (
        <Modal titulo="Nuevo crédito" onClose={() => setModalAbierto(false)} ancho="ancho">
          <ModalNuevoCredito onCerrar={() => setModalAbierto(false)} />
        </Modal>
      )}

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
