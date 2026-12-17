import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import type { Cliente, CreditoListado, ListaRespuesta } from '../api/types';
import { EstadoBadge } from '../components/EstadoBadge';
import { Modal } from '../components/Modal';
import { formatCOP, formatFecha, formatPorcentaje, hoyISO, pesosACentavos } from '../lib/format';
import {
  btnPequeno,
  btnPrimario,
  btnSecundario,
  cardClass,
  cardPaddedClass,
  inputClass,
  labelClass,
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
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{etiqueta}</dt>
      <dd className={`mt-0.5 break-words text-sm font-semibold tabular-nums ${tono}`}>{valor}</dd>
      {detalle && <p className="text-[11px] text-slate-500">{detalle}</p>}
    </div>
  );
}

function ModalNuevoCredito({ onCerrar }: { onCerrar: () => void }) {
  const queryClient = useQueryClient();
  const [clienteId, setClienteId] = useState('');
  const [montoCapital, setMontoCapital] = useState('1000000');
  const [tipoInteres, setTipoInteres] = useState<'PORCENTAJE' | 'MONTO'>('PORCENTAJE');
  const [interesPorcentaje, setInteresPorcentaje] = useState('20');
  const [montoInteresFijo, setMontoInteresFijo] = useState('50000');
  const [numeroCuotas, setNumeroCuotas] = useState('4');
  const [fechaInicio, setFechaInicio] = useState(hoyISO());
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const clientes = useQuery({
    queryKey: ['clientes-todos'],
    queryFn: () => apiRequest<ListaRespuesta<Cliente>>('/clientes?pageSize=100'),
  });

  const capitalCents = pesosACentavos(Number(montoCapital) || 0);
  const pct = Math.max(0, Number(interesPorcentaje) || 0);
  const interesManualCents = Math.max(0, pesosACentavos(Number(montoInteresFijo) || 0));
  const interesCents =
    tipoInteres === 'PORCENTAJE'
      ? pct > 0
        ? Math.round(Math.round((capitalCents * pct) / 100) / 100) * 100
        : 0
      : interesManualCents;
  const totalCents = capitalCents + interesCents;
  const cuotasNum = Math.max(1, Number(numeroCuotas) || 1);
  const cuotaAprox = Math.floor(totalCents / cuotasNum);

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    setError('');
    setGuardando(true);
    try {
      await apiRequest('/creditos', {
        method: 'POST',
        body: {
          clienteId: Number(clienteId),
          montoCapital: capitalCents,
          numeroCuotas: cuotasNum,
          ...(tipoInteres === 'PORCENTAJE'
            ? { interesPorcentaje: pct }
            : { montoInteres: interesManualCents }),
          fechaInicio: new Date(`${fechaInicio}T12:00:00`).toISOString(),
        },
      });
      await queryClient.invalidateQueries({ queryKey: ['creditos'] });
      await queryClient.invalidateQueries({ queryKey: ['resumen'] });
      await queryClient.invalidateQueries({ queryKey: ['ganancias-perdidas'] });
      await queryClient.invalidateQueries({ queryKey: ['clientes'] });
      await queryClient.invalidateQueries({ queryKey: ['estado-cuenta'] });
      onCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el crédito.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <div>
        <label className={labelClass}>Cliente *</label>
        <select className={inputClass} value={clienteId} onChange={(e) => setClienteId(e.target.value)} required>
          <option value="">Seleccione un cliente…</option>
          {(clientes.data?.data ?? []).map((cliente) => (
            <option key={cliente.id} value={cliente.id}>
              {cliente.nombre} · CC {cliente.documento}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Capital prestado (COP) *</label>
          <input
            type="number"
            inputMode="decimal"
            min={1}
            step="any"
            className={inputClass}
            value={montoCapital}
            onChange={(e) => setMontoCapital(e.target.value)}
            required
          />
        </div>
        <div>
          <label className={labelClass}>Tipo de interés adicional</label>
          <select
            className={inputClass}
            value={tipoInteres}
            onChange={(e) => setTipoInteres(e.target.value as 'PORCENTAJE' | 'MONTO')}
          >
            <option value="PORCENTAJE">Porcentaje (%)</option>
            <option value="MONTO">Monto fijo (COP)</option>
          </select>
        </div>
        {tipoInteres === 'PORCENTAJE' ? (
          <div>
            <label className={labelClass}>Interés adicional (%)</label>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step={0.01}
              className={inputClass}
              value={interesPorcentaje}
              onChange={(e) => setInteresPorcentaje(e.target.value)}
            />
          </div>
        ) : (
          <div>
            <label className={labelClass}>Interés adicional fijo (COP)</label>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              className={inputClass}
              value={montoInteresFijo}
              onChange={(e) => setMontoInteresFijo(e.target.value)}
            />
          </div>
        )}
        <div>
          <label className={labelClass}>Número de cuotas *</label>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={120}
            step={1}
            className={inputClass}
            value={numeroCuotas}
            onChange={(e) => setNumeroCuotas(e.target.value)}
            required
          />
        </div>
        <div>
          <label className={labelClass}>Fecha de inicio *</label>
          <input
            type="date"
            className={inputClass}
            value={fechaInicio}
            onChange={(e) => setFechaInicio(e.target.value)}
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs ring-1 ring-slate-200 min-[420px]:grid-cols-3">
        <div>
          <p className="text-slate-500">Interés</p>
          <p className="mt-1 break-words font-semibold text-slate-900">{formatCOP(interesCents)}</p>
        </div>
        <div>
          <p className="text-slate-500">Total a cobrar</p>
          <p className="mt-1 break-words font-semibold text-slate-900">{formatCOP(totalCents)}</p>
        </div>
        <div>
          <p className="text-slate-500">Cuota aprox.</p>
          <p className="mt-1 break-words font-semibold text-slate-900">{formatCOP(cuotaAprox)}</p>
        </div>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className={`${btnSecundario} w-full sm:w-auto`} onClick={onCerrar}>
          Cancelar
        </button>
        <button type="submit" className={`${btnPrimario} w-full sm:w-auto`} disabled={guardando}>
          {guardando ? 'Creando…' : 'Crear crédito'}
        </button>
      </div>
    </form>
  );
}

const OPCIONES_ESTADO = [
  { valor: '', texto: 'Todos los estados' },
  { valor: 'PENDIENTE', texto: 'Pendiente' },
  { valor: 'PARCIAL', texto: 'Parcial' },
  { valor: 'EN_MORA', texto: 'En mora' },
  { valor: 'PAGADO', texto: 'Pagado' },
  { valor: 'CASTIGADO', texto: 'Castigado' },
];

export function CreditosPage() {
  const [estado, setEstado] = useState('');
  const [page, setPage] = useState(1);
  const [modalAbierto, setModalAbierto] = useState(false);

  const consulta = useQuery({
    queryKey: ['creditos', estado, page],
    queryFn: () =>
      apiRequest<ListaRespuesta<CreditoListado>>(
        `/creditos?page=${page}&pageSize=10${estado ? `&estado=${estado}` : ''}`,
      ),
  });

  const meta = consulta.data?.meta;
  const creditos = consulta.data?.data ?? [];

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-end min-[420px]:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Créditos</h1>
          <p className="mt-1 text-sm text-slate-500">Deudas con capital, interés adicional y cuotas</p>
        </div>
        <button
          type="button"
          className={`${btnPrimario} w-full min-[420px]:w-auto`}
          onClick={() => setModalAbierto(true)}
        >
          + Nuevo crédito
        </button>
      </header>

      <div className={`${cardPaddedClass} flex flex-col gap-2 min-[420px]:flex-row min-[420px]:items-center min-[420px]:gap-3`}>
        <label className="text-sm text-slate-600" htmlFor="filtro-estado">
          Estado:
        </label>
        <select
          id="filtro-estado"
          className={`${inputClass} w-full max-w-xs`}
          value={estado}
          onChange={(e) => {
            setEstado(e.target.value);
            setPage(1);
          }}
        >
          {OPCIONES_ESTADO.map((opcion) => (
            <option key={opcion.valor} value={opcion.valor}>
              {opcion.texto}
            </option>
          ))}
        </select>
      </div>

      <div className={`${cardClass} overflow-hidden`}>
        {consulta.isLoading ? (
          <p className="p-4 text-sm text-slate-500 sm:p-5">Cargando créditos…</p>
        ) : consulta.isError ? (
          <p className="p-4 text-sm text-red-600 sm:p-5">No se pudieron cargar los créditos.</p>
        ) : creditos.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500 sm:px-5">
            No hay créditos con ese filtro.
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {creditos.map((credito) => (
                <article key={credito.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/creditos/${credito.id}`}
                        className="text-sm font-semibold text-slate-900 underline-offset-2 hover:underline"
                      >
                        Crédito #{credito.id}
                      </Link>
                      <p className="mt-0.5 break-words text-sm text-slate-700">
                        {credito.cliente.nombre}
                      </p>
                      <p className="text-xs text-slate-500">
                        CC {credito.cliente.documento} · Inicio {formatFecha(credito.fechaInicio)}
                      </p>
                    </div>
                    <EstadoBadge estado={credito.estado} />
                  </div>

                  {credito.diasAtraso > 0 && (
                    <p className="text-xs font-semibold text-red-600">
                      {credito.diasAtraso} días de atraso
                    </p>
                  )}

                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                    <DatoCredito etiqueta="Capital" valor={formatCOP(credito.montoCapital)} />
                    <DatoCredito
                      etiqueta="Interés"
                      valor={formatCOP(credito.montoInteres)}
                      detalle={formatPorcentaje(credito.interesPorcentaje)}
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
                      tono="text-slate-900"
                    />
                  </dl>

                  <Link to={`/creditos/${credito.id}`} className={`${btnSecundario} w-full`}>
                    Ver detalle
                  </Link>
                </article>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Crédito</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3 text-right">Capital</th>
                    <th className="px-4 py-3 text-right">Interés</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Abonado</th>
                    <th className="px-4 py-3 text-right">Saldo</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {creditos.map((credito) => (
                    <tr key={credito.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">#{credito.id}</p>
                        <p className="text-xs text-slate-500">{formatFecha(credito.fechaInicio)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800">{credito.cliente.nombre}</p>
                        <p className="text-xs text-slate-500">CC {credito.cliente.documento}</p>
                      </td>
                      <td className="px-4 py-3 text-right">{formatCOP(credito.montoCapital)}</td>
                      <td className="px-4 py-3 text-right">
                        <p>{formatCOP(credito.montoInteres)}</p>
                        <p className="text-xs text-slate-500">
                          {formatPorcentaje(credito.interesPorcentaje)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-medium">{formatCOP(credito.montoTotal)}</td>
                      <td className="px-4 py-3 text-right text-emerald-700">{formatCOP(credito.abonado)}</td>
                      <td className="px-4 py-3 text-right font-semibold">{formatCOP(credito.saldo)}</td>
                      <td className="px-4 py-3">
                        <EstadoBadge estado={credito.estado} />
                        {credito.diasAtraso > 0 && (
                          <p className="mt-1 text-[11px] text-red-600">{credito.diasAtraso} días de atraso</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link to={`/creditos/${credito.id}`} className={btnPequeno}>
                          Ver detalle
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {meta && (
        <div className="flex flex-col gap-3 text-sm text-slate-600 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between">
          <span>
            Página {meta.page} de {Math.max(1, meta.totalPaginas)} · {meta.total} créditos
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
    </div>
  );
}
