import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const enlaces = [
  { a: '/', nombre: 'Dashboard' },
  { a: '/clientes', nombre: 'Clientes' },
  { a: '/creditos', nombre: 'Créditos' },
  { a: '/abonos', nombre: 'Abonos' },
  { a: '/reportes', nombre: 'Reportes' },
];

export function Layout() {
  const { usuario, logout } = useAuth();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="w-full shrink-0 bg-slate-900 text-slate-200 md:w-60">
        <div className="border-b border-slate-800 px-6 py-5">
          <p className="text-lg font-semibold tracking-tight text-white">Sistema de Abonos</p>
          <p className="mt-1 text-xs text-slate-400">Cartera y pagos · COP</p>
        </div>
        <nav className="flex flex-wrap gap-1 p-3 md:flex-col">
          {enlaces.map((enlace) => (
            <NavLink
              key={enlace.a}
              to={enlace.a}
              end={enlace.a === '/'}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm transition ${
                  isActive
                    ? 'bg-slate-800 font-semibold text-white'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`
              }
            >
              {enlace.nombre}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden border-t border-slate-800 p-4 md:block">
          <p className="text-sm font-medium text-white">{usuario?.nombre}</p>
          <p className="text-xs text-slate-400">
            {usuario?.email} · {usuario?.rol === 'ADMIN' ? 'Administrador' : 'Cobrador'}
          </p>
          <button
            type="button"
            onClick={logout}
            className="mt-3 w-full rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
        <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 md:hidden">
          <span>
            {usuario?.nombre} · {usuario?.rol === 'ADMIN' ? 'Administrador' : 'Cobrador'}
          </span>
          <button type="button" onClick={logout} className="font-semibold text-slate-700 underline">
            Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}
