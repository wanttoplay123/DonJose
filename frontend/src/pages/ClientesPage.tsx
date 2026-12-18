import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiRequest, descargarArchivo } from '../api/client';
import type { Cliente, ListaRespuesta } from '../api/types';
import { IconDownload, IconPlus, IconSearch } from '../components/Icons';
import { Modal } from '../components/Modal';
import { FormularioCliente } from '../components/ModalCliente';
import { useAuth } from '../hooks/useAuth';
import { formatCOP, inicialesNombre } from '../lib/format';
import {
  btnAcento,
  btnPequeno,
  btnPrimario,
  btnSecundario,
  cardClass,
  cardPaddedClass,
  inputClass,
} from '../lib/ui';

export function ClientesPage() {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const [buscar, setBuscar] = useState('');
  const [page, setPage] = useState(1);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Cliente | null>(null);
  const [descargando, setDescargando] = useState('');
  const [errorAccion, setErrorAccion] = useState('');

  const consulta = useQuery({
    queryKey: ['clientes', buscar, page],
    queryFn: () =>
      apiRequest<ListaRespuesta<Cliente>>(
        `/clientes?buscar=${encodeURIComponent(buscar)}&page=${page}&pageSize=10`,
      ),
  });

  async function descargarEstadoCuenta(cliente: Cliente, formato: 'xlsx' | 'pdf') {
    setDescargando(`${cliente.id}-${formato}`);
    setErrorAccion('');
    try {
      await descargarArchivo(
        `/reportes/estado-cuenta/${cliente.id}?formato=${formato}`,
        `estado_cuenta_${cliente.documento}.${formato}`,
      );
    } catch (err) {
      setErrorAccion(err instanceof Error ? err.message : 'No se pudo descargar el estado de cuenta.');
    } finally {
      setDescargando('');
    }
  }

  async function desactivar(cliente: Cliente) {
    if (!window.confirm(`¿Desactivar al cliente ${cliente.nombre}? No se borra su historial.`)) return;
    setErrorAccion('');
    try {
      await apiRequest(`/clientes/${cliente.id}`, { method: 'DELETE' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['clientes'] }),
        queryClient.invalidateQueries({ queryKey: ['clientes-todos'] }),
        queryClient.invalidateQueries({ queryKey: ['estado-cuenta'] }),
        queryClient.invalidateQueries({ queryKey: ['resumen'] }),
        queryClient.invalidateQueries({ queryKey: ['linea-tiempo'] }),
      ]);
    } catch (err) {
      setErrorAccion(err instanceof Error ? err.message : 'No se pudo desactivar el cliente.');
    }
  }

  function abrirNuevo() {
    setEditando(null);
    setModalAbierto(true);
  }

  function abrirEditar(cliente: Cliente) {
    setEditando(cliente);
    setModalAbierto(true);
  }

  const meta = consulta.data?.meta;
  const clientes = consulta.data?.data ?? [];
  const pageSize = meta?.pageSize ?? 10;
  const numeroInicio = meta && meta.total > 0 ? (meta.page - 1) * meta.pageSize + 1 : 0;
  const numeroFin = meta ? Math.min(meta.page * meta.pageSize, meta.total) : 0;
  const totalActivosPagina = clientes.reduce((suma, cliente) => suma + (cliente.creditosActivos ?? 0), 0);
  const totalSaldoPagina = clientes.reduce((suma, cliente) => suma + (cliente.saldoPendiente ?? 0), 0);

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-end min-[420px]:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Clientes
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Directorio, saldo pendiente y estado de cuenta individual
          </p>
        </div>
        <button
          type="button"
          className={`${btnAcento} w-full min-[420px]:w-auto`}
          onClick={abrirNuevo}
        >
          <IconPlus className="h-4 w-4" />
          Nuevo cliente
        </button>
      </header>

      <div
        className={`${cardPaddedClass} flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-center`}
      >
        <div className="relative w-full max-w-md flex-1">
          <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className={`${inputClass} pl-10`}
            placeholder="Buscar por nombre, documento o teléfono…"
            value={buscar}
            onChange={(e) => {
              setBuscar(e.target.value);
              setPage(1);
            }}
          />
        </div>
        {buscar && (
          <button
            type="button"
            className={`${btnSecundario} w-full min-[420px]:w-auto`}
            onClick={() => {
              setBuscar('');
              setPage(1);
            }}
          >
            Limpiar
          </button>
        )}
        {meta && (
          <span className="ml-auto hidden rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 sm:inline-flex">
            {meta.total} registrado(s)
          </span>
        )}
      </div>

      {errorAccion && (
        <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">
          {errorAccion}
        </p>
      )}

      <div className={`${cardClass} overflow-hidden`}>
        {consulta.isLoading ? (
          <p className="p-4 text-sm text-slate-500 sm:p-5">Cargando clientes…</p>
        ) : consulta.isError ? (
          <p className="p-4 text-sm text-rose-600 sm:p-5">No se pudieron cargar los clientes.</p>
        ) : clientes.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-5">
            No se encontraron clientes.
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {clientes.map((cliente, idx) => {
                const numeroFila = (page - 1) * pageSize + idx + 1;
                const saldo = cliente.saldoPendiente ?? 0;
                const activos = cliente.creditosActivos ?? 0;
                return (
                  <article
                    key={cliente.id}
                    className={`space-y-3 border-l-4 p-4 ${
                      saldo > 0 ? 'border-l-amber-400' : 'border-l-emerald-500'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold tabular-nums text-white">
                          {numeroFila}
                        </span>
                        <span
                          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            saldo > 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {inicialesNombre(cliente.nombre)}
                        </span>
                        <div className="min-w-0">
                          <Link
                            to={`/clientes/${cliente.id}`}
                            className="block break-words font-bold text-slate-900 underline-offset-2 hover:underline"
                          >
                            {cliente.nombre}
                          </Link>
                          <p className="mt-0.5 text-xs text-slate-500">CC {cliente.documento}</p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${
                          activos > 0
                            ? 'bg-sky-50 text-sky-700 ring-sky-200'
                            : 'bg-slate-100 text-slate-600 ring-slate-200'
                        }`}
                      >
                        {activos} activo(s)
                      </span>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-slate-50/80 p-3">
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Saldo pendiente
                        </dt>
                        <dd
                          className={`mt-0.5 break-words text-base font-extrabold tabular-nums ${
                            saldo > 0 ? 'text-slate-900' : 'text-emerald-600'
                          }`}
                        >
                          {formatCOP(saldo)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Contacto
                        </dt>
                        <dd className="mt-0.5 break-words text-xs leading-relaxed text-slate-600">
                          {cliente.telefono || 'Sin teléfono'}
                          {cliente.direccion ? ` · ${cliente.direccion}` : ''}
                        </dd>
                      </div>
                    </dl>

                    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                      <Link
                        to={`/clientes/${cliente.id}`}
                        className={`${btnPrimario} w-full min-[420px]:col-span-2`}
                        title="Ver deudas del cliente y registrar abonos"
                      >
                        Ver cuenta / Abonar
                      </Link>
                      <button
                        type="button"
                        className={`${btnPequeno} w-full`}
                        disabled={descargando !== ''}
                        onClick={() => descargarEstadoCuenta(cliente, 'pdf')}
                      >
                        <IconDownload className="h-3.5 w-3.5" />
                        {descargando === `${cliente.id}-pdf` ? 'Descargando…' : 'Estado PDF'}
                      </button>
                      <button
                        type="button"
                        className={`${btnPequeno} w-full`}
                        disabled={descargando !== ''}
                        onClick={() => descargarEstadoCuenta(cliente, 'xlsx')}
                      >
                        <IconDownload className="h-3.5 w-3.5" />
                        {descargando === `${cliente.id}-xlsx` ? 'Descargando…' : 'Estado Excel'}
                      </button>
                      <button
                        type="button"
                        className={`${btnPequeno} w-full`}
                        onClick={() => abrirEditar(cliente)}
                      >
                        Editar
                      </button>
                      {usuario?.rol === 'ADMIN' && (
                        <button
                          type="button"
                          className={`${btnPequeno} w-full !text-rose-600 hover:!bg-rose-50`}
                          onClick={() => desactivar(cliente)}
                        >
                          Desactivar
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
              <div className="flex items-center justify-between gap-3 bg-slate-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Total página · {clientes.length} cliente(s) · {totalActivosPagina} activo(s)
                </p>
                <p className="shrink-0 text-base font-extrabold tabular-nums text-slate-900">
                  {formatCOP(totalSaldoPagina)}
                </p>
              </div>
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="w-12 px-4 py-3.5 text-center">#</th>
                    <th className="px-4 py-3.5">Cliente</th>
                    <th className="px-4 py-3.5">Contacto</th>
                    <th className="px-4 py-3.5 text-right">Créditos activos</th>
                    <th className="px-4 py-3.5 text-right">Saldo pendiente</th>
                    <th className="px-4 py-3.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clientes.map((cliente, idx) => {
                    const numeroFila = (page - 1) * pageSize + idx + 1;
                    const saldo = cliente.saldoPendiente ?? 0;
                    const activos = cliente.creditosActivos ?? 0;
                    return (
                      <tr key={cliente.id} className="transition hover:bg-indigo-50/25">
                        <td className="px-4 py-3.5 text-center text-xs font-bold tabular-nums text-slate-400">
                          {numeroFila}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <span
                              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                saldo > 0
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {inicialesNombre(cliente.nombre)}
                            </span>
                            <div>
                              <Link
                                to={`/clientes/${cliente.id}`}
                                className="font-bold text-slate-900 underline-offset-2 hover:underline"
                              >
                                {cliente.nombre}
                              </Link>
                              <p className="text-xs text-slate-500">CC {cliente.documento}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          <p className="font-medium text-slate-700">{cliente.telefono || '—'}</p>
                          <p className="text-slate-400">{cliente.direccion || ''}</p>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              activos > 0
                                ? 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {activos}
                          </span>
                        </td>
                        <td
                          className={`px-4 py-3.5 text-right font-bold tabular-nums ${
                            saldo > 0 ? 'text-slate-900' : 'text-emerald-600'
                          }`}
                        >
                          {formatCOP(saldo)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Link
                              to={`/clientes/${cliente.id}`}
                              className={`${btnPequeno} !border-slate-900 !bg-slate-900 !text-white hover:!bg-slate-800`}
                              title="Ver deudas del cliente y registrar abonos"
                            >
                              Ver cuenta / Abonar
                            </Link>
                            <button
                              type="button"
                              className={btnPequeno}
                              disabled={descargando !== ''}
                              onClick={() => descargarEstadoCuenta(cliente, 'pdf')}
                              title="Descargar estado de cuenta en PDF"
                            >
                              {descargando === `${cliente.id}-pdf` ? '…' : 'PDF'}
                            </button>
                            <button
                              type="button"
                              className={btnPequeno}
                              disabled={descargando !== ''}
                              onClick={() => descargarEstadoCuenta(cliente, 'xlsx')}
                              title="Descargar estado de cuenta en Excel"
                            >
                              {descargando === `${cliente.id}-xlsx` ? '…' : 'Excel'}
                            </button>
                            <button
                              type="button"
                              className={btnPequeno}
                              onClick={() => abrirEditar(cliente)}
                            >
                              Editar
                            </button>
                            {usuario?.rol === 'ADMIN' && (
                              <button
                                type="button"
                                className={`${btnPequeno} !text-rose-600 hover:!bg-rose-50`}
                                onClick={() => desactivar(cliente)}
                              >
                                Desactivar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900">
                  <tr>
                    <td className="px-4 py-3.5" colSpan={3}>
                      Total página · {clientes.length} cliente(s)
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">{totalActivosPagina}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      {formatCOP(totalSaldoPagina)}
                    </td>
                    <td className="px-4 py-3.5" />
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
        <Modal
          titulo={editando ? `Editar cliente · ${editando.nombre}` : 'Nuevo cliente'}
          onClose={() => setModalAbierto(false)}
        >
          <FormularioCliente cliente={editando} onCerrar={() => setModalAbierto(false)} />
        </Modal>
      )}
    </div>
  );
}
