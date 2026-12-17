import { ETIQUETAS_ESTADO } from '../lib/format';

const ESTILOS: Record<string, string> = {
  PENDIENTE: 'bg-slate-100 text-slate-700 ring-slate-200',
  PARCIAL: 'bg-blue-100 text-blue-700 ring-blue-200',
  PAGADO: 'bg-emerald-100 text-emerald-700 ring-emerald-200',
  EN_MORA: 'bg-red-100 text-red-700 ring-red-200',
  CASTIGADO: 'bg-zinc-200 text-zinc-700 ring-zinc-300',
  VENCIDA: 'bg-red-100 text-red-700 ring-red-200',
  PAGADA: 'bg-emerald-100 text-emerald-700 ring-emerald-200',
};

export function EstadoBadge({ estado }: { estado: string }) {
  const estilo = ESTILOS[estado] ?? 'bg-slate-100 text-slate-700 ring-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${estilo}`}
    >
      {ETIQUETAS_ESTADO[estado] ?? estado}
    </span>
  );
}
