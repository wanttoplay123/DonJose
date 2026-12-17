import { useQuery } from '@tanstack/react-query';
import { apiGet } from './api/client';

interface Health {
  status: string;
  service: string;
  version: string;
  timestamp: string;
}

const modulos = [
  { nombre: 'Dashboard', fase: 'Fase 4', activo: true },
  { nombre: 'Clientes', fase: 'Fase 1', activo: false },
  { nombre: 'Créditos', fase: 'Fase 2', activo: false },
  { nombre: 'Abonos', fase: 'Fase 3', activo: false },
  { nombre: 'Reportes', fase: 'Fase 4', activo: false },
];

const proximosPasos = [
  'Login con JWT y roles (ADMIN / COBRADOR)',
  'CRUD de clientes con búsqueda y paginación',
  'Validaciones con Zod y errores uniformes',
];

function App() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet<Health>('/health'),
    retry: 1,
    refetchInterval: 15000,
  });

  const conectado = health.data?.status === 'ok';

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="w-full shrink-0 bg-slate-900 text-slate-200 md:w-64">
        <div className="border-b border-slate-800 px-6 py-5">
          <p className="text-lg font-semibold tracking-tight text-white">Sistema de Abonos</p>
          <p className="mt-1 text-xs text-slate-400">Cartera y pagos · COP</p>
        </div>
        <nav className="flex flex-wrap gap-1 p-4 md:flex-col">
          {modulos.map((modulo) => (
            <div
              key={modulo.nombre}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${
                modulo.activo
                  ? 'bg-slate-800 font-medium text-white'
                  : 'text-slate-400'
              }`}
            >
              <span>{modulo.nombre}</span>
              <span className="rounded bg-slate-700/60 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-300">
                {modulo.fase}
              </span>
            </div>
          ))}
        </nav>
      </aside>

      <main className="flex-1 p-6 md:p-10">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Panel de control</h1>
            <p className="mt-1 text-sm text-slate-500">Estado del proyecto · Fase 0 (Setup)</p>
          </div>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
            Fase 0 · Setup
          </span>
        </header>

        <section className="mb-8 grid gap-6 lg:grid-cols-2">
          <article className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Conexión con la API
            </h2>
            {health.isLoading && (
              <p className="mt-4 text-sm text-slate-500">Verificando conexión…</p>
            )}
            {health.isError && (
              <div className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-200">
                <p className="font-semibold">API no disponible</p>
                <p className="mt-1">
                  Iniciá el backend con <code className="rounded bg-red-100 px-1">npm run dev</code> en{' '}
                  <code className="rounded bg-red-100 px-1">backend/</code>.
                </p>
              </div>
            )}
            {conectado && health.data && (
              <div className="mt-4 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  <span className="font-semibold text-emerald-700">API conectada</span>
                </div>
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <dt className="text-slate-500">Servicio</dt>
                  <dd className="font-mono text-slate-800">{health.data.service}</dd>
                  <dt className="text-slate-500">Versión</dt>
                  <dd className="font-mono text-slate-800">{health.data.version}</dd>
                  <dt className="text-slate-500">Última respuesta</dt>
                  <dd className="text-slate-800">
                    {new Date(health.data.timestamp).toLocaleTimeString('es-CO')}
                  </dd>
                </dl>
              </div>
            )}
          </article>

          <article className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Próximos pasos · Fase 1
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-700">
              {proximosPasos.map((paso) => (
                <li key={paso} className="flex items-start gap-2">
                  <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                  <span>{paso}</span>
                </li>
              ))}
            </ul>
          </article>
        </section>

        <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Base de datos · datos de ejemplo
          </h2>
          <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-slate-500">Usuarios</p>
              <p className="mt-1 font-mono text-xs text-slate-800">admin@abonos.co</p>
              <p className="font-mono text-xs text-slate-800">cobrador@abonos.co</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-slate-500">Clientes</p>
              <p className="mt-1 text-slate-800">María Gómez</p>
              <p className="text-slate-800">Carlos Pérez</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-slate-500">Créditos</p>
              <p className="mt-1 text-slate-800">2 activos con interés</p>
              <p className="text-xs text-slate-500">20% y 15%</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-slate-500">Abonos</p>
              <p className="mt-1 text-slate-800">3 registrados</p>
              <p className="text-xs text-slate-500">SQLite · Prisma</p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
