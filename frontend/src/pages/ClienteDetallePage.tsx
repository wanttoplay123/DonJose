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

  async function descargar(formato: 'csv' | 'pdf') {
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
    <div className="space-y-6">
      <div>
        <Link to="/clientes" className="text-sm font-medium text-slate-500 hover:text-slate-800">
          ← Volver a clientes
        </Link>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{cliente.nombre}</h1>
          <p className="mt-1 text-sm text-slate-600">
            CC {cliente.documento}
            {cliente.telefono ? ` · Tel. ${cliente.telefono}` : ''}
          </p>
          {cliente.direccion && <p className="text-xs text-slate-500">{cliente.direccion}</p>}
          {cliente.notas && <p className="mt-1 text-xs text-slate-500">Notas: {cliente.notas}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btnPequeno}
            disabled={descargando !== ''}
            onClick={() => descargar('pdf')}
          >
            {descargando === 'pdf' ? 'Descargando…' : 'Estado de cuenta PDF'}
          </button>
          <button
            type="button"
            className={btnPequeno}
            disabled={descargando !== ''}
            onClick={() => descargar('csv')}
          >
            {descargando === 'csv' ? 'Descargando…' : 'Estado de cuenta CSV'}
          </button>
        </div>
      </header>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Capital</p>
          <p className="mt-1 text-lg font-bold">{formatCOP(t.capital)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Intereses</p>
          <p className="mt-1 text-lg font-bold">{formatCOP(t.intereses)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total</p>
          <p className="mt-1 text-lg font-bold">{formatCOP(t.total)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Abonado</p>
          <p className="mt-1 text-lg font-bold text-emerald-600">{formatCOP(t.abonado)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Saldo pendiente</p>
          <p className="mt-1 text-lg font-bold text-amber-600">{formatCOP(t.saldo)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ganancia realizada</p>
          <p className="mt-1 text-lg font-bold text-emerald-600">{formatCOP(t.gananciaRealizada)}</p>
        </div>
      </section>

      <section className={`${cardClass} overflow-x-auto p-0`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-700">Créditos del cliente ({data.creditos.length})</h2>
          <p className="text-xs text-slate-500">
            Para registrar un pago, use «Registrar abono» sobre el crédito que está pagando.
          </p>
        </div>
        {data.creditos.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">Este cliente no tiene créditos registrados.</p>
        ) : (
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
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
              {data.creditos.map((credito) => {
                const puedeAbonar =
                  credito.saldo > 0 && credito.estado !== 'PAGADO' && credito.estado !== 'CASTIGADO';
                return (
                  <tr key={credito.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <Link
                        to={`/creditos/${credito.id}`}
                        className="font-semibold text-slate-900 underline-offset-2 hover:underline"
                      >
                        #{credito.id}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {formatFecha(credito.fechaInicio)} · {credito.numeroCuotas} cuota(s)
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">{formatCOP(credito.montoCapital)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(credito.montoInteres)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(credito.montoTotal)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">{formatCOP(credito.abonado)}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatCOP(credito.saldo)}</td>
                    <td className="px-4 py-3">
                      <EstadoBadge estado={credito.estado} />
                      {credito.diasAtraso > 0 && (
                        <p className="mt-1 text-[11px] text-red-600">{credito.diasAtraso} días de atraso</p>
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
        )}
      </section>

      <section className={`${cardClass} overflow-x-auto p-0`}>
        <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700">
          Historial de abonos ({data.abonos.length})
        </h2>
        {data.abonos.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">Este cliente todavía no tiene abonos.</p>
        ) : (
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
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
              {data.abonos.map((abono) => (
                <tr key={abono.id} className="hover:bg-slate-50/60">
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
