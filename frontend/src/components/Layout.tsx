import type { ComponentType, SVGProps } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { inicialesNombre } from '../lib/format';
import {
  IconBanknote,
  IconCalendar,
  IconChart,
  IconCreditCard,
  IconDashboard,
  IconLogOut,
  IconShield,
  IconUsers,
} from './Icons';

interface EnlaceNav {
  a: string;
  nombre: string;
  movil: string;
  Icono: ComponentType<SVGProps<SVGSVGElement>>;
}

const enlaces: EnlaceNav[] = [
  { a: '/', nombre: 'Dashboard', movil: 'Inicio', Icono: IconDashboard },
  { a: '/calendario', nombre: 'Agenda / Línea', movil: 'Agenda', Icono: IconCalendar },
  { a: '/clientes', nombre: 'Clientes', movil: 'Clientes', Icono: IconUsers },
  { a: '/creditos', nombre: 'Créditos', movil: 'Créditos', Icono: IconCreditCard },
  { a: '/abonos', nombre: 'Abonos', movil: 'Abonos', Icono: IconBanknote },
  { a: '/reportes', nombre: 'Reportes', movil: 'Reportes', Icono: IconChart },
];

export function Layout() {
  const { usuario, logout } = useAuth();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Barra superior compacta en móvil */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 py-2.5 backdrop-blur md:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-slate-900 text-white shadow-sm">
            <IconShield className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold tracking-tight text-slate-900">
              Sistema de Abonos
            </p>
            <p className="truncate text-[11px] font-medium text-slate-500">
              {usuario?.nombre} · {usuario?.rol === 'ADMIN' ? 'Admin' : 'Cobrador'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <IconLogOut className="h-4 w-4 text-slate-500" />
          Salir
        </button>
      </header>

      {/* Sidebar elegante en Desktop/Tablet */}
      <aside className="hidden w-64 shrink-0 bg-slate-950 text-slate-200 md:sticky md:top-0 md:flex md:h-screen md:flex-col">
        <div className="border-b border-white/10 px-5 py-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 text-white shadow-md shadow-indigo-500/20">
              <IconShield className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold tracking-tight text-white">
                Sistema de Abonos
              </p>
              <p className="text-[11px] font-medium text-slate-400">Cartera y cobros · COP</p>
            </div>
          </div>
        </div>

        <div className="px-3 pt-4 pb-2">
          <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
            Menú principal
          </p>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-3">
          {enlaces.map(({ a, nombre, Icono }) => (
            <NavLink
              key={a}
              to={a}
              end={a === '/'}
              className={({ isActive }) =>
                `group flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-600 font-semibold text-white shadow-sm shadow-indigo-600/30'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icono
                    className={`h-4 w-4 shrink-0 transition ${
                      isActive ? 'text-white' : 'text-slate-400 group-hover:text-white'
                    }`}
                  />
                  <span className="truncate">{nombre}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto border-t border-white/10 p-4">
          <div className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300 ring-1 ring-indigo-400/30">
              {inicialesNombre(usuario?.nombre ?? 'U')}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{usuario?.nombre}</p>
              <p className="truncate text-[11px] text-slate-400">
                {usuario?.rol === 'ADMIN' ? 'Administrador' : 'Cobrador'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <IconLogOut className="h-4 w-4" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Contenido principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-7xl flex-1 p-3.5 pb-24 sm:p-6 lg:p-8 lg:pb-10">
          <Outlet />
        </main>
      </div>

      {/* Navegación inferior fija estilo App Pro en móvil */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-slate-200/90 bg-white/95 px-1 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden"
      >
        {enlaces.map(({ a, movil, Icono }) => (
          <NavLink
            key={a}
            to={a}
            end={a === '/'}
            className={({ isActive }) =>
              `flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[10px] font-semibold transition ${
                isActive ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-800'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`inline-flex h-7 w-10 items-center justify-center rounded-full transition ${
                    isActive ? 'bg-indigo-50 text-indigo-600' : ''
                  }`}
                >
                  <Icono className="h-4 w-4" />
                </span>
                <span className="truncate">{movil}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
