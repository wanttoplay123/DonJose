import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiRequest, descargarArchivo } from '../api/client';
import type { Cliente, ListaRespuesta } from '../api/types';
import { Modal } from '../components/Modal';
import { useAuth } from '../hooks/useAuth';
import { formatCOP } from '../lib/format';
import {
  btnPequeno,
  btnPrimario,
  btnSecundario,
  cardClass,
  cardPaddedClass,
  inputClass,
  labelClass,
} from '../lib/ui';

function FormularioCliente({ cliente, onCerrar }: { cliente: Cliente | null; onCerrar: () => void }) {
  const queryClient = useQueryClient();
  const [nombre, setNombre] = useState(cliente?.nombre ?? '');
  const [documento, setDocumento] = useState(cliente?.documento ?? '');
  const [telefono, setTelefono] = useState(cliente?.telefono ?? '');
  const [direccion, setDireccion] = useState(cliente?.direccion ?? '');
  const [notas, setNotas] = useState(cliente?.notas ?? '');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    setError('');
    setGuardando(true);
    try {
      const body = { nombre, documento, telefono, direccion, notas };
      if (cliente) {
        await apiRequest(`/clientes/${cliente.id}`, { method: 'PUT', body });
      } else {
        await apiRequest('/clientes', { method: 'POST', body });
      }
      await queryClient.invalidateQueries({ queryKey: ['clientes'] });
      await queryClient.invalidateQueries({ queryKey: ['clientes-todos'] });
      await queryClient.invalidateQueries({ queryKey: ['creditos'] });
      await queryClient.invalidateQueries({ queryKey: ['estado-cuenta'] });
      await queryClient.invalidateQueries({ queryKey: ['resumen'] });
      onCerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el cliente.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Nombre completo *</label>
          <input className={inputClass} value={nombre} onChange={(e) => setNombre(e.target.value)} required minLength={2} />
        </div>
        <div>
          <label className={labelClass}>Documento (cédula) *</label>
          <input className={inputClass} value={documento} onChange={(e) => setDocumento(e.target.value)} required minLength={3} />
        </div>
        <div>
          <label className={labelClass}>Teléfono</label>
          <input
            type="tel"
            inputMode="tel"
            className={inputClass}
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
          />
        </div>
        <div>
          <label className={labelClass}>Dirección</label>
          <input className={inputClass} value={direccion} onChange={(e) => setDireccion(e.target.value)} />
        </div>
      </div>
      <div>
        <label className={labelClass}>Notas</label>
        <textarea className={inputClass} rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} />
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className={`${btnSecundario} w-full sm:w-auto`} onClick={onCerrar}>
          Cancelar
        </button>
        <button type="submit" className={`${btnPrimario} w-full sm:w-auto`} disabled={guardando}>
          {guardando ? 'Guardando…' : cliente ? 'Guardar cambios' : 'Crear cliente'}
        </button>
      </div>
    </form>
  );
}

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

  async function descargarEstadoCuenta(cliente: Cliente, formato: 'csv' | 'pdf') {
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
      await queryClient.invalidateQueries({ queryKey: ['clientes'] });
      await queryClient.invalidateQueries({ queryKey: ['clientes-todos'] });
      await queryClient.invalidateQueries({ queryKey: ['estado-cuenta'] });
      await queryClient.invalidateQueries({ queryKey: ['resumen'] });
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

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-end min-[420px]:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Clientes</h1>
          <p className="mt-1 text-sm text-slate-500">Registro y estado de cuenta de clientes</p>
        </div>
        <button
          type="button"
          className={`${btnPrimario} w-full min-[420px]:w-auto`}
          onClick={abrirNuevo}
        >
          + Nuevo cliente
        </button>
      </header>

      <div className={`${cardPaddedClass} flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-center`}>
        <input
          className={`${inputClass} w-full max-w-md flex-1`}
          placeholder="Buscar por nombre, documento o teléfono…"
          value={buscar}
          onChange={(e) => {
            setBuscar(e.target.value);
            setPage(1);
          }}
        />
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
      </div>

      {errorAccion && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{errorAccion}</p>
      )}

      <div className={`${cardClass} overflow-hidden`}>
        {consulta.isLoading ? (
          <p className="p-4 text-sm text-slate-500 sm:p-5">Cargando clientes…</p>
        ) : consulta.isError ? (
          <p className="p-4 text-sm text-red-600 sm:p-5">No se pudieron cargar los clientes.</p>
        ) : clientes.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500 sm:px-5">
            No se encontraron clientes.
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {clientes.map((cliente) => (
                <article key={cliente.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`/clientes/${cliente.id}`}
                        className="block break-words font-semibold text-slate-900 underline-offset-2 hover:underline"
                      >
                        {cliente.nombre}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">CC {cliente.documento}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                      {cliente.creditosActivos ?? 0} activo(s)
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Saldo pendiente
                      </dt>
                      <dd className="mt-0.5 break-words text-base font-bold tabular-nums text-slate-900">
                        {formatCOP(cliente.saldoPendiente ?? 0)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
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
                      title="Descargar estado de cuenta en PDF"
                    >
                      {descargando === `${cliente.id}-pdf` ? 'Descargando…' : 'Estado PDF'}
                    </button>
                    <button
                      type="button"
                      className={`${btnPequeno} w-full`}
                      disabled={descargando !== ''}
                      onClick={() => descargarEstadoCuenta(cliente, 'csv')}
                      title="Descargar estado de cuenta en CSV"
                    >
                      {descargando === `${cliente.id}-csv` ? 'Descargando…' : 'Estado CSV'}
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
                        className={`${btnPequeno} w-full !text-red-600 hover:!bg-red-50`}
                        onClick={() => desactivar(cliente)}
                      >
                        Desactivar
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Contacto</th>
                    <th className="px-4 py-3 text-right">Créditos activos</th>
                    <th className="px-4 py-3 text-right">Saldo pendiente</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clientes.map((cliente) => (
                    <tr key={cliente.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <Link
                          to={`/clientes/${cliente.id}`}
                          className="font-medium text-slate-900 underline-offset-2 hover:underline"
                        >
                          {cliente.nombre}
                        </Link>
                        <p className="text-xs text-slate-500">CC {cliente.documento}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p>{cliente.telefono || '—'}</p>
                        <p className="text-slate-400">{cliente.direccion || ''}</p>
                      </td>
                      <td className="px-4 py-3 text-right">{cliente.creditosActivos ?? 0}</td>
                      <td className="px-4 py-3 text-right font-medium">
                        {formatCOP(cliente.saldoPendiente ?? 0)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Link
                            to={`/clientes/${cliente.id}`}
                            className={`${btnPequeno} border-slate-900 !bg-slate-900 !text-white hover:!bg-slate-800`}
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
                            {descargando === `${cliente.id}-pdf` ? '…' : 'Estado PDF'}
                          </button>
                          <button
                            type="button"
                            className={btnPequeno}
                            disabled={descargando !== ''}
                            onClick={() => descargarEstadoCuenta(cliente, 'csv')}
                            title="Descargar estado de cuenta en CSV"
                          >
                            {descargando === `${cliente.id}-csv` ? '…' : 'CSV'}
                          </button>
                          <button type="button" className={btnPequeno} onClick={() => abrirEditar(cliente)}>
                            Editar
                          </button>
                          {usuario?.rol === 'ADMIN' && (
                            <button
                              type="button"
                              className={`${btnPequeno} !text-red-600 hover:!bg-red-50`}
                              onClick={() => desactivar(cliente)}
                            >
                              Desactivar
                            </button>
                          )}
                        </div>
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
            Página {meta.page} de {Math.max(1, meta.totalPaginas)} · {meta.total} clientes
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
