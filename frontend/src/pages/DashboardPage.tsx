import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest, descargarArchivo } from '../api/client';
import type { CreditoDetalle, LineaTiempoRespuesta, ResumenFinanciero } from '../api/types';
import { CalendarioLineaTiempo } from '../components/CalendarioLineaTiempo';
import {
  IconAlert,
  IconArrowDown,
  IconArrowUp,
  IconBanknote,
  IconChart,
  IconCheckCircle,
  IconClock,
  IconCreditCard,
  IconDownload,
  IconGrip,
  IconPlus,
  IconRotateCcw,
  IconSliders,
  IconTrendingDown,
  IconTrendingUp,
  IconWallet,
} from '../components/Icons';
import { KpiCard, type TonoKpi } from '../components/KpiCard';
import { Modal } from '../components/Modal';
import { ModalAbono } from '../components/ModalAbono';
import { ModalAbonoRapido } from '../components/ModalAbonoRapido';
import { FormularioCliente } from '../components/ModalCliente';
import { ModalNuevoCredito } from '../components/ModalNuevoCredito';
import { TooltipAjustado } from '../components/TooltipAjustado';
import { useAuth } from '../hooks/useAuth';
import {
  calcularPorcentajeCobro,
  formatCOP,
  formatCOPCompact,
  formatFecha,
  inicialesNombre,
} from '../lib/format';
import { btnAcento, btnPequeno, cardClass, cardPaddedClass } from '../lib/ui';

const COLORES_ESTADO: Record<string, string> = {
  PENDIENTE: '#f59e0b',
  PARCIAL: '#0ea5e9',
  EN_MORA: '#ef4444',
  PAGADO: '#10b981',
  CASTIGADO: '#64748b',
};

const NOMBRES_ESTADO: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  PARCIAL: 'Abonando',
  EN_MORA: 'En mora',
  PAGADO: 'Pagado',
  CASTIGADO: 'Castigado',
};

interface DatoAbonoMes {
  mes: string;
  etiqueta: string;
  etiquetaLarga: string;
  total: number;
  cantidad: number;
  ultimoAbono: string | null;
  indice: number;
  promedio: number;
  participacion: number;
  variacion: number | null;
  variacionPct: number | null;
}

function TooltipAbonosMes({
  active,
  payload,
  coordinate,
  totalMeses,
}: {
  active?: boolean;
  payload?: Array<{ payload?: DatoAbonoMes }>;
  coordinate?: { x?: number; y?: number };
  totalMeses: number;
}) {
  if (!active || !payload?.length) return null;
  const dato = payload[0]?.payload;
  if (!dato) return null;
  const sinAbonos = dato.cantidad === 0;

  return (
    <TooltipAjustado clave={`x${coordinate?.x ?? 0}-y${coordinate?.y ?? 0}`}>
      <div className="w-[268px] max-w-[calc(100vw-1rem)] rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-xl backdrop-blur">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          Mes {dato.indice} de {totalMeses}
        </span>
        <span className="text-[11px] font-semibold text-slate-500">{dato.etiquetaLarga}</span>
      </div>

      <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
        Recaudación del mes
      </p>
      <p
        className={`text-2xl font-extrabold tracking-tight tabular-nums ${
          sinAbonos ? 'text-slate-400' : 'text-emerald-600'
        }`}
      >
        {formatCOP(dato.total)}
      </p>

      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-slate-500">
          {dato.cantidad} abono(s) registrado(s)
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${
            sinAbonos
              ? 'bg-slate-50 text-slate-500 ring-slate-200'
              : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
          }`}
        >
          {dato.participacion.toFixed(1)}% del total
        </span>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${sinAbonos ? 'bg-slate-300' : 'bg-emerald-500'}`}
          style={{ width: `${Math.max(0, Math.min(100, dato.participacion))}%` }}
        />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-[11px]">
        <div className="min-w-0">
          <dt className="font-semibold text-slate-400">Ticket promedio</dt>
          <dd className="mt-0.5 font-bold tabular-nums text-slate-800">
            {dato.cantidad > 0 ? formatCOP(dato.promedio) : '—'}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="font-semibold text-slate-400">Último abono</dt>
          <dd className="mt-0.5 font-bold text-slate-800">
            {dato.ultimoAbono ? formatFecha(dato.ultimoAbono) : 'Sin abonos'}
          </dd>
        </div>
        <div className="col-span-2 min-w-0">
          <dt className="font-semibold text-slate-400">Vs. mes anterior</dt>
          <dd
            className={`mt-0.5 font-bold tabular-nums ${
              dato.variacion == null
                ? 'text-slate-400'
                : dato.variacion > 0
                  ? 'text-emerald-600'
                  : dato.variacion < 0
                    ? 'text-rose-600'
                    : 'text-slate-600'
            }`}
          >
            {dato.variacion == null
              ? 'Primer mes del período'
              : `${dato.variacion > 0 ? '+' : ''}${formatCOP(dato.variacion)}${
                  dato.variacionPct != null
                    ? ` (${dato.variacionPct > 0 ? '+' : ''}${dato.variacionPct.toFixed(1)}%)`
                    : ''
                }`}
          </dd>
        </div>
      </dl>

      {sinAbonos && (
        <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px] font-medium text-slate-500">
          Este mes no tiene abonos. La barra se mantiene visible para conservar los 6 meses completos.
        </p>
      )}
      </div>
    </TooltipAjustado>
  );
}

