import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../api/client';
import type { CreditoDetalle, LineaTiempoRespuesta } from '../api/types';
import { formatCOP } from '../lib/format';
import { labelClass, inputClass } from '../lib/ui';
import { ModalAbono } from './ModalAbono';

export function ModalAbonoRapido({ onCerrar }: { onCerrar: () => void }) {
  const [creditoIdSeleccionado, setCreditoIdSeleccionado] = useState<string>('');
  const [creditoDetalle, setCreditoDetalle] = useState<CreditoDetalle | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const consulta = useQuery({
    queryKey: ['linea-tiempo'],
    queryFn: async () => {
      const resp = await apiRequest<{ data: LineaTiempoRespuesta }>('/reportes/linea-tiempo');
      return resp.data;
    },
  });

  const activos = (consulta.data?.items ?? []).filter(
    (item) => item.saldo > 0 && item.estado !== 'PAGADO' && item.estado !== 'CASTIGADO',
  );

  useEffect(() => {
    if (!creditoIdSeleccionado && activos.length > 0) {
      setCreditoIdSeleccionado(String(activos[0].creditoId));
    }
  }, [activos, creditoIdSeleccionado]);

  useEffect(() => {
    let cancelado = false;
    async function cargar() {
      if (!creditoIdSeleccionado) {
        setCreditoDetalle(null);
        return;
      }
      setCargando(true);
      setError('');
      try {
        const resp = await apiRequest<{ data: CreditoDetalle }>(
          `/creditos/${creditoIdSeleccionado}`,
        );
        if (!cancelado) setCreditoDetalle(resp.data);
      } catch (err) {
        if (!cancelado) {
          setError(err instanceof Error ? err.message : 'No se pudo cargar el crédito.');
        }
      } finally {
        if (!cancelado) setCargando(false);
      }
    }
    cargar();
    return () => {
      cancelado = true;
    };
  }, [creditoIdSeleccionado]);

  if (consulta.isLoading) {
    return <p className="text-sm text-slate-500">Cargando créditos activos…</p>;
  }

  if (activos.length === 0) {
    return (
      <div className="rounded-xl bg-emerald-50 p-4 text-center text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">
        No hay créditos activos con saldo pendiente para abonar.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <label className={labelClass} htmlFor="credito-rapido">
          Selecciona cliente / crédito
        </label>
        <select
          id="credito-rapido"
          className={inputClass}
          value={creditoIdSeleccionado}
          onChange={(e) => setCreditoIdSeleccionado(e.target.value)}
        >
          {activos.map((item) => (
            <option key={item.creditoId} value={item.creditoId}>
              {item.clienteNombre} · Crédito #{item.creditoId} · Saldo {formatCOP(item.saldo)}
              {item.estado === 'EN_MORA' ? ' (En mora)' : ''}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">
          {error}
        </p>
      )}

      {cargando ? (
        <p className="text-sm text-slate-500">Cargando detalle del crédito…</p>
      ) : (
        creditoDetalle && <ModalAbono credito={creditoDetalle} onCerrar={onCerrar} />
      )}
    </div>
  );
}
