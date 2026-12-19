import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../api/client';
import type { CreditoDetalle, MetodoPago } from '../api/types';
import { formatCOP, hoyISO, pesosACentavos } from '../lib/format';
import { btnPequeno, btnPrimario, btnSecundario, inputClass, labelClass } from '../lib/ui';

export function ModalAbono({ credito, onCerrar }: { credito: CreditoDetalle; onCerrar: () => void }) {
  const queryClient = useQueryClient();
  const [monto, setMonto] = useState('');
  const [fecha, setFecha] = useState(hoyISO());
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('EFECTIVO');
  const [referencia, setReferencia] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const saldo = credito.resumen.saldo;
  const montoCents = pesosACentavos(Number(monto) || 0);
  const nuevoSaldo = saldo - montoCents;

  // Proyección: el interés se reconoce en proporción al total pagado.
  const interesReconocidoNuevo =
    credito.montoTotal > 0
      ? Math.min(
          credito.montoInteres,
          Math.round(
            credito.montoInteres *
              Math.min(1, (credito.resumen.abonado + Math.max(0, montoCents)) / credito.montoTotal),
          ),
        )
      : credito.resumen.gananciaRealizada;
  const interesEsteAbono = Math.max(0, interesReconocidoNuevo - credito.resumen.gananciaRealizada);

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    setError('');
    if (montoCents <= 0) {
      setError('El monto del abono debe ser mayor que cero.');
      return;
    }
    if (montoCents > saldo) {
      setError(`El abono supera el saldo pendiente (${formatCOP(saldo)}).`);
      return;
    }
    setGuardando(true);
    try {
      await apiRequest(`/creditos/${credito.id}/abonos`, {
        method: 'POST',
        body: {
          monto: montoCents,
          fecha: new Date(`${fecha}T12:00:00`).toISOString(),
          metodoPago,
          referencia,
          nota,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ['credito', String(credito.id)] });
      await queryClient.invalidateQueries({ queryKey: ['creditos'] });
      await queryClient.invalidateQueries({ queryKey: ['resumen'] });
      await queryClient.invalidateQueries({ queryKey: ['linea-tiempo'] });
      await queryClient.invalidateQueries({ queryKey: ['ganancias-perdidas'] });
      await queryClient.invalidateQueries({ queryKey: ['abonos-reporte'] });
      await queryClient.invalidateQueries({ queryKey: ['clientes'] });
      await queryClient.invalidateQueries({ queryKey: ['estado-cuenta', String(credito.cliente.id)] });
      onCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el abono.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <div className="rounded-xl bg-slate-50 p-3 text-sm ring-1 ring-slate-200">
        <p className="text-slate-600">
          Cliente: <span className="font-semibold text-slate-900">{credito.cliente.nombre}</span> · Crédito #
          {credito.id}
        </p>
        <p className="mt-1 text-slate-600">
          Saldo pendiente: <span className="font-semibold text-slate-900">{formatCOP(saldo)}</span>
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Monto del abono (COP) *</label>
          <input
            type="number"
            min={1}
            step="any"
            className={inputClass}
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            placeholder="Ej: 300000"
            required
            autoFocus
          />
          <div className="mt-1 flex flex-wrap gap-1.5">
            <button
              type="button"
              className={`${btnPequeno} w-full sm:w-auto`}
              onClick={() => setMonto(String(saldo / 100))}
            >
              Pagar todo el saldo
            </button>
          </div>
        </div>
        <div>
          <label className={labelClass}>Fecha del pago *</label>
          <input
            type="date"
            className={inputClass}
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            required
          />
        </div>
        <div>
          <label className={labelClass}>Método de pago</label>
          <select
            className={inputClass}
            value={metodoPago}
            onChange={(e) => setMetodoPago(e.target.value as MetodoPago)}
          >
            <option value="EFECTIVO">Efectivo</option>
            <option value="TRANSFERENCIA">Transferencia</option>
            <option value="TARJETA">Tarjeta</option>
            <option value="OTRO">Otro</option>
          </select>
        </div>
        <div>
          <label className={labelClass}>Referencia / comprobante</label>
          <input className={inputClass} value={referencia} onChange={(e) => setReferencia(e.target.value)} />
        </div>
      </div>
      <div>
        <label className={labelClass}>Nota</label>
        <input className={inputClass} value={nota} onChange={(e) => setNota(e.target.value)} />
      </div>

      {montoCents > 0 && montoCents <= saldo && (
        <div className="space-y-1 text-sm text-slate-600">
          <p>
            Nuevo saldo: <span className="font-semibold text-slate-900">{formatCOP(nuevoSaldo)}</span>
            {nuevoSaldo === 0 && <span className="ml-2 font-semibold text-emerald-600">· Crédito pagado</span>}
          </p>
          <p>
            Este abono reconoce{' '}
            <span className="font-semibold text-emerald-600">{formatCOP(interesEsteAbono)}</span> de interés ·
            Ganancia acumulada quedaría en{' '}
            <span className="font-semibold text-slate-900">{formatCOP(interesReconocidoNuevo)}</span>
            {credito.montoInteres > 0 && (
              <span className="text-slate-500">
                {' '}
                (de {formatCOP(credito.montoInteres)} totales)
              </span>
            )}
          </p>
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className={`${btnSecundario} w-full sm:w-auto`} onClick={onCerrar}>
          Cancelar
        </button>
        <button type="submit" className={`${btnPrimario} w-full sm:w-auto`} disabled={guardando}>
          {guardando ? 'Registrando…' : 'Registrar abono'}
        </button>
      </div>
    </form>
  );
}
