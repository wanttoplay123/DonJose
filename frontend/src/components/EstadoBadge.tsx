import { ETIQUETAS_ESTADO } from '../lib/format';

const ESTILOS: Record<string, { pill: string; dot: string }> = {
  PENDIENTE: {
    pill: 'bg-amber-50 text-amber-800 ring-amber-200/90',
    dot: 'bg-amber-500',
  },
  PARCIAL: {
    pill: 'bg-sky-50 text-sky-800 ring-sky-200/90',
    dot: 'bg-sky-500',
  },
  PAGADO: {
    pill: 'bg-emerald-50 text-emerald-800 ring-emerald-200/90',
    dot: 'bg-emerald-500',
  },
  EN_MORA: {
    pill: 'bg-rose-50 text-rose-800 ring-rose-200/90',
    dot: 'bg-rose-500 animate-pulse',
  },
  CASTIGADO: {
    pill: 'bg-slate-100 text-slate-700 ring-slate-300/90',
    dot: 'bg-slate-500',
  },
  VENCIDA: {
    pill: 'bg-rose-50 text-rose-800 ring-rose-200/90',
    dot: 'bg-rose-500',
  },
  PAGADA: {
    pill: 'bg-emerald-50 text-emerald-800 ring-emerald-200/90',
    dot: 'bg-emerald-500',
  },
};

export function EstadoBadge({ estado }: { estado: string }) {
  const estilo = ESTILOS[estado] ?? {
    pill: 'bg-slate-100 text-slate-700 ring-slate-200',
    dot: 'bg-slate-400',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${estilo.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${estilo.dot}`} aria-hidden="true" />
      {ETIQUETAS_ESTADO[estado] ?? estado}
    </span>
  );
}
