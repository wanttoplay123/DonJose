import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import type { Cliente, CreditoListado, ListaRespuesta } from '../api/types';
import { EstadoBadge } from '../components/EstadoBadge';
import { Modal } from '../components/Modal';
import { formatCOP, formatFecha, formatPorcentaje, hoyISO, pesosACentavos } from '../lib/format';
import { btnPequeno, btnPrimario, btnSecundario, cardClass, inputClass, labelClass } from '../lib/ui';

function ModalNuevoCredito({ onCerrar }: { onCerrar: () => void }) {
  const queryClient = useQueryClient();
  const [clienteId, setClienteId] = useState('');
  const [montoCapital, setMontoCapital] = useState('1000000');
  const [interesPorcentaje, setInteresPorcentaje] = useState('20');
  const [numeroCuotas, setNumeroCuotas] = useState('4');
  const [fechaInicio, setFechaInicio] = useState(hoyISO());
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const clientes = useQuery({
    queryKey: ['clientes-todos'],
    queryFn: () => apiRequest<ListaRespuesta<Cliente>>('/clientes?pageSize=100'),
  });

  const capitalCents = pesosACentavos(Number(montoCapital) || 0);
  const pct = Number(interesPorcentaje) || 0;
  const interesCents = Math.round(Math.round((capitalCents * pct) / 100) / 100) * 100;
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
          interesPorcentaje: pct,
          numeroCuotas: cuotasNum,
          fechaInicio: new Date(`${fechaInicio}T12:00:00`).toISOString(),
        },
      });
      await queryClient.invalidateQueries({ queryKey: ['creditos'] });
      await queryClient.invalidateQueries({ queryKey: ['resumen'] });
      await queryClient.invalidateQueries({ queryKey: ['clientes'] });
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
            min={1}
            step={1000}
            className={inputClass}
            value={montoCapital}
            onChange={(e) => setMontoCapital(e.target.value)}
            required
          />
        </div>
        <div>
          <label className={labelClass}>Interés adicional (%)</label>
          <input
            type="number"
            min={0}
            step={0.01}
            className={inputClass}
            value={interesPorcentaje}
            onChange={(e) => setInteresPorcentaje(e.target.value)}
          />
        </div>
        <div>
          <label className={labelClass}>Número de cuotas *</label>
          <input
            type="number"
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

      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs ring-1 ring-slate-200">
        <div>
          <p className="text-slate-500">Interés</p>
          <p className="mt-1 font-semibold text-slate-900">{formatCOP(interesCents)}</p>
        </div>
        <div>
          <p className="text-slate-500">Total a cobrar</p>
          <p className="mt-1 font-semibold text-slate-900">{formatCOP(totalCents)}</p>
        </div>
        <div>
          <p className="text-slate-500">Cuota aprox.</p>
          <p className="mt-1 font-semibold text-slate-900">{formatCOP(cuotaAprox)}</p>
        </div>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" className={btnSecundario} onClick={onCerrar}>
          Cancelar
        </button>
        <button type="submit" className={btnPrimario} disabled={guardando}>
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

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Créditos</h1>
          <p className="mt-1 text-sm text-slate-500">Deudas con capital, interés adicional y cuotas</p>
        </div>
        <button type="button" className={btnPrimario} onClick={() => setModalAbierto(true)}>
          + Nuevo crédito
        </button>
      </header>

      <div className={`${cardClass} flex flex-wrap items-center gap-3`}>
        <label className="text-sm text-slate-600" htmlFor="filtro-estado">
          Estado:
        </label>
        <select
          id="filtro-estado"
          className={`${inputClass} max-w-xs`}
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

      <div className={`${cardClass} overflow-x-auto p-0`}>
        {consulta.isLoading ? (
          <p className="p-5 text-sm text-slate-500">Cargando créditos…</p>
        ) : consulta.isError ? (
          <p className="p-5 text-sm text-red-600">No se pudieron cargar los créditos.</p>
        ) : (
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
              {(consulta.data?.data ?? []).map((credito) => (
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
                    <p className="text-xs text-slate-500">{formatPorcentaje(credito.interesPorcentaje)}</p>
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
              {consulta.data && consulta.data.data.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-slate-500">
                    No hay créditos con ese filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {meta && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
          <span>
            Página {meta.page} de {Math.max(1, meta.totalPaginas)} · {meta.total} créditos
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className={btnSecundario}
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Anterior
            </button>
            <button
              type="button"
              className={btnSecundario}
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
