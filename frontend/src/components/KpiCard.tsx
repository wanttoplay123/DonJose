import type { ReactNode } from 'react';
import { IconChevronLeft, IconChevronRight, IconGrip } from './Icons';

export type TonoKpi = 'neutro' | 'verde' | 'azul' | 'rojo' | 'ambar' | 'oscuro' | 'indigo';

const ESTILOS_TONO: Record<
  TonoKpi,
  { valor: string; barra: string; iconBg: string; progreso: string }
> = {
  neutro: {
    valor: 'text-slate-900',
    barra: 'bg-slate-300',
    iconBg: 'bg-slate-100 text-slate-600',
    progreso: 'bg-slate-700',
  },
  indigo: {
    valor: 'text-indigo-700',
    barra: 'bg-indigo-500',
    iconBg: 'bg-indigo-50 text-indigo-600',
    progreso: 'bg-indigo-500',
  },
  verde: {
    valor: 'text-emerald-600',
    barra: 'bg-emerald-500',
    iconBg: 'bg-emerald-50 text-emerald-600',
    progreso: 'bg-emerald-500',
  },
  azul: {
    valor: 'text-sky-600',
    barra: 'bg-sky-500',
    iconBg: 'bg-sky-50 text-sky-600',
    progreso: 'bg-sky-500',
  },
  rojo: {
    valor: 'text-rose-600',
    barra: 'bg-rose-500',
    iconBg: 'bg-rose-50 text-rose-600',
    progreso: 'bg-rose-500',
  },
  ambar: {
    valor: 'text-amber-600',
    barra: 'bg-amber-500',
    iconBg: 'bg-amber-50 text-amber-600',
    progreso: 'bg-amber-500',
  },
  oscuro: {
    valor: 'text-slate-900',
    barra: 'bg-slate-900',
    iconBg: 'bg-slate-900 text-white',
    progreso: 'bg-slate-900',
  },
};

export interface KpiCardProps {
  titulo: string;
  valor: string;
  detalle?: string;
  tono?: TonoKpi;
  icono?: ReactNode;
  progreso?: number; // 0-100
  badge?: string;
  className?: string;
  editable?: boolean;
  onMoverAtras?: () => void;
  onMoverAdelante?: () => void;
  puedeMoverAtras?: boolean;
  puedeMoverAdelante?: boolean;
  draggable?: boolean;
  onDragStart?: () => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: () => void;
  arrastrando?: boolean;
}

export function KpiCard({
  titulo,
  valor,
  detalle,
  tono = 'neutro',
  icono,
  progreso,
  badge,
  className = '',
  editable = false,
  onMoverAtras,
  onMoverAdelante,
  puedeMoverAtras = false,
  puedeMoverAdelante = false,
  draggable = false,
  onDragStart,
  onDragOver,
  onDrop,
  arrastrando = false,
}: KpiCardProps) {
  const estilo = ESTILOS_TONO[tono] ?? ESTILOS_TONO.neutro;

  return (
    <article
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`group relative min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card transition-all duration-200 hover:border-slate-300/90 hover:shadow-card-hover sm:p-5 ${
        draggable ? 'cursor-grab active:cursor-grabbing' : ''
      } ${arrastrando ? 'scale-[0.98] opacity-60 ring-2 ring-indigo-500' : ''} ${
        editable ? 'ring-1 ring-indigo-200/80' : ''
      } ${className}`}
    >
      <div className={`absolute inset-x-0 top-0 h-1 ${estilo.barra}`} aria-hidden="true" />

      <div className="flex min-h-8 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {draggable && (
            <span
              className="hidden shrink-0 text-slate-300 transition group-hover:text-slate-500 sm:inline-flex"
              title="Arrastra para mover esta tarjeta"
            >
              <IconGrip className="h-4 w-4" />
            </span>
          )}
          <p className="min-w-0 break-words text-[11px] font-bold uppercase leading-snug tracking-wider text-slate-500">
            {titulo}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {badge && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
              {badge}
            </span>
          )}
          {icono && (
            <span
              className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${estilo.iconBg}`}
            >
              {icono}
            </span>
          )}
        </div>
      </div>

      <p
        className={`mt-2 break-words text-xl font-extrabold tracking-tight tabular-nums sm:text-2xl ${estilo.valor}`}
      >
        {valor}
      </p>

      {progreso !== undefined && (
        <div className="mt-2.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-500 ${estilo.progreso}`}
              style={{ width: `${Math.max(0, Math.min(100, Math.round(progreso)))}%` }}
            />
          </div>
        </div>
      )}

      {detalle && <p className="mt-2 text-xs leading-snug text-slate-500">{detalle}</p>}

      {editable && (onMoverAtras || onMoverAdelante) && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600">
            Mover carta
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onMoverAtras}
              disabled={!puedeMoverAtras}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 disabled:opacity-35"
              title="Mover antes"
              aria-label="Mover antes"
            >
              <IconChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onMoverAdelante}
              disabled={!puedeMoverAdelante}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100 disabled:opacity-35"
              title="Mover después"
              aria-label="Mover después"
            >
              <IconChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
