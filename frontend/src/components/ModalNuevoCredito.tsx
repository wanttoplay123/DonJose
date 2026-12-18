import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../api/client';
import type { Cliente, ListaRespuesta } from '../api/types';
import { formatCOP, hoyISO, pesosACentavos } from '../lib/format';
import { btnPrimario, btnSecundario, inputClass, labelClass } from '../lib/ui';

export function ModalNuevoCredito({
  onCerrar,
  clienteInicialId,
}: {
  onCerrar: () => void;
  clienteInicialId?: number;
}) {
  const queryClient = useQueryClient();
  const [clienteId, setClienteId] = useState(clienteInicialId ? String(clienteInicialId) : '');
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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['creditos'] }),
        queryClient.invalidateQueries({ queryKey: ['resumen'] }),
        queryClient.invalidateQueries({ queryKey: ['linea-tiempo'] }),
        queryClient.invalidateQueries({ queryKey: ['ganancias-perdidas'] }),
        queryClient.invalidateQueries({ queryKey: ['clientes'] }),
        queryClient.invalidateQueries({ queryKey: ['estado-cuenta'] }),
      ]);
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
        <select
          className={inputClass}
          value={clienteId}
          onChange={(e) => setClienteId(e.target.value)}
          required
        >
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
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
          {error}
        </p>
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
