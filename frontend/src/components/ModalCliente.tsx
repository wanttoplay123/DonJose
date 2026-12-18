import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../api/client';
import type { Cliente } from '../api/types';
import { btnPrimario, btnSecundario, inputClass, labelClass } from '../lib/ui';

export function FormularioCliente({
  cliente,
  onCerrar,
}: {
  cliente: Cliente | null;
  onCerrar: () => void;
}) {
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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['clientes'] }),
        queryClient.invalidateQueries({ queryKey: ['clientes-todos'] }),
        queryClient.invalidateQueries({ queryKey: ['creditos'] }),
        queryClient.invalidateQueries({ queryKey: ['estado-cuenta'] }),
        queryClient.invalidateQueries({ queryKey: ['resumen'] }),
        queryClient.invalidateQueries({ queryKey: ['linea-tiempo'] }),
      ]);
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
          <input
            className={inputClass}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required
            minLength={2}
          />
        </div>
        <div>
          <label className={labelClass}>Documento (cédula) *</label>
          <input
            className={inputClass}
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            required
            minLength={3}
          />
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
          <input
            className={inputClass}
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
          />
        </div>
      </div>
      <div>
        <label className={labelClass}>Notas</label>
        <textarea
          className={inputClass}
          rows={2}
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
        />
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
          {guardando ? 'Guardando…' : cliente ? 'Guardar cambios' : 'Crear cliente'}
        </button>
      </div>
    </form>
  );
}
