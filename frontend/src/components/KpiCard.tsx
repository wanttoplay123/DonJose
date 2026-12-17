export function KpiCard({
  titulo,
  valor,
  detalle,
  tono = 'neutro',
}: {
  titulo: string;
  valor: string;
  detalle?: string;
  tono?: 'neutro' | 'verde' | 'azul' | 'rojo' | 'ambar' | 'oscuro';
}) {
  const tonos: Record<string, string> = {
    neutro: 'text-slate-900',
    verde: 'text-emerald-600',
    azul: 'text-blue-600',
    rojo: 'text-red-600',
    ambar: 'text-amber-600',
    oscuro: 'text-slate-900',
  };
  return (
    <div className="min-w-0 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">
        {titulo}
      </p>
      <p
        className={`mt-1.5 break-words text-xl font-bold tracking-tight tabular-nums sm:mt-2 sm:text-2xl ${tonos[tono]}`}
      >
        {valor}
      </p>
      {detalle && <p className="mt-1 text-xs leading-snug text-slate-500">{detalle}</p>}
    </div>
  );
}
