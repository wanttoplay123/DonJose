import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest, descargarArchivo } from '../api/client';
import type { ResumenFinanciero } from '../api/types';
import { KpiCard } from '../components/KpiCard';
import { formatCOP } from '../lib/format';
import { btnPequeno, cardPaddedClass } from '../lib/ui';

const COLORES_ESTADO: Record<string, string> = {
  PENDIENTE: '#94a3b8',
  PARCIAL: '#3b82f6',
  EN_MORA: '#ef4444',
  PAGADO: '#10b981',
  CASTIGADO: '#71717a',
};

const NOMBRES_ESTADO: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  PARCIAL: 'Parcial',
  EN_MORA: 'En mora',
  PAGADO: 'Pagado',
  CASTIGADO: 'Castigado',
};

export function DashboardPage() {
  const [descargando, setDescargando] = useState('');

  const consulta = useQuery({
    queryKey: ['resumen'],
    queryFn: async () => {
      const respuesta = await apiRequest<{ data: ResumenFinanciero }>('/reportes/resumen');
      return respuesta.data;
    },
  });

  async function descargar(formato: 'csv' | 'pdf') {
    setDescargando(formato);
    try {
      await descargarArchivo(`/reportes/resumen?formato=${formato}`, `resumen_financiero.${formato}`);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'No se pudo descargar el reporte.');
    } finally {
      setDescargando('');
    }
  }

  if (consulta.isLoading) {
    return <p className="text-sm text-slate-500">Cargando resumen financiero…</p>;
  }
  if (consulta.isError || !consulta.data) {
    return (
      <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700 ring-1 ring-red-200">
        No se pudo cargar el resumen. {consulta.error instanceof Error ? consulta.error.message : ''}
      </div>
    );
  }

  const r = consulta.data;
  const datosPie = r.carteraPorEstado.filter((item) => item.cantidad > 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:items-end min-[420px]:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard financiero</h1>
          <p className="mt-1 text-sm text-slate-500">
            Cartera, ganancias y pérdidas en pesos colombianos (COP)
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 min-[420px]:flex min-[420px]:w-auto">
          <button
            type="button"
            className={`${btnPequeno} w-full min-[420px]:w-auto`}
            disabled={descargando !== ''}
            onClick={() => descargar('csv')}
          >
            {descargando === 'csv' ? 'Descargando…' : 'Descargar CSV'}
          </button>
          <button
            type="button"
            className={`${btnPequeno} w-full min-[420px]:w-auto`}
            disabled={descargando !== ''}
            onClick={() => descargar('pdf')}
          >
            {descargando === 'pdf' ? 'Descargando…' : 'Descargar PDF'}
          </button>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <KpiCard titulo="Capital prestado" valor={formatCOP(r.capitalPrestado)} detalle={`${r.creditosActivos} créditos activos`} />
        <KpiCard titulo="Total por cobrar" valor={formatCOP(r.totalPorCobrar)} detalle="Capital + intereses" />
        <KpiCard titulo="Total abonado" valor={formatCOP(r.totalAbonado)} tono="verde" detalle={`Abonos del mes: ${formatCOP(r.abonosDelMes)}`} />
        <KpiCard titulo="Cartera pendiente" valor={formatCOP(r.carteraPendiente)} tono="ambar" detalle={`${r.clientesEnMora} clientes en mora`} />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Ganancias y pérdidas
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          <KpiCard titulo="Ganancia realizada" valor={formatCOP(r.gananciaRealizada)} tono="verde" detalle="Interés efectivamente cobrado" />
          <KpiCard titulo="Ganancia potencial" valor={formatCOP(r.gananciaPotencial)} tono="azul" detalle="Interés de créditos activos por cobrar" />
          <KpiCard titulo="Balance" valor={formatCOP(r.balance)} tono="oscuro" detalle="Ganancia realizada − pérdida realizada" />
          <KpiCard titulo="Pérdida realizada" valor={formatCOP(r.perdidaRealizada)} tono="rojo" detalle="Capital no recuperado de créditos castigados" />
          <KpiCard titulo="Pérdida potencial" valor={formatCOP(r.perdidaPotencial)} tono="ambar" detalle="Mora mayor a 90 días" />
          <KpiCard titulo="Utilidad proyectada" valor={formatCOP(r.utilidadProyectada)} detalle="Ganancia realizada + potencial − pérdida potencial" />
        </div>
      </section>

      <section className="grid gap-4 sm:gap-6 lg:grid-cols-5">
        <article className={`${cardPaddedClass} lg:col-span-3`}>
          <h2 className="text-sm font-semibold text-slate-700">Abonos de los últimos 6 meses</h2>
          <div className="mt-3 h-56 sm:mt-4 sm:h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={r.abonosPorMes} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="etiqueta"
                  tick={{ fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                  minTickGap={8}
                />
                <YAxis
                  tickFormatter={(valor: number) => `$${Math.round(valor / 100000)}k`}
                  tick={{ fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={48}
                />
                <Tooltip formatter={(valor) => formatCOP(Number(valor))} />
                <Bar dataKey="total" name="Abonos" fill="#0f172a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className={`${cardPaddedClass} lg:col-span-2`}>
          <h2 className="text-sm font-semibold text-slate-700">Cartera por estado</h2>
          {datosPie.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500">Sin créditos todavía.</p>
          ) : (
            <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
              <div className="h-44 w-44 shrink-0 sm:h-48 sm:w-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={datosPie}
                      dataKey="cantidad"
                      nameKey="estado"
                      innerRadius={42}
                      outerRadius={70}
                      paddingAngle={2}
                    >
                      {datosPie.map((item) => (
                        <Cell key={item.estado} fill={COLORES_ESTADO[item.estado] ?? '#94a3b8'} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(valor) => `${Number(valor)} créditos`} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="w-full min-w-0 flex-1 space-y-2 text-sm">
                {datosPie.map((item) => (
                  <li key={item.estado} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 text-slate-700">
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: COLORES_ESTADO[item.estado] ?? '#94a3b8' }}
                      />
                      <span className="truncate">
                        {NOMBRES_ESTADO[item.estado] ?? item.estado} ({item.cantidad})
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-medium tabular-nums text-slate-600 sm:text-sm">
                      {formatCOP(item.saldo)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