interface DatoCarteraEstado {
  estado: string;
  cantidad: number;
  saldo: number;
}

function TooltipCarteraEstado({
  active,
  payload,
  coordinate,
  totalCreditos,
  totalSaldo,
}: {
  active?: boolean;
  payload?: Array<{ payload?: DatoCarteraEstado }>;
  coordinate?: { x?: number; y?: number };
  totalCreditos: number;
  totalSaldo: number;
}) {
  if (!active || !payload?.length) return null;
  const dato = payload[0]?.payload;
  if (!dato) return null;
  const pctCantidad = totalCreditos > 0 ? (dato.cantidad / totalCreditos) * 100 : 0;
  const pctSaldo = totalSaldo > 0 ? (dato.saldo / totalSaldo) * 100 : 0;
  const color = COLORES_ESTADO[dato.estado] ?? '#94a3b8';

  return (
    <TooltipAjustado clave={`x${coordinate?.x ?? 0}-y${coordinate?.y ?? 0}`}>
      <div className="w-[230px] max-w-[calc(100vw-1rem)] rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-xl backdrop-blur">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
        <p className="text-xs font-bold text-slate-900">
          {NOMBRES_ESTADO[dato.estado] ?? dato.estado}
        </p>
      </div>
      <p className="mt-2 text-lg font-extrabold tabular-nums text-slate-900">
        {formatCOP(dato.saldo)}
      </p>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        Saldo en cartera
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-[11px]">
        <div>
          <dt className="text-slate-400">Créditos</dt>
          <dd className="font-bold tabular-nums text-slate-800">
            {dato.cantidad} · {pctCantidad.toFixed(0)}%
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Cartera</dt>
          <dd className="font-bold tabular-nums text-slate-800">{pctSaldo.toFixed(0)}%</dd>
        </div>
      </dl>
      </div>
    </TooltipAjustado>
  );
}

type SeccionId = 'resumen' | 'calendario' | 'ganancias' | 'graficas';
type CarteraCardId = 'capitalPrestado' | 'yaCobrado' | 'enMoraHoy' | 'gananciaReal';
type GananciaCardId =
  | 'totalPorCobrar'
  | 'carteraPendiente'
  | 'gananciaPotencial'
  | 'balance'
  | 'perdidaRealizada'
  | 'utilidadProyectada';

interface DashboardPrefs {
  secciones: SeccionId[];
  ocultas: SeccionId[];
  carteraCards: CarteraCardId[];
  gananciaCards: GananciaCardId[];
  modoMovil: 'carrusel' | 'grid';
}

const PREFS_DEFAULT: DashboardPrefs = {
  secciones: ['resumen', 'calendario', 'ganancias', 'graficas'],
  ocultas: [],
  carteraCards: ['capitalPrestado', 'yaCobrado', 'enMoraHoy', 'gananciaReal'],
  gananciaCards: [
    'totalPorCobrar',
    'carteraPendiente',
    'gananciaPotencial',
    'balance',
    'perdidaRealizada',
    'utilidadProyectada',
  ],
  modoMovil: 'carrusel',
};

const STORAGE_KEY = 'abonos.dashboard.prefs.v2';

function cargarPrefs(): DashboardPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return PREFS_DEFAULT;
    const parsed = JSON.parse(raw) as Partial<DashboardPrefs>;
    const validarLista = <T extends string>(arr: unknown, base: T[]): T[] => {
      if (!Array.isArray(arr)) return base;
      const validos = arr.filter((x): x is T => base.includes(x as T));
      const faltantes = base.filter((x) => !validos.includes(x));
      return [...validos, ...faltantes];
    };
    return {
      secciones: validarLista(parsed.secciones, PREFS_DEFAULT.secciones),
      ocultas: Array.isArray(parsed.ocultas)
        ? parsed.ocultas.filter((x): x is SeccionId => PREFS_DEFAULT.secciones.includes(x))
        : [],
      carteraCards: validarLista(parsed.carteraCards, PREFS_DEFAULT.carteraCards),
      gananciaCards: validarLista(parsed.gananciaCards, PREFS_DEFAULT.gananciaCards),
      modoMovil: parsed.modoMovil === 'grid' ? 'grid' : 'carrusel',
    };
  } catch {
    return PREFS_DEFAULT;
  }
}

