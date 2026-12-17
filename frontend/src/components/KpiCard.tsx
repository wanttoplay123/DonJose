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
    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</p>
      <p className={`mt-2 text-xl font-bold tracking-tight sm:text-2xl ${tonos[tono]}`}>{valor}</p>
      {detalle && <p className="mt-1 text-xs text-slate-500">{detalle}</p>}
    </div>
  );
}
