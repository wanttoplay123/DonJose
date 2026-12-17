import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { apiRequest, descargarArchivo } from '../api/client';
import type { CreditoDetalle, MetodoPago } from '../api/types';
import { EstadoBadge } from '../components/EstadoBadge';
import { Modal } from '../components/Modal';
import { useAuth } from '../hooks/useAuth';
import {
  ETIQUETAS_METODO,
  formatCOP,
  formatFecha,
  formatFechaHora,
  formatPorcentaje,
  hoyISO,
  pesosACentavos,
} from '../lib/format';
import { btnPequeno, btnPrimario, btnSecundario, cardClass, inputClass, labelClass } from '../lib/ui';

function ModalAbono({ credito, onCerrar }: { credito: CreditoDetalle; onCerrar: () => void }) {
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
      await queryClient.invalidateQueries({ queryKey: ['ganancias-perdidas'] });
      await queryClient.invalidateQueries({ queryKey: ['abonos-reporte'] });
      await queryClient.invalidateQueries({ queryKey: ['clientes'] });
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
          Saldo pendiente: <span className="font-semibold text-slate-900">{formatCOP(saldo)}</span>
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Monto del abono (COP) *</label>
          <input
            type="number"
            min={1}
            step={1000}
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
              className={btnPequeno}
              onClick={() => setMonto(String(Math.round(saldo / 100)))}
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
        <p className="text-sm text-slate-600">
          Nuevo saldo: <span className="font-semibold text-slate-900">{formatCOP(nuevoSaldo)}</span>
          {nuevoSaldo === 0 && <span className="ml-2 font-semibold text-emerald-600">· Crédito pagado</span>}
        </p>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" className={btnSecundario} onClick={onCerrar}>
          Cancelar
        </button>
        <button type="submit" className={btnPrimario} disabled={guardando}>
          {guardando ? 'Registrando…' : 'Registrar abono'}
        </button>
      </div>
    </form>
  );
}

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
      await queryClient.invalidateQueries({ queryKey: ['credito', id] });
      await queryClient.invalidateQueries({ queryKey: ['creditos'] });
      await queryClient.invalidateQueries({ queryKey: ['resumen'] });
      await queryClient.invalidateQueries({ queryKey: ['ganancias-perdidas'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo castigar el crédito.');
    }
  }

  async function descargarEstadoCuenta(formato: 'csv' | 'pdf') {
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
  const progreso = Math.min(100, Math.round(r.porcentajeCobrado * 100));

  return (
    <div className="space-y-6">
      <div>
        <Link to="/creditos" className="text-sm font-medium text-slate-500 hover:text-slate-800">
          ← Volver a créditos
        </Link>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Crédito #{c.id}</h1>
            <EstadoBadge estado={c.estado} />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {c.cliente.nombre} · CC {c.cliente.documento}
            {c.cliente.telefono ? ` · Tel. ${c.cliente.telefono}` : ''}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Inicio {formatFecha(c.fechaInicio)} · {c.numeroCuotas} cuota(s) · Registrado por {c.creadoPor.nombre}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {puedeAbonar && (
            <button type="button" className={btnPrimario} onClick={() => setModalAbierto(true)}>
              + Registrar abono
            </button>
          )}
          {c.estado !== 'PAGADO' && c.estado !== 'CASTIGADO' && (
            <button
              type="button"
              className={btnPequeno}
              disabled={descargando !== ''}
              onClick={() => descargarEstadoCuenta('pdf')}
            >
              {descargando === 'pdf' ? '…' : 'Estado de cuenta PDF'}
            </button>
          )}
          {usuario?.rol === 'ADMIN' && puedeAbonar && (
            <button
              type="button"
              className={`${btnPequeno} !text-red-600 hover:!bg-red-50`}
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

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Capital</p>
          <p className="mt-1 text-lg font-bold">{formatCOP(c.montoCapital)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Interés</p>
          <p className="mt-1 text-lg font-bold">{formatCOP(c.montoInteres)}</p>
          <p className="text-xs text-slate-500">{formatPorcentaje(c.interesPorcentaje)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total</p>
          <p className="mt-1 text-lg font-bold">{formatCOP(c.montoTotal)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Abonado</p>
          <p className="mt-1 text-lg font-bold text-emerald-600">{formatCOP(r.abonado)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Saldo</p>
          <p className="mt-1 text-lg font-bold text-amber-600">{formatCOP(r.saldo)}</p>
        </div>
      </section>

      <section className={`${cardClass}`}>
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-slate-700">Progreso de pago</span>
          <span className="font-semibold text-slate-900">{progreso}%</span>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progreso}%` }} />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">Ganancia realizada</p>
            <p className="font-semibold text-emerald-600">{formatCOP(r.gananciaRealizada)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Ganancia pendiente</p>
            <p className="font-semibold text-blue-600">{formatCOP(r.gananciaPendiente)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Pérdida realizada</p>
            <p className="font-semibold text-red-600">{formatCOP(r.perdidaRealizada)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Pérdida potencial</p>
            <p className="font-semibold text-amber-600">{formatCOP(r.perdidaPotencial)}</p>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <article className={`${cardClass} overflow-x-auto p-0`}>
          <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700">
            Cuotas ({c.cuotas.length})
          </h2>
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
        </article>

        <article className={`${cardClass} overflow-x-auto p-0`}>
          <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700">
            Abonos ({c.abonos.length})
          </h2>
          {c.abonos.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">Todavía no hay abonos registrados.</p>
          ) : (
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2">Fecha</th>
                  <th className="px-4 py-2 text-right">Monto</th>
                  <th className="px-4 py-2">Método</th>
                  <th className="px-4 py-2">Registró</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {c.abonos.map((abono) => (
                  <tr key={abono.id}>
                    <td className="px-4 py-2">
                      <p>{formatFecha(abono.fecha)}</p>
                      {abono.referencia && <p className="text-xs text-slate-500">Ref: {abono.referencia}</p>}
                    </td>
                    <td className="px-4 py-2 text-right font-medium">{formatCOP(abono.monto)}</td>
                    <td className="px-4 py-2">{ETIQUETAS_METODO[abono.metodoPago] ?? abono.metodoPago}</td>
                    <td className="px-4 py-2 text-xs text-slate-600">
                      <p>{abono.registradoPor.nombre}</p>
                      {abono.creadoEn && <p className="text-slate-400">{formatFechaHora(abono.creadoEn)}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