function reordenar<T>(lista: T[], origen: T, destino: T): T[] {
  const idxOrigen = lista.indexOf(origen);
  const idxDestino = lista.indexOf(destino);
  if (idxOrigen === -1 || idxDestino === -1 || idxOrigen === idxDestino) return lista;
  const copia = [...lista];
  const [item] = copia.splice(idxOrigen, 1);
  copia.splice(idxDestino, 0, item);
  return copia;
}

function moverPaso<T>(lista: T[], item: T, delta: -1 | 1): T[] {
  const idx = lista.indexOf(item);
  const nuevoIdx = idx + delta;
  if (idx === -1 || nuevoIdx < 0 || nuevoIdx >= lista.length) return lista;
  const copia = [...lista];
  [copia[idx], copia[nuevoIdx]] = [copia[nuevoIdx], copia[idx]];
  return copia;
}

const TITULOS_SECCION: Record<SeccionId, { titulo: string; subtitulo: string }> = {
  resumen: {
    titulo: 'Resumen rápido',
    subtitulo: 'Lo más importante de tu negocio en 4 cartas móviles',
  },
  calendario: {
    titulo: 'Línea de tiempo y cobros de hoy',
    subtitulo: 'Sigue con colores desde que debe hasta que paga y cobra en 1 clic',
  },
  ganancias: {
    titulo: 'Cartera, pérdidas y proyección',
    subtitulo: 'Detalle financiero completo de saldo por cobrar y riesgos',
  },
  graficas: {
    titulo: 'Tendencias mensuales',
    subtitulo: 'Abonos de los últimos 6 meses y distribución de cartera',
  },
};

export function DashboardPage() {
  const { usuario } = useAuth();
  const [descargando, setDescargando] = useState('');
  const [prefs, setPrefs] = useState<DashboardPrefs>(cargarPrefs);
  const [personalizando, setPersonalizando] = useState(false);
  const [dragSeccion, setDragSeccion] = useState<SeccionId | null>(null);
  const [dragCartera, setDragCartera] = useState<CarteraCardId | null>(null);
  const [dragGanancia, setDragGanancia] = useState<GananciaCardId | null>(null);
  const [modalCredito, setModalCredito] = useState(false);
  const [modalCliente, setModalCliente] = useState(false);
  const [modalAbonoRapido, setModalAbonoRapido] = useState(false);
  const [creditoAbonoDirecto, setCreditoAbonoDirecto] = useState<CreditoDetalle | null>(null);
  const [cargandoAbonoId, setCargandoAbonoId] = useState<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }, [prefs]);

  const consulta = useQuery({
    queryKey: ['resumen'],
    queryFn: async () => {
      const respuesta = await apiRequest<{ data: ResumenFinanciero }>('/reportes/resumen');
      return respuesta.data;
    },
  });

  const consultaLinea = useQuery({
    queryKey: ['linea-tiempo'],
    queryFn: async () => {
      const respuesta = await apiRequest<{ data: LineaTiempoRespuesta }>('/reportes/linea-tiempo');
      return respuesta.data;
    },
  });

  const itemsLinea = consultaLinea.data?.items ?? [];

  const cobrosPrioritarios = useMemo(() => {
    return itemsLinea
      .filter((i) => i.saldo > 0 && i.estado !== 'PAGADO' && i.estado !== 'CASTIGADO')
      .sort((a, b) => {
        if (a.estado === 'EN_MORA' && b.estado !== 'EN_MORA') return -1;
        if (b.estado === 'EN_MORA' && a.estado !== 'EN_MORA') return 1;
        return b.diasAtraso - a.diasAtraso || b.saldo - a.saldo;
      })
      .slice(0, 5);
  }, [itemsLinea]);

  async function abrirAbonoDirecto(creditoId: number) {
    setCargandoAbonoId(creditoId);
    try {
      const resp = await apiRequest<{ data: CreditoDetalle }>(`/creditos/${creditoId}`);
      setCreditoAbonoDirecto(resp.data);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'No se pudo cargar el crédito.');
    } finally {
      setCargandoAbonoId(null);
    }
  }

  async function descargar(formato: 'xlsx' | 'pdf') {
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
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200/80" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-32 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200/80" />
          ))}
        </div>
      </div>
    );
  }
  if (consulta.isError || !consulta.data) {
    return (
      <div className="rounded-2xl bg-rose-50 p-5 text-sm text-rose-700 ring-1 ring-rose-200">
        No se pudo cargar el resumen. {consulta.error instanceof Error ? consulta.error.message : ''}
      </div>
    );
  }

  const r = consulta.data;
  const datosPie = r.carteraPorEstado.filter((item) => item.cantidad > 0);
  const totalCreditos = r.carteraPorEstado.reduce((suma, item) => suma + item.cantidad, 0);
  const enMoraResumen = r.carteraPorEstado.find((item) => item.estado === 'EN_MORA');
  const montoEnMoraTotal = enMoraResumen?.saldo ?? 0;
  const creditosEnMoraTotal = enMoraResumen?.cantidad ?? 0;
  const porcentajeRecuperado = calcularPorcentajeCobro(
    r.totalAbonado,
    r.totalPorCobrar,
    r.carteraPendiente,
  );
  const porcentajeCartera =
    r.totalPorCobrar > 0 ? Math.round((r.carteraPendiente / r.totalPorCobrar) * 100) : 0;

  const totalAbonos6Meses = r.abonosPorMes.reduce((suma, mes) => suma + mes.total, 0);
  const datosAbonosMes: DatoAbonoMes[] = r.abonosPorMes.map((mes, indice) => {
    const anterior = indice > 0 ? r.abonosPorMes[indice - 1].total : null;
    return {
      ...mes,
      indice: indice + 1,
      promedio: mes.cantidad > 0 ? Math.round(mes.total / mes.cantidad) : 0,
      participacion: totalAbonos6Meses > 0 ? (mes.total / totalAbonos6Meses) * 100 : 0,
      variacion: anterior == null ? null : mes.total - anterior,
      variacionPct:
        anterior != null && anterior > 0 ? ((mes.total - anterior) / anterior) * 100 : null,
    };
  });

  const definicionesCartera: Record<
    CarteraCardId,
    {
      titulo: string;
      valor: string;
      detalle: string;
      tono: TonoKpi;
      icono: ReactNode;
      progreso?: number;
      badge?: string;
    }
  > = {
    capitalPrestado: {
      titulo: 'Capital prestado',
      valor: formatCOP(r.capitalPrestado),
      detalle: `${r.creditosActivos} activo(s) de ${totalCreditos} crédito(s)`,
      tono: 'indigo',
      icono: <IconCreditCard className="h-4 w-4" />,
    },
    yaCobrado: {
      titulo: 'Ya cobrado',
      valor: formatCOP(r.totalAbonado),
      detalle: `${porcentajeRecuperado}% del total · Mes: ${formatCOPCompact(r.abonosDelMes)}`,
      tono: 'verde',
      icono: <IconCheckCircle className="h-4 w-4" />,
      progreso: porcentajeRecuperado,
    },
    enMoraHoy: {
      titulo: creditosEnMoraTotal > 0 ? 'En mora (cobrar hoy)' : 'En mora',
      valor: formatCOP(montoEnMoraTotal),
      detalle:
        creditosEnMoraTotal > 0
          ? `${r.clientesEnMora} cliente(s) · ${creditosEnMoraTotal} crédito(s)`
          : 'Sin clientes en mora',
      tono: creditosEnMoraTotal > 0 ? 'rojo' : 'verde',
      icono: <IconAlert className="h-4 w-4" />,
      badge: creditosEnMoraTotal > 0 ? `${creditosEnMoraTotal} mora` : 'Al día',
    },
    gananciaReal: {
      titulo: 'Ganancia real',
      valor: `+${formatCOP(r.gananciaRealizada)}`,
      detalle: 'Interés efectivamente cobrado',
      tono: 'azul',
      icono: <IconTrendingUp className="h-4 w-4" />,
    },
  };

  const definicionesGanancia: Record<
    GananciaCardId,
    { titulo: string; valor: string; detalle: string; tono: TonoKpi; icono: ReactNode }
  > = {
    totalPorCobrar: {
      titulo: 'Total por cobrar',
      valor: formatCOP(r.totalPorCobrar),
      detalle: 'Capital + intereses pactados',
      tono: 'oscuro',
      icono: <IconWallet className="h-4 w-4" />,
    },
    carteraPendiente: {
      titulo: 'Cartera pendiente',
      valor: formatCOP(r.carteraPendiente),
      detalle: `${Math.round(porcentajeCartera)}% del total por cobrar`,
      tono: 'ambar',
      icono: <IconClock className="h-4 w-4" />,
    },
    gananciaPotencial: {
      titulo: 'Ganancia potencial',
      valor: formatCOP(r.gananciaPotencial),
      detalle: 'Interés de créditos activos por cobrar',
      tono: 'azul',
      icono: <IconChart className="h-4 w-4" />,
    },
    balance: {
      titulo: 'Balance neto',
      valor: formatCOP(r.balance),
      detalle: 'Ganancia realizada − pérdida realizada',
      tono: r.balance >= 0 ? 'oscuro' : 'rojo',
      icono: <IconBanknote className="h-4 w-4" />,
    },
    perdidaRealizada: {
      titulo: 'Pérdida realizada',
      valor: formatCOP(r.perdidaRealizada),
      detalle: 'Capital no recuperado de castigados',
      tono: 'rojo',
      icono: <IconTrendingDown className="h-4 w-4" />,
    },
    utilidadProyectada: {
      titulo: 'Utilidad proyectada',
      valor: formatCOP(r.utilidadProyectada),
      detalle: `Pérdida potencial >90d: ${formatCOP(r.perdidaPotencial)}`,
      tono: r.utilidadProyectada >= 0 ? 'indigo' : 'rojo',
      icono: <IconTrendingUp className="h-4 w-4" />,
    },
  };

  function toggleSeccionOculta(id: SeccionId) {
    setPrefs((prev) => ({
      ...prev,
      ocultas: prev.ocultas.includes(id)
        ? prev.ocultas.filter((s) => s !== id)
        : [...prev.ocultas, id],
    }));
  }

  function renderBarraSeccion(id: SeccionId, index: number, totalVisibles: number) {
    const info = TITULOS_SECCION[id];
    return (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="hidden cursor-grab text-slate-300 hover:text-slate-500 sm:inline-flex"
            title="Arrastra esta sección para reordenarla"
          >
            <IconGrip className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 sm:text-sm">
              {info.titulo}
            </h2>
            <p className="text-xs text-slate-500">{info.subtitulo}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(id === 'resumen' || id === 'ganancias') && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 sm:hidden">
              <button
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, modoMovil: 'carrusel' }))}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                  prefs.modoMovil === 'carrusel' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                Deslizar
              </button>
              <button
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, modoMovil: 'grid' }))}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                  prefs.modoMovil === 'grid' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                Lista
              </button>
            </div>
          )}

          {personalizando && (
            <div className="flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/70 p-1">
              <button
                type="button"
                disabled={index === 0}
                onClick={() =>
                  setPrefs((p) => ({ ...p, secciones: moverPaso(p.secciones, id, -1) }))
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm disabled:opacity-40"
                title="Subir sección"
                aria-label="Subir sección"
              >
                <IconArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={index === totalVisibles - 1}
                onClick={() =>
                  setPrefs((p) => ({ ...p, secciones: moverPaso(p.secciones, id, 1) }))
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm disabled:opacity-40"
                title="Bajar sección"
                aria-label="Bajar sección"
              >
                <IconArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => toggleSeccionOculta(id)}
                className="rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 shadow-sm hover:bg-slate-100"
              >
                Ocultar
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const gridMovilClass =
    prefs.modoMovil === 'carrusel'
      ? 'no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:grid sm:overflow-visible sm:pb-0'
      : 'grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid';

  const cardMovilWidthClass =
    prefs.modoMovil === 'carrusel'
      ? 'w-[78vw] max-w-[290px] shrink-0 snap-start sm:w-auto sm:max-w-none'
      : '';

  const seccionesVisibles = prefs.secciones.filter((s) => !prefs.ocultas.includes(s));

  return (
    <div className="space-y-6">
      {/* Cabecera limpia y ultra intuitiva estilo SaaS */}
      <header className={`${cardPaddedClass}`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Panel Financiero
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {usuario?.nombre ?? 'Usuario'} · COP
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Todo claro de un vistazo: quién debe, quién abona, quién está en mora y quién ya pagó.
            </p>
          </div>

          {/* Botones principales claros */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPersonalizando((v) => !v)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition sm:min-h-[40px] ${
                personalizando
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500/20'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <IconSliders className="h-4 w-4" />
              {personalizando ? 'Listo' : 'Mover cartas'}
            </button>

            <button
              type="button"
              onClick={() => setModalCredito(true)}
              className={`${btnAcento} flex-1 sm:flex-initial`}
            >
              <IconPlus className="h-4 w-4" />
              Nuevo crédito
            </button>

            <button
              type="button"
              onClick={() => setModalAbonoRapido(true)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-500 active:scale-[0.99] sm:flex-initial"
            >
              <IconPlus className="h-4 w-4" />
              Registrar abono
            </button>
          </div>
        </div>

        {/* Utilidades secundarias discretas */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalCliente(true)}
              className={btnPequeno}
            >
              <IconPlus className="h-3.5 w-3.5" />
              Nuevo cliente
            </button>
            {personalizando && (
              <button
                type="button"
                onClick={() => setPrefs(PREFS_DEFAULT)}
                className={`${btnPequeno} !border-indigo-200 !bg-indigo-50 !text-indigo-700`}
              >
                <IconRotateCcw className="h-3.5 w-3.5" />
                Restablecer orden
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={descargando !== ''}
              onClick={() => descargar('xlsx')}
              className={btnPequeno}
            >
              <IconDownload className="h-3.5 w-3.5" />
              {descargando === 'xlsx' ? '…' : 'Excel'}
            </button>
            <button
              type="button"
              disabled={descargando !== ''}
              onClick={() => descargar('pdf')}
              className={btnPequeno}
            >
              <IconDownload className="h-3.5 w-3.5" />
              {descargando === 'pdf' ? '…' : 'PDF'}
            </button>
          </div>
        </div>
      </header>

      {/* Secciones ocultas si el usuario ocultó alguna */}
      {personalizando && prefs.ocultas.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-indigo-300 bg-indigo-50/70 p-3 text-xs">
          <span className="font-semibold text-indigo-900">Secciones ocultas:</span>
          {prefs.ocultas.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => toggleSeccionOculta(id)}
              className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 font-semibold text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100"
            >
              + Mostrar {TITULOS_SECCION[id].titulo}
            </button>
          ))}
        </div>
      )}

      {/* Bloques móviles / reordenables */}
      {seccionesVisibles.map((seccionId, idx) => (
        <div
          key={seccionId}
          draggable
          onDragStart={() => setDragSeccion(seccionId)}
          onDragOver={(e) => {
            if (dragSeccion && dragSeccion !== seccionId) e.preventDefault();
          }}
          onDrop={() => {
            if (dragSeccion && dragSeccion !== seccionId) {
              setPrefs((p) => ({
                ...p,
                secciones: reordenar(p.secciones, dragSeccion, seccionId),
              }));
            }
            setDragSeccion(null);
          }}
          onDragEnd={() => setDragSeccion(null)}
          className={`transition ${dragSeccion === seccionId ? 'opacity-60' : ''} ${
            personalizando
              ? 'rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/20 p-3 sm:p-4'
              : ''
          }`}
        >
          {renderBarraSeccion(seccionId, idx, seccionesVisibles.length)}

          {seccionId === 'resumen' && (
            <>
              <div className={`${gridMovilClass} sm:grid-cols-2 sm:gap-4 xl:grid-cols-4`}>
                {prefs.carteraCards.map((cardId, cIdx) => {
                  const cfg = definicionesCartera[cardId];
                  return (
                    <KpiCard
                      key={cardId}
                      titulo={cfg.titulo}
                      valor={cfg.valor}
                      detalle={cfg.detalle}
                      tono={cfg.tono}
                      icono={cfg.icono}
                      progreso={cfg.progreso}
                      badge={cfg.badge}
                      className={cardMovilWidthClass}
                      editable={personalizando}
                      puedeMoverAtras={cIdx > 0}
                      puedeMoverAdelante={cIdx < prefs.carteraCards.length - 1}
                      onMoverAtras={() =>
                        setPrefs((p) => ({
                          ...p,
                          carteraCards: moverPaso(p.carteraCards, cardId, -1),
                        }))
                      }
                      onMoverAdelante={() =>
                        setPrefs((p) => ({
                          ...p,
                          carteraCards: moverPaso(p.carteraCards, cardId, 1),
                        }))
                      }
                      draggable
                      arrastrando={dragCartera === cardId}
                      onDragStart={() => setDragCartera(cardId)}
                      onDragOver={(e) => {
                        if (dragCartera && dragCartera !== cardId) {
                          e.preventDefault();
                          e.stopPropagation();
                        }
                      }}
                      onDrop={() => {
                        if (dragCartera && dragCartera !== cardId) {
                          setPrefs((p) => ({
                            ...p,
                            carteraCards: reordenar(p.carteraCards, dragCartera, cardId),
                          }));
                        }
                        setDragCartera(null);
                      }}
                    />
                  );
                })}
              </div>
              {prefs.modoMovil === 'carrusel' && (
                <p className="mt-1 text-right text-[11px] font-medium text-slate-400 sm:hidden">
                  ← Desliza las cartas horizontalmente →
                </p>
              )}
            </>
          )}

          {/* Bloque central 70% Línea de Tiempo + 30% Cobros prioritarios hoy */}
          {seccionId === 'calendario' && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-8">
                <CalendarioLineaTiempo compacto linkCompleto="/calendario" />
              </div>

              <aside className={`${cardClass} flex flex-col overflow-hidden lg:col-span-4`}>
                <div className="border-b border-slate-200/80 bg-gradient-to-r from-rose-50/70 via-white to-amber-50/40 px-4 py-3.5 sm:px-5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold tracking-tight text-slate-900">
                        Cobros prioritarios hoy
                      </h3>
                      <p className="text-xs text-slate-500">
                        A quién cobrar primero · Abono en 1 clic
                      </p>
                    </div>
                    <Link
                      to="/creditos"
                      className="shrink-0 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Ver todos
                    </Link>
                  </div>
                </div>

                <div className="flex-1 p-3.5 sm:p-4">
                  {cobrosPrioritarios.length === 0 ? (
                    <div className="flex h-full min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-emerald-200 bg-emerald-50/50 p-6 text-center">
                      <IconCheckCircle className="h-8 w-8 text-emerald-500" />
                      <p className="mt-2 text-sm font-bold text-emerald-900">
                        ¡Cartera al día!
                      </p>
                      <p className="mt-1 text-xs text-emerald-700">
                        No hay cobros pendientes en este momento.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {cobrosPrioritarios.map((item, indice) => {
                        const esMora = item.estado === 'EN_MORA';
                        const esParcial = item.estado === 'PARCIAL';
                        const pillClase = esMora
                          ? 'bg-rose-50 text-rose-700 ring-rose-200'
                          : esParcial
                            ? 'bg-sky-50 text-sky-700 ring-sky-200'
                            : 'bg-amber-50 text-amber-800 ring-amber-200';
                        const pillTexto = esMora
                          ? item.diasAtraso > 0
                            ? `Atrasado ${item.diasAtraso}d`
                            : 'En mora'
                          : esParcial
                            ? 'Abonando'
                            : 'Pendiente';

                        return (
                          <div
                            key={item.creditoId}
                            className={`rounded-xl border bg-white p-3 shadow-sm transition hover:shadow-md ${
                              esMora
                                ? 'border-rose-200/90'
                                : 'border-slate-200/80'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold tabular-nums text-white">
                                  {indice + 1}
                                </span>
                                <span
                                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                    esMora
                                      ? 'bg-rose-100 text-rose-800'
                                      : esParcial
                                        ? 'bg-sky-100 text-sky-800'
                                        : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {inicialesNombre(item.clienteNombre)}
                                </span>
                                <div className="min-w-0">
                                  <Link
                                    to={`/creditos/${item.creditoId}`}
                                    className="block break-words text-sm font-bold leading-snug text-slate-900 hover:underline"
                                  >
                                    {item.clienteNombre}
                                  </Link>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${pillClase}`}
                                    >
                                      {pillTexto}
                                    </span>
                                    <span className="text-[11px] text-slate-400">
                                      #{item.creditoId}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <p className="shrink-0 text-right text-base font-extrabold tabular-nums text-slate-900">
                                {formatCOP(item.saldo)}
                              </p>
                            </div>

                            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                              <Link
                                to={`/clientes/${item.clienteId}`}
                                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                              >
                                Ver historial →
                              </Link>
                              <button
                                type="button"
                                disabled={cargandoAbonoId !== null}
                                onClick={() => abrirAbonoDirecto(item.creditoId)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-50"
                              >
                                <IconPlus className="h-3.5 w-3.5" />
                                {cargandoAbonoId === item.creditoId ? '…' : 'Abonar'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </aside>
            </div>
          )}

          {seccionId === 'ganancias' && (
            <>
              <div className={`${gridMovilClass} sm:grid-cols-2 sm:gap-4 xl:grid-cols-3`}>
                {prefs.gananciaCards.map((cardId, gIdx) => {
                  const cfg = definicionesGanancia[cardId];
                  return (
                    <KpiCard
                      key={cardId}
                      titulo={cfg.titulo}
                      valor={cfg.valor}
                      detalle={cfg.detalle}
                      tono={cfg.tono}
                      icono={cfg.icono}
                      className={cardMovilWidthClass}
                      editable={personalizando}
                      puedeMoverAtras={gIdx > 0}
                      puedeMoverAdelante={gIdx < prefs.gananciaCards.length - 1}
                      onMoverAtras={() =>
                        setPrefs((p) => ({
                          ...p,
                          gananciaCards: moverPaso(p.gananciaCards, cardId, -1),
                        }))
                      }
                      onMoverAdelante={() =>
                        setPrefs((p) => ({
                          ...p,
                          gananciaCards: moverPaso(p.gananciaCards, cardId, 1),
                        }))
                      }
                      draggable
                      arrastrando={dragGanancia === cardId}
                      onDragStart={() => setDragGanancia(cardId)}
                      onDragOver={(e) => {
                        if (dragGanancia && dragGanancia !== cardId) {
                          e.preventDefault();
                          e.stopPropagation();
                        }
                      }}
                      onDrop={() => {
                        if (dragGanancia && dragGanancia !== cardId) {
                          setPrefs((p) => ({
                            ...p,
                            gananciaCards: reordenar(p.gananciaCards, dragGanancia, cardId),
                          }));
                        }
                        setDragGanancia(null);
                      }}
                    />
                  );
                })}
              </div>
              {prefs.modoMovil === 'carrusel' && (
                <p className="mt-1 text-right text-[11px] font-medium text-slate-400 sm:hidden">
                  ← Desliza las cartas horizontalmente →
                </p>
              )}
            </>
          )}

          {seccionId === 'graficas' && (
            <div className="grid gap-4 sm:gap-5 lg:grid-cols-12">
              <article className={`${cardPaddedClass} lg:col-span-7`}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Abonos últimos 6 meses</h3>
                    <p className="text-xs text-slate-500">Flujo mensual de recaudación</p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                    Mes actual: {formatCOPCompact(r.abonosDelMes)}
                  </span>
                </div>
                <div className="mt-4 h-60 sm:h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={datosAbonosMes}
                      margin={{ top: 18, right: 4, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis
                        dataKey="etiqueta"
                        tick={{ fontSize: 10, fill: '#64748b' }}
                        tickLine={false}
                        axisLine={false}
                        interval={0}
                        minTickGap={4}
                      />
                      <YAxis
                        tickFormatter={(valor: number) => `$${Math.round(valor / 100000)}k`}
                        tick={{ fontSize: 10, fill: '#64748b' }}
                        tickLine={false}
                        axisLine={false}
                        width={46}
                      />
                      <Tooltip
                        allowEscapeViewBox={{ x: false, y: true }}
                        wrapperStyle={{ zIndex: 60 }}
                        content={<TooltipAbonosMes totalMeses={datosAbonosMes.length} />}
                      />
                      <Bar
                        dataKey="total"
                        name="Abonos"
                        fill="#4f46e5"
                        radius={[8, 8, 0, 0]}
                        minPointSize={4}
                      >
                        <LabelList
                          dataKey="total"
                          position="top"
                          offset={4}
                          formatter={(valor: number) => (valor > 0 ? formatCOPCompact(valor) : '$0')}
                          fill="#475569"
                          fontSize={10}
                          fontWeight={700}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>

              <article className={`${cardPaddedClass} lg:col-span-5`}>
                <h3 className="text-sm font-bold text-slate-900">Cartera por estado</h3>
                <p className="text-xs text-slate-500">Segmentación actual de créditos</p>
                {datosPie.length === 0 ? (
                  <p className="mt-6 text-sm text-slate-500">Sin créditos todavía.</p>
                ) : (
                  <div className="mt-4 flex flex-col items-center gap-4">
                    <div className="h-40 w-40 shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={datosPie}
                            dataKey="cantidad"
                            nameKey="estado"
                            innerRadius={42}
                            outerRadius={68}
                            paddingAngle={3}
                          >
                            {datosPie.map((item) => (
                              <Cell
                                key={item.estado}
                                fill={COLORES_ESTADO[item.estado] ?? '#94a3b8'}
                              />
                            ))}
                          </Pie>
                          <Tooltip
                            allowEscapeViewBox={{ x: false, y: true }}
                            wrapperStyle={{ zIndex: 60 }}
                            content={
                              <TooltipCarteraEstado
                                totalCreditos={totalCreditos}
                                totalSaldo={r.carteraPendiente}
                              />
                            }
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="w-full min-w-0 space-y-2 text-xs">
                      {datosPie.map((item) => {
                        const pctEstado =
                          totalCreditos > 0
                            ? Math.round((item.cantidad / totalCreditos) * 100)
                            : 0;
                        return (
                          <li key={item.estado} className="flex items-center justify-between gap-3">
                            <span className="flex min-w-0 items-center gap-2 text-slate-700">
                              <span
                                className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: COLORES_ESTADO[item.estado] ?? '#94a3b8' }}
                              />
                              <span className="break-words font-medium leading-snug">
                                {NOMBRES_ESTADO[item.estado] ?? item.estado} ({item.cantidad} ·{' '}
                                {pctEstado}%)
                              </span>
                            </span>
                            <span className="shrink-0 whitespace-nowrap font-bold tabular-nums text-slate-900">
                              {formatCOP(item.saldo)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </article>
            </div>
          )}
        </div>
      ))}

      {modalCredito && (
        <Modal titulo="Nuevo crédito" onClose={() => setModalCredito(false)} ancho="ancho">
          <ModalNuevoCredito onCerrar={() => setModalCredito(false)} />
        </Modal>
      )}

      {modalCliente && (
        <Modal titulo="Nuevo cliente" onClose={() => setModalCliente(false)}>
          <FormularioCliente cliente={null} onCerrar={() => setModalCliente(false)} />
        </Modal>
      )}

      {modalAbonoRapido && (
        <Modal
          titulo="Registrar abono rápido"
          onClose={() => setModalAbonoRapido(false)}
          ancho="ancho"
        >
          <ModalAbonoRapido onCerrar={() => setModalAbonoRapido(false)} />
        </Modal>
      )}

      {creditoAbonoDirecto && (
        <Modal
          titulo={`Registrar abono · Crédito #${creditoAbonoDirecto.id}`}
          onClose={() => setCreditoAbonoDirecto(null)}
        >
          <ModalAbono
            credito={creditoAbonoDirecto}
            onCerrar={() => setCreditoAbonoDirecto(null)}
          />
        </Modal>
      )}
    </div>
  );
}
