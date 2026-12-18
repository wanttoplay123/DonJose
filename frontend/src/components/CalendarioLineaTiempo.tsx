import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import type {
  CreditoDetalle,
  EstadoCredito,
  LineaTiempoItem,
  LineaTiempoRespuesta,
} from '../api/types';
import {
  ETIQUETAS_METODO,
  calcularPorcentajeCobro,
  formatCOP,
  formatCOPCompact,
  formatFecha,
  formatFechaCorta,
  inicialesNombre,
  toBogotaDateKey,
} from '../lib/format';
import { btnPequeno, btnPrimario, btnSecundario, cardClass } from '../lib/ui';
import { EstadoBadge } from './EstadoBadge';
import {
  IconAlert,
  IconCalendar,
  IconCheckCircle,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconPlus,
  IconSearch,
} from './Icons';
import { Modal } from './Modal';
import { ModalAbono } from './ModalAbono';

type VistaCalendario = 'timeline' | 'calendario';
type ZoomTimeline = 'ciclo' | 'trimestre' | 'mes';
type FiltroEstado = 'TODOS' | EstadoCredito;
type OrdenTimeline = 'cronologico' | 'prioridad' | 'credito';

const MESES_LARGO = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const MESES_CORTO = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const DAY_MS = 86_400_000;

type FaseSegmento = 'DEBE' | 'ABONANDO' | 'MORA' | 'PAGADO' | 'CASTIGADO';

interface SegmentoBarra {
  desdeMs: number;
  hastaMs: number;
  fase: FaseSegmento;
  titulo: string;
}

const ESTILOS_FASE: Record<FaseSegmento, { bg: string; texto: string; label: string }> = {
  DEBE: {
    bg: 'bg-amber-400',
    texto: 'text-amber-950',
    label: 'Debe (sin abonos)',
  },
  ABONANDO: {
    bg: 'bg-sky-500',
    texto: 'text-white',
    label: 'Abonando',
  },
  MORA: {
    bg: 'bg-rose-500',
    texto: 'text-white',
    label: 'En mora',
  },
  PAGADO: {
    bg: 'bg-emerald-500',
    texto: 'text-white',
    label: 'Pagado completo',
  },
  CASTIGADO: {
    bg: 'bg-slate-400',
    texto: 'text-white',
    label: 'Castigado',
  },
};

function construirSegmentos(item: LineaTiempoItem, ahoraMs: number): {
  segmentos: SegmentoBarra[];
  finRealMs: number;
  finProyectadoMs: number;
} {
  const inicioMs = new Date(item.fechaInicio).getTime();
  const finEstimadoMs = new Date(item.fechaFinEstimada).getTime();
  const abonosOrdenados = [...item.abonos].sort(
    (a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime() || a.id - b.id,
  );
  const finRealMs =
    item.estado === 'PAGADO' && item.fechaPagoFinal != null
      ? Math.max(inicioMs + DAY_MS, new Date(item.fechaPagoFinal).getTime())
      : item.estado === 'CASTIGADO' && item.fechaCastigo != null
        ? Math.max(inicioMs + DAY_MS, new Date(item.fechaCastigo).getTime())
        : Math.max(inicioMs + DAY_MS, ahoraMs);

  const primerAbonoMs = abonosOrdenados[0] ? new Date(abonosOrdenados[0].fecha).getTime() : null;

  // Primera cuota vencida que no alcanza a cubrirse con el total abonado
  let moraDesdeMs: number | null = null;
  if (item.estado === 'EN_MORA' || item.estado === 'CASTIGADO') {
    let acumulado = 0;
    for (const cuota of item.cuotas) {
      acumulado += cuota.monto;
      const venceMs = new Date(cuota.fechaVencimiento).getTime();
      if (item.abonado < acumulado && venceMs < ahoraMs) {
        moraDesdeMs = venceMs;
        break;
      }
    }
  }

  const segmentos: SegmentoBarra[] = [];

  if (item.estado === 'PAGADO') {
    const ultimoAbonoMs =
      abonosOrdenados.length > 0
        ? new Date(abonosOrdenados[abonosOrdenados.length - 1].fecha).getTime()
        : finRealMs;
    const penultimoMs =
      abonosOrdenados.length > 1
        ? new Date(abonosOrdenados[abonosOrdenados.length - 2].fecha).getTime()
        : null;

    if (primerAbonoMs && primerAbonoMs > inicioMs && abonosOrdenados.length > 1) {
      segmentos.push({
        desdeMs: inicioMs,
        hastaMs: Math.min(primerAbonoMs, finRealMs),
        fase: 'DEBE',
        titulo: 'Debe inicial (antes del 1er abono)',
      });
      const inicioVerde =
        penultimoMs && penultimoMs < ultimoAbonoMs
          ? Math.max(primerAbonoMs, ultimoAbonoMs - DAY_MS * 2)
          : primerAbonoMs;
      if (inicioVerde > primerAbonoMs) {
        segmentos.push({
          desdeMs: primerAbonoMs,
          hastaMs: inicioVerde,
          fase: 'ABONANDO',
          titulo: 'Periodo de abonos',
        });
      }
      segmentos.push({
        desdeMs: inicioVerde,
        hastaMs: finRealMs,
        fase: 'PAGADO',
        titulo: 'Deuda saldada por completo',
      });
    } else {
      const corteVerde = Math.max(
        inicioMs,
        finRealMs - Math.max(DAY_MS * 3, (finRealMs - inicioMs) * 0.25),
      );
      if (corteVerde > inicioMs) {
        segmentos.push({
          desdeMs: inicioMs,
          hastaMs: corteVerde,
          fase: 'DEBE',
          titulo: 'Debe pendiente antes de saldar',
        });
      }
      segmentos.push({
        desdeMs: corteVerde,
        hastaMs: finRealMs,
        fase: 'PAGADO',
        titulo: 'Deuda pagada en su totalidad',
      });
    }
  } else if (item.estado === 'CASTIGADO') {
    const corteMora =
      moraDesdeMs != null ? Math.max(inicioMs, Math.min(moraDesdeMs, finRealMs)) : inicioMs;
    if (corteMora > inicioMs) {
      segmentos.push({
        desdeMs: inicioMs,
        hastaMs: corteMora,
        fase: primerAbonoMs && primerAbonoMs < corteMora ? 'ABONANDO' : 'DEBE',
        titulo: 'Periodo previo al atraso',
      });
    }
    segmentos.push({
      desdeMs: corteMora,
      hastaMs: finRealMs,
      fase: 'CASTIGADO',
      titulo: 'Crédito castigado',
    });
  } else if (item.estado === 'EN_MORA') {
    const corteMora =
      moraDesdeMs != null ? Math.max(inicioMs, Math.min(moraDesdeMs, finRealMs)) : inicioMs;
    if (primerAbonoMs && primerAbonoMs < corteMora) {
      if (primerAbonoMs > inicioMs) {
        segmentos.push({
          desdeMs: inicioMs,
          hastaMs: primerAbonoMs,
          fase: 'DEBE',
          titulo: 'Debe inicial',
        });
      }
      segmentos.push({
        desdeMs: primerAbonoMs,
        hastaMs: corteMora,
        fase: 'ABONANDO',
        titulo: 'Abonando antes de caer en mora',
      });
    } else if (corteMora > inicioMs) {
      segmentos.push({
        desdeMs: inicioMs,
        hastaMs: corteMora,
        fase: 'DEBE',
        titulo: 'Debe vigente antes del vencimiento',
      });
    }
    segmentos.push({
      desdeMs: corteMora,
      hastaMs: finRealMs,
      fase: 'MORA',
      titulo: `En mora (${item.diasAtraso} días de atraso)`,
    });
  } else if (item.estado === 'PARCIAL') {
    if (primerAbonoMs && primerAbonoMs > inicioMs) {
      segmentos.push({
        desdeMs: inicioMs,
        hastaMs: Math.min(primerAbonoMs, finRealMs),
        fase: 'DEBE',
        titulo: 'Debe inicial (antes del 1er abono)',
      });
    }
    segmentos.push({
      desdeMs: primerAbonoMs ? Math.min(primerAbonoMs, finRealMs) : inicioMs,
      hastaMs: finRealMs,
      fase: 'ABONANDO',
      titulo: 'Abonando activamente',
    });
  } else {
    segmentos.push({
      desdeMs: inicioMs,
      hastaMs: finRealMs,
      fase: 'DEBE',
      titulo: 'Pendiente sin abonos aún',
    });
  }

  const finProyectadoMs =
    item.estado === 'PAGADO' || item.estado === 'CASTIGADO'
      ? finRealMs
      : Math.max(finRealMs, finEstimadoMs);

  return { segmentos, finRealMs, finProyectadoMs };
}

type TipoEventoDia = 'INICIO' | 'ABONO' | 'PAGADO' | 'CUOTA_VENCIDA' | 'CUOTA_PENDIENTE';

interface EventoDia {
  id: string;
  fechaKey: string;
  tipo: TipoEventoDia;
  item: LineaTiempoItem;
  monto?: number;
  cuotaNumero?: number;
  metodoPago?: string;
}

const ESTILO_EVENTO_DIA: Record<
  TipoEventoDia,
  { chip: string; dot: string; etiqueta: string }
> = {
  INICIO: {
    chip: 'bg-indigo-50 text-indigo-800 ring-indigo-200 hover:bg-indigo-100',
    dot: 'bg-indigo-600',
    etiqueta: 'Inicio deuda',
  },
  ABONO: {
    chip: 'bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100',
    dot: 'bg-emerald-500',
    etiqueta: 'Abonó',
  },
  PAGADO: {
    chip: 'bg-emerald-600 text-white ring-emerald-700 hover:bg-emerald-700',
    dot: 'bg-white',
    etiqueta: 'Pagó total ✓',
  },
  CUOTA_VENCIDA: {
    chip: 'bg-rose-50 text-rose-800 ring-rose-200 hover:bg-rose-100',
    dot: 'bg-rose-500',
    etiqueta: 'Cuota vencida',
  },
  CUOTA_PENDIENTE: {
    chip: 'bg-amber-50 text-amber-800 ring-amber-200 hover:bg-amber-100',
    dot: 'bg-amber-500',
    etiqueta: 'Vence cuota',
  },
};

function obtenerMesActualBogota(): { anio: number; mes: number } {
  const key = toBogotaDateKey(new Date());
  const [y, m] = key.split('-').map(Number);
  return { anio: y, mes: m - 1 };
}

function moverMes(cursor: { anio: number; mes: number }, delta: number): { anio: number; mes: number } {
  const d = new Date(Date.UTC(cursor.anio, cursor.mes + delta, 1));
  return { anio: d.getUTCFullYear(), mes: d.getUTCMonth() };
}

function generarMarcasMeses(inicioMs: number, finMs: number): { label: string; pct: number }[] {
  const marcas: { label: string; pct: number }[] = [];
  const total = Math.max(1, finMs - inicioMs);
  const dInicio = new Date(inicioMs);
  // 00:00 America/Bogota (05:00 UTC) del primer día del mes
  let cursor = new Date(Date.UTC(dInicio.getUTCFullYear(), dInicio.getUTCMonth(), 1, 5, 0, 0));
  if (cursor.getTime() < inicioMs) {
    cursor = new Date(Date.UTC(dInicio.getUTCFullYear(), dInicio.getUTCMonth() + 1, 1, 5, 0, 0));
  }
  while (cursor.getTime() <= finMs) {
    const pct = ((cursor.getTime() - inicioMs) / total) * 100;
    marcas.push({
      label: `${MESES_CORTO[cursor.getUTCMonth()]} ${String(cursor.getUTCFullYear()).slice(-2)}`,
      pct,
    });
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1, 5, 0, 0));
  }
  return marcas;
}

/** Alinea etiquetas cerca de los bordes de la pista para que no queden recortadas. */
function transformEtiqueta(pct: number): string {
  if (pct < 6) return 'translateX(0)';
  if (pct > 94) return 'translateX(-100%)';
  return 'translateX(-50%)';
}

/**
 * Ubica etiquetas de fechas dentro del ancho real de la pista:
 * - Mantiene cada etiqueta dentro de los bordes (sin recortes).
 * - Descarta las que se solaparían con la anterior, conservando la densidad máxima legible.
 */
function distribuirEtiquetas<T extends { label: string; pct: number }>(
  marcas: T[],
  anchoPista: number,
): Array<T & { centroPx: number }> {
  if (anchoPista <= 0) return [];
  const separacionMinima = 10;
  const visibles: Array<T & { centroPx: number }> = [];
  let bordeDerechoPrevio = -Infinity;

  for (const marca of marcas) {
    const anchoEtiqueta = Math.max(22, marca.label.length * 6.6);
    const mitad = Math.min(anchoEtiqueta / 2, anchoPista / 2);
    const centro = Math.min(
      Math.max((marca.pct / 100) * anchoPista, mitad),
      anchoPista - mitad,
    );
    if (centro - mitad < bordeDerechoPrevio + separacionMinima) continue;
    visibles.push({ ...marca, centroPx: centro });
    bordeDerechoPrevio = centro + mitad;
  }

  return visibles;
}

interface HoverTimeline {
  item: LineaTiempoItem;
  pct: number;
  ms: number;
  clientX: number;
  clientY: number;
  eventoDirecto?: {
    tipo: 'INICIO' | 'ABONO' | 'PAGADO' | 'CUOTA_VENCIDA' | 'CUOTA_PENDIENTE';
    titulo: string;
    detalle: string;
    monto?: number;
  };
}

function resumirHoverEnFecha(
  hover: HoverTimeline,
  ahoraMs: number,
  ventana: { inicioMs: number; finMs: number },
  segmentos: SegmentoBarra[],
) {
  const { item, ms, pct } = hover;
  const inicioMs = new Date(item.fechaInicio).getTime();
  const finEstMs = new Date(item.fechaFinEstimada).getTime();
  const spanMs = Math.max(1, ventana.finMs - ventana.inicioMs);

  const abonadoHasta = Math.min(
    item.montoTotal,
    item.abonos
      .filter((a) => new Date(a.fecha).getTime() <= ms)
      .reduce((s, a) => s + a.monto, 0),
  );
  const saldoEnFecha = Math.max(0, item.montoTotal - abonadoHasta);
  const pctEnFecha = calcularPorcentajeCobro(abonadoHasta, item.montoTotal, saldoEnFecha);

  // Detectar fase exacta en la fecha del cursor
  let faseTexto = 'Pendiente';
  let faseColor = 'bg-amber-100 text-amber-800 ring-amber-200';
  if (ms < inicioMs) {
    faseTexto = 'Antes del crédito';
    faseColor = 'bg-slate-100 text-slate-600 ring-slate-200';
  } else if (item.estado === 'PAGADO' && item.fechaPagoFinal && ms >= new Date(item.fechaPagoFinal).getTime()) {
    faseTexto = 'Pagado completo ✓';
    faseColor = 'bg-emerald-100 text-emerald-800 ring-emerald-200';
  } else if (item.estado === 'CASTIGADO' && item.fechaCastigo && ms >= new Date(item.fechaCastigo).getTime()) {
    faseTexto = 'Castigado';
    faseColor = 'bg-slate-200 text-slate-700 ring-slate-300';
  } else if (ms > ahoraMs && ms <= finEstMs) {
    faseTexto = 'Cuotas futuras proyectadas';
    faseColor = 'bg-slate-100 text-slate-700 ring-slate-200';
  } else if (ms > Math.max(ahoraMs, finEstMs)) {
    faseTexto = 'Posterior al vencimiento';
    faseColor = 'bg-slate-100 text-slate-600 ring-slate-200';
  } else {
    const seg = segmentos.find((s) => ms >= s.desdeMs && ms <= s.hastaMs);
    if (seg) {
      faseTexto = ESTILOS_FASE[seg.fase].label;
      if (seg.fase === 'ABONANDO') faseColor = 'bg-sky-100 text-sky-800 ring-sky-200';
      else if (seg.fase === 'MORA') faseColor = 'bg-rose-100 text-rose-800 ring-rose-200';
      else if (seg.fase === 'PAGADO') faseColor = 'bg-emerald-100 text-emerald-800 ring-emerald-200';
      else if (seg.fase === 'CASTIGADO') faseColor = 'bg-slate-200 text-slate-700 ring-slate-300';
    }
  }

  // Si no hay eventoDirecto fijado al pasar sobre un pin, buscar el pin más cercano (±2.5%)
  let evento = hover.eventoDirecto;
  if (!evento) {
    let mejorDist = 2.6;
    const inicioPct = ((inicioMs - ventana.inicioMs) / spanMs) * 100;
    if (Math.abs(inicioPct - pct) < mejorDist) {
      mejorDist = Math.abs(inicioPct - pct);
      evento = {
        tipo: 'INICIO',
        titulo: `Inicio deuda · ${formatFecha(item.fechaInicio)}`,
        detalle: `Capital ${formatCOP(item.montoCapital)} · ${item.cuotas.length} cuota(s)`,
        monto: item.montoCapital,
      };
    }
    item.abonos.forEach((abono, idx) => {
      const aMs = new Date(abono.fecha).getTime();
      const aPct = ((aMs - ventana.inicioMs) / spanMs) * 100;
      const dist = Math.abs(aPct - pct);
      if (dist < mejorDist) {
        mejorDist = dist;
        const esFinal = item.estado === 'PAGADO' && idx === item.abonos.length - 1;
        evento = {
          tipo: esFinal ? 'PAGADO' : 'ABONO',
          titulo: `${esFinal ? 'Pago final ✓' : 'Abono recibido'} · ${formatFecha(abono.fecha)}`,
          detalle: `${ETIQUETAS_METODO[abono.metodoPago] ?? abono.metodoPago}${
            abono.referencia ? ` · Ref: ${abono.referencia}` : ''
          }`,
          monto: abono.monto,
        };
      }
    });
    for (const cuota of item.cuotas) {
      if (cuota.estado === 'PAGADA') continue;
      const cMs = new Date(cuota.fechaVencimiento).getTime();
      const cPct = ((cMs - ventana.inicioMs) / spanMs) * 100;
      const dist = Math.abs(cPct - pct);
      if (dist < mejorDist) {
        mejorDist = dist;
        const vencida = cuota.estado === 'VENCIDA';
        evento = {
          tipo: vencida ? 'CUOTA_VENCIDA' : 'CUOTA_PENDIENTE',
          titulo: `Cuota #${cuota.numero} (${vencida ? 'Vencida' : 'Por vencer'})`,
          detalle: `Vence ${formatFecha(cuota.fechaVencimiento)}`,
          monto: cuota.monto,
        };
      }
    }
  }

  const diffDias = Math.round((ms - ahoraMs) / DAY_MS);
  const referenciaHoy =
    diffDias === 0
      ? 'Hoy'
      : diffDias > 0
        ? `En ${diffDias} día${diffDias === 1 ? '' : 's'}`
        : `Hace ${Math.abs(diffDias)} día${Math.abs(diffDias) === 1 ? '' : 's'}`;

  return {
    fechaTexto: formatFecha(new Date(ms)),
    referenciaHoy,
    faseTexto,
    faseColor,
    abonadoHasta,
    saldoEnFecha,
    pctEnFecha,
    evento,
  };
}

export function CalendarioLineaTiempo({
  compacto = false,
  linkCompleto,
}: {
  compacto?: boolean;
  linkCompleto?: string;
}) {
  const [vista, setVista] = useState<VistaCalendario>('timeline');
  const [zoom, setZoom] = useState<ZoomTimeline>('ciclo');
  const [orden, setOrden] = useState<OrdenTimeline>('cronologico');
  const [mesCursor, setMesCursor] = useState(obtenerMesActualBogota);
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('TODOS');
  const [busqueda, setBusqueda] = useState('');
  const [seleccionado, setSeleccionado] = useState<LineaTiempoItem | null>(null);
  const [diaSeleccionado, setDiaSeleccionado] = useState<string>(() => toBogotaDateKey(new Date()));
  const [creditoAbono, setCreditoAbono] = useState<CreditoDetalle | null>(null);
  const [cargandoAbonoId, setCargandoAbonoId] = useState<number | null>(null);
  const [errorAbono, setErrorAbono] = useState('');
  const [hoverTimeline, setHoverTimeline] = useState<HoverTimeline | null>(null);
  const [pistaHeaderEl, setPistaHeaderEl] = useState<HTMLDivElement | null>(null);
  const [anchoPista, setAnchoPista] = useState(0);

  const consulta = useQuery({
    queryKey: ['linea-tiempo'],
    queryFn: async () => {
      const resp = await apiRequest<{ data: LineaTiempoRespuesta }>('/reportes/linea-tiempo');
      return resp.data;
    },
  });

  const items = consulta.data?.items ?? [];
  const ahoraMs = useMemo(
    () => (consulta.data?.generadoEn ? new Date(consulta.data.generadoEn).getTime() : Date.now()),
    [consulta.data?.generadoEn],
  );
  const hoyKey = useMemo(() => toBogotaDateKey(new Date(ahoraMs)), [ahoraMs]);

  const conteos = useMemo(() => {
    const base: Record<FiltroEstado, number> = {
      TODOS: items.length,
      PENDIENTE: 0,
      PARCIAL: 0,
      EN_MORA: 0,
      PAGADO: 0,
      CASTIGADO: 0,
    };
    for (const item of items) {
      base[item.estado] += 1;
    }
    return base;
  }, [items]);

  const itemsFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtrados = items.filter((item) => {
      if (filtroEstado !== 'TODOS' && item.estado !== filtroEstado) return false;
      if (!q) return true;
      return (
        item.clienteNombre.toLowerCase().includes(q) ||
        item.documento.toLowerCase().includes(q) ||
        String(item.creditoId).includes(q)
      );
    });
    if (orden === 'credito') {
      return [...filtrados].sort((a, b) => a.creditoId - b.creditoId);
    }
    if (orden === 'prioridad') {
      const peso: Record<EstadoCredito, number> = {
        EN_MORA: 0,
        PENDIENTE: 1,
        PARCIAL: 2,
        PAGADO: 3,
        CASTIGADO: 4,
      };
      return [...filtrados].sort(
        (a, b) =>
          peso[a.estado] - peso[b.estado] ||
          b.diasAtraso - a.diasAtraso ||
          b.saldo - a.saldo ||
          a.creditoId - b.creditoId,
      );
    }
    return filtrados;
  }, [items, filtroEstado, busqueda, orden]);

  // Calcular ventana temporal para el timeline en hora Colombia (UTC-5)
  const ventana = useMemo(() => {
    if (zoom === 'mes') {
      const inicio = Date.UTC(mesCursor.anio, mesCursor.mes, 1, 5, 0, 0);
      const fin = Date.UTC(mesCursor.anio, mesCursor.mes + 1, 1, 4, 59, 59);
      return { inicioMs: inicio, finMs: fin };
    }
    if (zoom === 'trimestre') {
      const inicio = Date.UTC(mesCursor.anio, mesCursor.mes - 1, 1, 5, 0, 0);
      const fin = Date.UTC(mesCursor.anio, mesCursor.mes + 2, 1, 4, 59, 59);
      return { inicioMs: inicio, finMs: fin };
    }
    // ciclo completo
    if (itemsFiltrados.length === 0) {
      const inicio = Date.UTC(mesCursor.anio, mesCursor.mes - 2, 1, 5, 0, 0);
      const fin = Date.UTC(mesCursor.anio, mesCursor.mes + 2, 1, 4, 59, 59);
      return { inicioMs: inicio, finMs: fin };
    }
    let minMs = ahoraMs - 30 * DAY_MS;
    let maxMs = ahoraMs + 30 * DAY_MS;
    for (const item of itemsFiltrados) {
      const s = new Date(item.fechaInicio).getTime();
      const e = new Date(item.fechaFinEstimada).getTime();
      const p = item.fechaPagoFinal ? new Date(item.fechaPagoFinal).getTime() : ahoraMs;
      if (s < minMs) minMs = s;
      if (e > maxMs) maxMs = e;
      if (p > maxMs) maxMs = p;
    }
    return {
      inicioMs: minMs - 5 * DAY_MS,
      finMs: maxMs + 5 * DAY_MS,
    };
  }, [zoom, mesCursor, itemsFiltrados, ahoraMs]);

  const marcasMeses = useMemo(
    () => generarMarcasMeses(ventana.inicioMs, ventana.finMs),
    [ventana.inicioMs, ventana.finMs],
  );

  // Mide el ancho real de la pista (también cuando el timeline aparece tras cargar datos).
  useEffect(() => {
    if (!pistaHeaderEl) {
      setAnchoPista(0);
      return;
    }
    const medir = () => setAnchoPista(pistaHeaderEl.clientWidth);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(pistaHeaderEl);
    return () => ro.disconnect();
  }, [pistaHeaderEl]);

  const marcasDias = useMemo(() => {
    if (zoom !== 'mes') return [];
    const totalDias = new Date(Date.UTC(mesCursor.anio, mesCursor.mes + 1, 0)).getUTCDate();
    const span = Math.max(1, ventana.finMs - ventana.inicioMs);
    const marcas: { dia: number; label: string; pct: number }[] = [];
    for (let d = 1; d <= totalDias; d += 1) {
      if (d === 1 || d % 5 === 0 || d === totalDias) {
        const ms = Date.UTC(mesCursor.anio, mesCursor.mes, d, 5, 0, 0);
        marcas.push({
          dia: d,
          label: `${d} ${MESES_CORTO[mesCursor.mes]}`,
          pct: ((ms - ventana.inicioMs) / span) * 100,
        });
      }
    }
    return marcas;
  }, [zoom, mesCursor, ventana]);

  const marcasCabecera = useMemo(() => {
    const base =
      zoom === 'mes'
        ? marcasDias.map((m) => ({ key: `dia-${m.dia}`, label: m.label, pct: m.pct }))
        : marcasMeses.map((m, idx) => ({ key: `mes-${idx}`, label: m.label, pct: m.pct }));
    return distribuirEtiquetas(base, anchoPista);
  }, [zoom, marcasDias, marcasMeses, anchoPista]);

  const hoyPct = useMemo(() => {
    const total = Math.max(1, ventana.finMs - ventana.inicioMs);
    return ((ahoraMs - ventana.inicioMs) / total) * 100;
  }, [ahoraMs, ventana]);

  // Eventos indexados por día YYYY-MM-DD para vista Calendario mensual
  const eventosPorDia = useMemo(() => {
    const mapa = new Map<string, EventoDia[]>();
    const agregar = (ev: EventoDia) => {
      const lista = mapa.get(ev.fechaKey);
      if (lista) lista.push(ev);
      else mapa.set(ev.fechaKey, [ev]);
    };

    for (const item of itemsFiltrados) {
      agregar({
        id: `ini-${item.creditoId}`,
        fechaKey: toBogotaDateKey(item.fechaInicio),
        tipo: 'INICIO',
        item,
        monto: item.montoCapital,
      });

      const pagoFinalKey = item.fechaPagoFinal ? toBogotaDateKey(item.fechaPagoFinal) : null;
      item.abonos.forEach((abono, idx) => {
        const key = toBogotaDateKey(abono.fecha);
        const esPagoTotal =
          item.estado === 'PAGADO' &&
          pagoFinalKey === key &&
          idx === item.abonos.length - 1;
        agregar({
          id: `ab-${abono.id}`,
          fechaKey: key,
          tipo: esPagoTotal ? 'PAGADO' : 'ABONO',
          item,
          monto: abono.monto,
          metodoPago: abono.metodoPago,
        });
      });

      for (const cuota of item.cuotas) {
        if (cuota.estado === 'PAGADA') continue;
        agregar({
          id: `cuota-${cuota.id}`,
          fechaKey: toBogotaDateKey(cuota.fechaVencimiento),
          tipo: cuota.estado === 'VENCIDA' ? 'CUOTA_VENCIDA' : 'CUOTA_PENDIENTE',
          item,
          monto: cuota.monto,
          cuotaNumero: cuota.numero,
        });
      }
    }
    return mapa;
  }, [itemsFiltrados]);

  const celdasCalendario = useMemo(() => {
    const primerDia = new Date(Date.UTC(mesCursor.anio, mesCursor.mes, 1));
    // Lunes=0 .. Domingo=6
    const offsetInicio = (primerDia.getUTCDay() + 6) % 7;
    const totalDias = new Date(Date.UTC(mesCursor.anio, mesCursor.mes + 1, 0)).getUTCDate();
    const celdas: Array<{ fechaKey: string | null; dia: number | null }> = [];
    for (let i = 0; i < offsetInicio; i += 1) celdas.push({ fechaKey: null, dia: null });
    for (let d = 1; d <= totalDias; d += 1) {
      const mStr = String(mesCursor.mes + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      celdas.push({ fechaKey: `${mesCursor.anio}-${mStr}-${dStr}`, dia: d });
    }
    while (celdas.length % 7 !== 0) celdas.push({ fechaKey: null, dia: null });
    return celdas;
  }, [mesCursor]);

  async function abrirRegistrarAbono(creditoId: number) {
    setCargandoAbonoId(creditoId);
    setErrorAbono('');
    try {
      const resp = await apiRequest<{ data: CreditoDetalle }>(`/creditos/${creditoId}`);
      setSeleccionado(null);
      setCreditoAbono(resp.data);
    } catch (err) {
      setErrorAbono(err instanceof Error ? err.message : 'No se pudo cargar el crédito.');
    } finally {
      setCargandoAbonoId(null);
    }
  }

  function pctEnVentana(ms: number): number {
    const total = Math.max(1, ventana.finMs - ventana.inicioMs);
    return ((ms - ventana.inicioMs) / total) * 100;
  }

  const eventosDiaActivo = eventosPorDia.get(diaSeleccionado) ?? [];

  return (
    <section className={`${cardClass} overflow-hidden`}>
      {/* Cabecera del módulo */}
      <div className="border-b border-slate-200/80 bg-gradient-to-r from-slate-50 via-white to-indigo-50/40 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-600/20">
                <IconCalendar className="h-4 w-4" />
              </span>
              <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                Calendario & Línea de Tiempo de Clientes
              </h2>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200/80">
                {items.length} crédito(s)
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Visualiza con colores cada persona desde que adquiere la deuda hasta que abona, entra en mora o paga por completo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Selector de vista */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 ring-1 ring-slate-200/80">
              <button
                type="button"
                onClick={() => setVista('timeline')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  vista === 'timeline'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Línea de tiempo
              </button>
              <button
                type="button"
                onClick={() => setVista('calendario')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  vista === 'calendario'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Calendario mensual
              </button>
            </div>

            {linkCompleto && (
              <Link to={linkCompleto} className={btnPequeno}>
                Expandir agenda →
              </Link>
            )}
          </div>
        </div>

        {/* Barra de controles: búsqueda, zoom / mes y filtros por color */}
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-xs">
              <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar persona, cédula o #crédito…"
                className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/10"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {vista === 'timeline' && (
                <>
                  <select
                    aria-label="Orden de la línea de tiempo"
                    value={orden}
                    onChange={(e) => setOrden(e.target.value as OrdenTimeline)}
                    className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="cronologico">Orden: Cronológico</option>
                    <option value="prioridad">Orden: Urgentes primero</option>
                    <option value="credito">Orden: Crédito #1 → N</option>
                  </select>
                  <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm">
                    {(
                      [
                        { id: 'ciclo', label: 'Todo el ciclo' },
                        { id: 'trimestre', label: '3 meses' },
                        { id: 'mes', label: 'Mes' },
                      ] as const
                    ).map((op) => (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setZoom(op.id)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                          zoom === op.id
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {(vista === 'calendario' || zoom !== 'ciclo') && (
                <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setMesCursor((m) => moverMes(m, -1))}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                    aria-label="Mes anterior"
                  >
                    <IconChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="min-w-[110px] px-2 text-center text-xs font-bold text-slate-800">
                    {MESES_LARGO[mesCursor.mes]} {mesCursor.anio}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMesCursor((m) => moverMes(m, 1))}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                    aria-label="Mes siguiente"
                  >
                    <IconChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMesCursor(obtenerMesActualBogota())}
                    className="ml-0.5 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Hoy
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Chips de segmentación por estado */}
          <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
            {(
              [
                { id: 'TODOS', label: 'Todos', dot: 'bg-slate-500' },
                { id: 'PENDIENTE', label: 'Debe (Pendiente)', dot: 'bg-amber-400' },
                { id: 'PARCIAL', label: 'Abonando', dot: 'bg-sky-500' },
                { id: 'EN_MORA', label: 'En mora', dot: 'bg-rose-500' },
                { id: 'PAGADO', label: 'Pagados', dot: 'bg-emerald-500' },
                { id: 'CASTIGADO', label: 'Castigados', dot: 'bg-slate-400' },
              ] as const
            ).map((chip) => {
              const activo = filtroEstado === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFiltroEstado(chip.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    activo
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${chip.dot}`} />
                  <span>{chip.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                      activo ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {conteos[chip.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Leyenda de colores super visible */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-white/90 px-3 py-2 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/80">
            <span className="font-bold uppercase tracking-wider text-slate-400">Colores:</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" /> Inicio deuda
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-amber-400" /> Debe / Pendiente
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-sky-500" /> Abonando
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-emerald-500" /> Abono / Pagó total
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-rose-500" /> En mora / Cuota vencida
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm border border-dashed border-slate-400 bg-slate-100" /> Cuotas futuras
            </span>
          </div>
        </div>
      </div>

      {/* Contenido */}
      {consulta.isLoading ? (
        <div className="p-6 text-center text-sm text-slate-500">
          Cargando línea de tiempo de clientes…
        </div>
      ) : consulta.isError ? (
        <div className="p-6 text-sm text-rose-600">
          No se pudo cargar la línea de tiempo.
        </div>
      ) : itemsFiltrados.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500">
          No hay créditos que coincidan con el filtro seleccionado.
        </div>
      ) : vista === 'timeline' ? (
        <div>
          {/* Vista móvil: tarjetas de línea de tiempo por persona */}
          <div className="divide-y divide-slate-100 md:hidden">
            {itemsFiltrados.map((item, indiceFila) => {
              const { segmentos, finRealMs, finProyectadoMs } = construirSegmentos(item, ahoraMs);
              const minM = new Date(item.fechaInicio).getTime();
              const span = Math.max(DAY_MS, finProyectadoMs - minM);
              const posPct = (ms: number) => Math.max(0, Math.min(100, ((ms - minM) / span) * 100));
              const pctProgreso = calcularPorcentajeCobro(
                item.abonado,
                item.montoTotal,
                item.saldo,
              );

              return (
                <article
                  key={item.creditoId}
                  onClick={() => setSeleccionado(item)}
                  className="cursor-pointer space-y-3 p-4 transition hover:bg-slate-50/70"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold tabular-nums text-slate-600">
                        {indiceFila + 1}
                      </span>
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                        {inicialesNombre(item.clienteNombre)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {item.clienteNombre}
                        </p>
                        <p className="text-xs text-slate-500">
                          Créd. #{item.creditoId} · Inicio {formatFechaCorta(item.fechaInicio)} ·{' '}
                          <span className="font-semibold text-slate-700">{pctProgreso}%</span>
                        </p>
                      </div>
                    </div>
                    <EstadoBadge estado={item.estado} />
                  </div>

                  {/* Barra de línea de tiempo individual */}
                  <div className="space-y-1.5">
                    <div className="h-6 w-full rounded-lg bg-slate-100 px-2.5">
                      <div className="relative h-full w-full">
                        {/* Tramo futuro proyectado */}
                        {finProyectadoMs > finRealMs && (
                          <div
                            className="absolute top-1.5 h-3 rounded-r-full border border-dashed border-slate-300 bg-slate-50"
                            style={{
                              left: `${posPct(finRealMs)}%`,
                              width: `${Math.max(2, 100 - posPct(finRealMs))}%`,
                            }}
                          />
                        )}
                        {/* Segmentos de color */}
                        {segmentos.map((seg, idx) => {
                          const l = posPct(seg.desdeMs);
                          const r = posPct(seg.hastaMs);
                          return (
                            <div
                              key={`${item.creditoId}-mseg-${idx}`}
                              className={`absolute top-1.5 h-3 ${ESTILOS_FASE[seg.fase].bg} ${
                                idx === 0 ? 'rounded-l-full' : ''
                              } ${idx === segmentos.length - 1 ? 'rounded-r-full' : ''}`}
                              style={{ left: `${l}%`, width: `${Math.max(3, r - l)}%` }}
                            />
                          );
                        })}
                        {/* Punto inicio exacto en 0% */}
                        <span
                          className="absolute top-1 h-4 w-4 -translate-x-1/2 rounded-full bg-indigo-600 ring-2 ring-white"
                          style={{ left: '0%' }}
                        />
                        {/* Pines de abonos */}
                        {item.abonos.map((abono) => (
                          <span
                            key={abono.id}
                            className="absolute top-1 h-4 w-4 -translate-x-1/2 rotate-45 rounded-[3px] bg-emerald-500 ring-2 ring-white"
                            style={{ left: `${posPct(new Date(abono.fecha).getTime())}%` }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Debe: {formatFechaCorta(item.fechaInicio)}</span>
                      <span>
                        {item.abonos.length} abono(s) ·{' '}
                        <strong className="text-slate-800">
                          {item.estado === 'PAGADO'
                            ? `Pagó ${formatFechaCorta(item.fechaPagoFinal)}`
                            : `Saldo ${formatCOPCompact(item.saldo)}`}
                        </strong>
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Vista Desktop/Tablet: Gantt / Línea de Tiempo sincronizada */}
          <div className="relative hidden md:block">
            <div className="pro-scroll overflow-x-auto">
              <div className={compacto ? 'min-w-[600px]' : 'min-w-[740px]'}>
                {/* Encabezado de fechas */}
                <div className="flex border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <div
                    className={`sticky left-0 z-20 flex shrink-0 items-center gap-2 border-r border-slate-200 bg-slate-50 ${
                      compacto ? 'w-52 px-3' : 'w-60 px-3.5'
                    }`}
                  >
                    <span className="w-5 text-center">#</span>
                    <span>Persona / Crédito</span>
                  </div>
                  <div className={`flex-1 py-2 ${compacto ? 'px-4' : 'px-7'}`}>
                    <div ref={setPistaHeaderEl} className="relative h-8 w-full">
                      <div className="absolute inset-x-0 top-0 h-4">
                        {marcasCabecera.map((m) => (
                          <span
                            key={m.key}
                            className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-[10px] font-bold uppercase tracking-wide"
                            style={{ left: `${m.centroPx}px` }}
                          >
                            {m.label}
                          </span>
                        ))}
                      </div>
                      {hoyPct >= 0 && hoyPct <= 100 && !hoverTimeline && (
                        <span
                          className="absolute bottom-0 rounded-full bg-indigo-600 px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-white shadow-sm"
                          style={{ left: `${hoyPct}%`, transform: transformEtiqueta(hoyPct) }}
                        >
                          HOY
                        </span>
                      )}
                      {hoverTimeline && (
                        <span
                          className="pointer-events-none absolute bottom-0 z-30 whitespace-nowrap rounded-full bg-slate-900 px-2 py-0.5 text-[9px] font-extrabold leading-none text-white shadow"
                          style={{
                            left: `${hoverTimeline.pct}%`,
                            transform: transformEtiqueta(hoverTimeline.pct),
                          }}
                        >
                          {formatFechaCorta(new Date(hoverTimeline.ms))}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex w-28 shrink-0 items-center justify-end border-l border-slate-200 px-3 text-right">
                    Saldo
                  </div>
                </div>

                {/* Filas de personas */}
                <div className="divide-y divide-slate-100">
                  {(compacto ? itemsFiltrados.slice(0, 12) : itemsFiltrados).map((item, indiceFila) => {
                    const { segmentos, finRealMs, finProyectadoMs } = construirSegmentos(
                      item,
                      ahoraMs,
                    );
                    const pctProgreso = calcularPorcentajeCobro(
                      item.abonado,
                      item.montoTotal,
                      item.saldo,
                    );

                    const leftInicio = pctEnVentana(new Date(item.fechaInicio).getTime());
                    const leftFinReal = pctEnVentana(finRealMs);
                    const leftFinProyectado = pctEnVentana(finProyectadoMs);

                    const mostrarBarraProyectada =
                      leftFinProyectado > leftFinReal &&
                      leftFinProyectado > 0 &&
                      leftFinReal < 100;

                    const estaHover = hoverTimeline?.item.creditoId === item.creditoId;

                    const actualizarHover = (
                      e: React.MouseEvent<HTMLDivElement>,
                      eventoDirecto?: HoverTimeline['eventoDirecto'],
                      msFijo?: number,
                      pctFijo?: number,
                    ) => {
                      const trackEl = e.currentTarget.closest('[data-timeline-track]') as HTMLElement | null;
                      if (!trackEl) return;
                      const tRect = trackEl.getBoundingClientRect();
                      const pct =
                        pctFijo != null
                          ? Math.max(0, Math.min(100, pctFijo))
                          : Math.max(
                              0,
                              Math.min(100, ((e.clientX - tRect.left) / Math.max(1, tRect.width)) * 100),
                            );
                      const ms =
                        msFijo != null
                          ? msFijo
                          : ventana.inicioMs + (pct / 100) * (ventana.finMs - ventana.inicioMs);
                      setHoverTimeline({
                        item,
                        pct,
                        ms,
                        clientX: e.clientX,
                        clientY: e.clientY,
                        eventoDirecto,
                      });
                    };

                    return (
                      <div
                        key={item.creditoId}
                        onClick={() => setSeleccionado(item)}
                        onMouseLeave={() => {
                          if (estaHover) setHoverTimeline(null);
                        }}
                        className="group flex cursor-pointer items-center transition hover:bg-indigo-50/30"
                      >
                        {/* Columna persona sticky */}
                        <div
                          className={`sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-slate-200/80 bg-white py-3 group-hover:bg-indigo-50/30 ${
                            compacto ? 'w-52 px-3' : 'w-60 px-3.5'
                          }`}
                        >
                          <span className="w-5 shrink-0 text-center text-xs font-bold tabular-nums text-slate-400">
                            {indiceFila + 1}
                          </span>
                          <span
                            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              item.estado === 'PAGADO'
                                ? 'bg-emerald-100 text-emerald-800'
                                : item.estado === 'EN_MORA'
                                  ? 'bg-rose-100 text-rose-800'
                                  : item.estado === 'PARCIAL'
                                    ? 'bg-sky-100 text-sky-800'
                                    : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {inicialesNombre(item.clienteNombre)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {item.clienteNombre}
                            </p>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <span className="text-[10px] font-semibold text-slate-500">
                                Créd. #{item.creditoId}
                              </span>
                              <EstadoBadge estado={item.estado} />
                            </div>
                          </div>
                        </div>

                        {/* Pista temporal — mismo padding y caja interna relative que el encabezado */}
                        <div className={`h-14 flex-1 ${compacto ? 'px-4' : 'px-7'}`}>
                          <div
                            data-timeline-track
                            onMouseMove={(e) => actualizarHover(e)}
                            onMouseLeave={() => setHoverTimeline(null)}
                            className="relative h-full w-full"
                          >
                            {/* Guías verticales */}
                            {zoom === 'mes'
                              ? marcasDias.map((m) => (
                                  <div
                                    key={`grid-d-${m.dia}`}
                                    className="pointer-events-none absolute inset-y-0 border-l border-slate-100"
                                    style={{ left: `${m.pct}%` }}
                                  />
                                ))
                              : marcasMeses.map((m, idx) => (
                                  <div
                                    key={`grid-${idx}`}
                                    className="pointer-events-none absolute inset-y-0 border-l border-slate-100"
                                    style={{ left: `${m.pct}%` }}
                                  />
                                ))}

                            {/* Línea vertical de HOY */}
                            {hoyPct >= 0 && hoyPct <= 100 && (
                              <div
                                className="pointer-events-none absolute inset-y-0 z-10 border-l-2 border-dashed border-indigo-400/80"
                                style={{ left: `${hoyPct}%` }}
                              />
                            )}

                            {/* Crosshair del mouse siguiendo la fecha */}
                            {hoverTimeline && (
                              <div
                                className={`pointer-events-none absolute inset-y-0 z-20 border-l ${
                                  estaHover
                                    ? 'border-l-2 border-slate-900/75'
                                    : 'border-slate-300/80'
                                }`}
                                style={{ left: `${hoverTimeline.pct}%` }}
                              >
                                {estaHover && (
                                  <span className="absolute top-1/2 -left-[5px] h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-slate-900 ring-2 ring-white" />
                                )}
                              </div>
                            )}

                            {/* Tramo futuro proyectado */}
                            {mostrarBarraProyectada && (
                              <div
                                className="absolute top-1/2 h-3 -translate-y-1/2 rounded-r-full border border-dashed border-slate-300 bg-slate-100/80"
                                style={{
                                  left: `${Math.max(0, leftFinReal)}%`,
                                  width: `${Math.max(
                                    1,
                                    Math.min(100, leftFinProyectado) - Math.max(0, leftFinReal),
                                  )}%`,
                                }}
                              />
                            )}

                            {/* Segmentos coloreados */}
                            {segmentos.map((seg, idx) => {
                              const l = Math.max(0, pctEnVentana(seg.desdeMs));
                              const r = Math.min(100, pctEnVentana(seg.hastaMs));
                              if (r <= 0 || l >= 100 || r <= l) return null;
                              const estilo = ESTILOS_FASE[seg.fase];
                              return (
                                <div
                                  key={`${item.creditoId}-seg-${idx}`}
                                  className={`absolute top-1/2 h-3.5 -translate-y-1/2 shadow-sm transition-all ${estilo.bg} ${
                                    idx === 0 ? 'rounded-l-full' : ''
                                  } ${idx === segmentos.length - 1 ? 'rounded-r-full' : ''}`}
                                  style={{ left: `${l}%`, width: `${Math.max(0.8, r - l)}%` }}
                                />
                              );
                            })}

                            {/* Pin de Inicio deuda */}
                            {leftInicio >= -2 && leftInicio <= 102 && (
                              <div
                                onMouseMove={(e) => {
                                  e.stopPropagation();
                                  actualizarHover(
                                    e,
                                    {
                                      tipo: 'INICIO',
                                      titulo: `Inicio deuda · ${formatFecha(item.fechaInicio)}`,
                                      detalle: `Capital ${formatCOP(item.montoCapital)} · ${item.cuotas.length} cuota(s)`,
                                      monto: item.montoCapital,
                                    },
                                    new Date(item.fechaInicio).getTime(),
                                    leftInicio,
                                  );
                                }}
                                className="absolute top-1/2 z-10 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-600 shadow ring-2 ring-white transition-transform hover:scale-125"
                                style={{ left: `${Math.max(0, Math.min(100, leftInicio))}%` }}
                              />
                            )}

                            {/* Pines de Cuotas vencidas o futuras */}
                            {item.cuotas.map((cuota) => {
                              if (cuota.estado === 'PAGADA') return null;
                              const cuotaMs = new Date(cuota.fechaVencimiento).getTime();
                              const cPct = pctEnVentana(cuotaMs);
                              if (cPct < 0 || cPct > 100) return null;
                              const esVencida = cuota.estado === 'VENCIDA';
                              return (
                                <div
                                  key={`cpin-${cuota.id}`}
                                  onMouseMove={(e) => {
                                    e.stopPropagation();
                                    actualizarHover(
                                      e,
                                      {
                                        tipo: esVencida ? 'CUOTA_VENCIDA' : 'CUOTA_PENDIENTE',
                                        titulo: `Cuota #${cuota.numero} (${esVencida ? 'Vencida' : 'Por vencer'})`,
                                        detalle: `Vence ${formatFecha(cuota.fechaVencimiento)}`,
                                        monto: cuota.monto,
                                      },
                                      cuotaMs,
                                      cPct,
                                    );
                                  }}
                                  className={`absolute top-1/2 z-10 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[9px] font-bold shadow-sm transition-transform hover:scale-125 ${
                                    esVencida
                                      ? 'bg-rose-600 text-white ring-2 ring-white'
                                      : 'border-2 border-amber-400 bg-white text-amber-700'
                                  }`}
                                  style={{ left: `${cPct}%` }}
                                >
                                  {esVencida ? '!' : cuota.numero}
                                </div>
                              );
                            })}

                            {/* Pines de Abonos */}
                            {item.abonos.map((abono, idx) => {
                              const abonoMs = new Date(abono.fecha).getTime();
                              const aPct = pctEnVentana(abonoMs);
                              if (aPct < 0 || aPct > 100) return null;
                              const esPagoFinal =
                                item.estado === 'PAGADO' && idx === item.abonos.length - 1;
                              return (
                                <div
                                  key={`apin-${abono.id}`}
                                  onMouseMove={(e) => {
                                    e.stopPropagation();
                                    actualizarHover(
                                      e,
                                      {
                                        tipo: esPagoFinal ? 'PAGADO' : 'ABONO',
                                        titulo: `${esPagoFinal ? 'Pago final ✓' : 'Abono recibido'} · ${formatFecha(abono.fecha)}`,
                                        detalle: `${ETIQUETAS_METODO[abono.metodoPago] ?? abono.metodoPago}${
                                          abono.referencia ? ` · Ref: ${abono.referencia}` : ''
                                        }`,
                                        monto: abono.monto,
                                      },
                                      abonoMs,
                                      aPct,
                                    );
                                  }}
                                  className="absolute top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 transition-transform hover:scale-110"
                                  style={{ left: `${aPct}%` }}
                                >
                                  {esPagoFinal ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow ring-2 ring-white">
                                      ✓ {formatCOPCompact(abono.monto)}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm ring-2 ring-white">
                                      +{formatCOPCompact(abono.monto)}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Columna resumen derecha */}
                        <div className="w-28 shrink-0 border-l border-slate-200/80 px-3 py-3 text-right">
                          <p className="text-xs font-bold tabular-nums text-slate-900">
                            {item.estado === 'PAGADO' ? 'Saldado' : formatCOP(item.saldo)}
                          </p>
                          <div className="mt-1 flex items-center justify-end gap-1.5">
                            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  item.estado === 'PAGADO'
                                    ? 'bg-emerald-500'
                                    : item.estado === 'EN_MORA'
                                      ? 'bg-rose-500'
                                      : 'bg-sky-500'
                                }`}
                                style={{ width: `${pctProgreso}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-semibold tabular-nums text-slate-500">
                              {pctProgreso}%
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            {compacto && itemsFiltrados.length > 12 && linkCompleto && (
              <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-center">
                <Link
                  to={linkCompleto}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Ver los {itemsFiltrados.length} créditos en la agenda completa →
                </Link>
              </div>
            )}

            {/* Tooltip flotante dinámico renderizado en portal para que NUNCA se corte */}
            {hoverTimeline &&
              typeof document !== 'undefined' &&
              createPortal(
                (() => {
                  const { segmentos } = construirSegmentos(hoverTimeline.item, ahoraMs);
                  const info = resumirHoverEnFecha(hoverTimeline, ahoraMs, ventana, segmentos);
                  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
                  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
                  const cardW = Math.min(276, vw - 16);
                  const estH = info.evento ? 236 : 184;
                  const flipLeft = hoverTimeline.clientX + cardW + 24 > vw;
                  const flipUp = hoverTimeline.clientY + estH + 20 > vh;
                  const leftPx = Math.max(
                    8,
                    Math.min(
                      vw - cardW - 8,
                      flipLeft ? hoverTimeline.clientX - cardW - 14 : hoverTimeline.clientX + 16,
                    ),
                  );
                  const topPx = Math.max(
                    8,
                    Math.min(
                      vh - estH - 8,
                      flipUp ? hoverTimeline.clientY - estH - 12 : hoverTimeline.clientY + 14,
                    ),
                  );

                  return (
                    <div
                      className="pointer-events-none fixed z-[9999] rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-2xl backdrop-blur"
                      style={{ left: `${leftPx}px`, top: `${topPx}px`, width: `${cardW}px` }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900">
                          {info.fechaTexto}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {info.referenciaHoy}
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-slate-800">
                          {hoverTimeline.item.clienteNombre}
                        </p>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${info.faseColor}`}
                        >
                          {info.faseTexto}
                        </span>
                      </div>

                      <dl className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
                        <div>
                          <dt className="text-[10px] font-semibold uppercase text-slate-400">
                            Abonado a la fecha
                          </dt>
                          <dd className="font-extrabold tabular-nums text-emerald-600">
                            {formatCOP(info.abonadoHasta)}
                          </dd>
                        </div>
                        <div className="text-right">
                          <dt className="text-[10px] font-semibold uppercase text-slate-400">
                            Saldo a la fecha
                          </dt>
                          <dd className="font-extrabold tabular-nums text-slate-900">
                            {formatCOP(info.saldoEnFecha)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] font-semibold uppercase text-slate-400">
                            Total deuda
                          </dt>
                          <dd className="font-bold tabular-nums text-slate-700">
                            {formatCOP(hoverTimeline.item.montoTotal)}
                          </dd>
                        </div>
                        <div className="text-right">
                          <dt className="text-[10px] font-semibold uppercase text-slate-400">
                            Avance
                          </dt>
                          <dd className="font-bold tabular-nums text-indigo-600">
                            {info.pctEnFecha}%
                          </dd>
                        </div>
                      </dl>

                      {info.evento && (
                        <div
                          className={`mt-2.5 rounded-xl p-2 text-[11px] ring-1 ${
                            info.evento.tipo === 'CUOTA_VENCIDA'
                              ? 'bg-rose-50 text-rose-800 ring-rose-200'
                              : info.evento.tipo === 'CUOTA_PENDIENTE'
                                ? 'bg-amber-50 text-amber-800 ring-amber-200'
                                : info.evento.tipo === 'INICIO'
                                  ? 'bg-indigo-50 text-indigo-800 ring-indigo-200'
                                  : 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-bold">
                            <span className="truncate">{info.evento.titulo}</span>
                            {info.evento.monto != null && (
                              <span className="shrink-0 tabular-nums">
                                {formatCOP(info.evento.monto)}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[10px] opacity-85">{info.evento.detalle}</p>
                        </div>
                      )}

                      <p className="mt-2 text-center text-[10px] font-medium text-slate-400">
                        Haz clic en la fila para ver historial o abonar
                      </p>
                    </div>
                  );
                })(),
                document.body,
              )}
          </div>
        </div>
      ) : (
        /* VISTA CALENDARIO MENSUAL */
        <div className="grid gap-0 lg:grid-cols-12">
          <div className="p-3 sm:p-4 lg:col-span-8">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {DIAS_SEMANA.map((dia) => (
                <div key={dia} className="py-1.5">
                  {dia}
                </div>
              ))}
            </div>
            <div className="mt-1 grid grid-cols-7 gap-1 sm:gap-1.5">
              {celdasCalendario.map((celda, idx) => {
                if (!celda.fechaKey || !celda.dia) {
                  return <div key={`empty-${idx}`} className="min-h-[68px] rounded-xl bg-slate-50/50 sm:min-h-[88px]" />;
                }
                const eventos = eventosPorDia.get(celda.fechaKey) ?? [];
                const esHoy = celda.fechaKey === hoyKey;
                const esSeleccionado = celda.fechaKey === diaSeleccionado;

                return (
                  <button
                    key={celda.fechaKey}
                    type="button"
                    onClick={() => setDiaSeleccionado(celda.fechaKey!)}
                    className={`flex min-h-[60px] min-w-0 flex-col overflow-hidden rounded-xl border p-1.5 text-left transition sm:min-h-[88px] sm:p-2 ${
                      esSeleccionado
                        ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-500/20'
                        : esHoy
                          ? 'border-indigo-300 bg-white'
                          : 'border-slate-200/80 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                          esHoy ? 'bg-indigo-600 text-white' : 'text-slate-700'
                        }`}
                      >
                        {celda.dia}
                      </span>
                      {eventos.length > 0 && (
                        <span className="text-[10px] font-semibold text-slate-400">
                          {eventos.length}
                        </span>
                      )}
                    </div>

                    {/* Desktop chips */}
                    <div className="mt-1 hidden space-y-1 sm:block">
                      {eventos.slice(0, 2).map((ev) => {
                        const estilo = ESTILO_EVENTO_DIA[ev.tipo];
                        return (
                          <div
                            key={ev.id}
                            className={`flex items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${estilo.chip}`}
                          >
                            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${estilo.dot}`} />
                            <span className="truncate">{ev.item.clienteNombre.split(' ')[0]}</span>
                          </div>
                        );
                      })}
                      {eventos.length > 2 && (
                        <p className="px-1 text-[10px] font-semibold text-slate-500">
                          +{eventos.length - 2} más
                        </p>
                      )}
                    </div>

                    {/* Mobile dots */}
                    {eventos.length > 0 && (
                      <div className="mt-auto flex flex-wrap gap-1 pt-1 sm:hidden">
                        {eventos.slice(0, 4).map((ev) => (
                          <span
                            key={ev.id}
                            className={`h-2 w-2 rounded-full ${
                              ev.tipo === 'PAGADO' ? 'bg-emerald-600' : ESTILO_EVENTO_DIA[ev.tipo].dot
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Panel lateral de agenda del día */}
          <aside className="border-t border-slate-200/80 bg-slate-50/60 p-4 lg:col-span-4 lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Movimientos del día
                </p>
                <h3 className="text-sm font-bold text-slate-900">
                  {formatFecha(`${diaSeleccionado}T12:00:00Z`)}
                </h3>
              </div>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                {eventosDiaActivo.length} evento(s)
              </span>
            </div>

            {eventosDiaActivo.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
                Sin inicios, vencimientos ni abonos registrados este día. Selecciona otro día con colores.
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {eventosDiaActivo.map((ev) => {
                  const estilo = ESTILO_EVENTO_DIA[ev.tipo];
                  const puedeAbonar =
                    ev.item.saldo > 0 &&
                    ev.item.estado !== 'PAGADO' &&
                    ev.item.estado !== 'CASTIGADO';

                  return (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${estilo.chip}`}
                          >
                            {estilo.etiqueta}
                          </span>
                          <p className="mt-1.5 truncate text-sm font-bold text-slate-900">
                            {ev.item.clienteNombre}
                          </p>
                          <p className="text-xs text-slate-500">
                            Crédito #{ev.item.creditoId}
                            {ev.cuotaNumero ? ` · Cuota #${ev.cuotaNumero}` : ''}
                          </p>
                        </div>
                        {ev.monto != null && (
                          <p className="shrink-0 text-sm font-bold tabular-nums text-slate-900">
                            {formatCOP(ev.monto)}
                          </p>
                        )}
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
                        <button
                          type="button"
                          onClick={() => setSeleccionado(ev.item)}
                          className={btnPequeno}
                        >
                          Ver línea
                        </button>
                        {puedeAbonar && (
                          <button
                            type="button"
                            disabled={cargandoAbonoId !== null}
                            onClick={() => abrirRegistrarAbono(ev.item.creditoId)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                          >
                            <IconPlus className="h-3.5 w-3.5" />
                            {cargandoAbonoId === ev.item.creditoId ? '…' : 'Abonar'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      )}

      {errorAbono && (
        <p className="m-4 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
          {errorAbono}
        </p>
      )}

      {/* Modal de detalle de la línea de tiempo de una persona */}
      {seleccionado && (
        <Modal
          titulo={`${seleccionado.clienteNombre} · Crédito #${seleccionado.creditoId}`}
          onClose={() => setSeleccionado(null)}
          ancho="ancho"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200/80">
              <div>
                <p className="text-xs text-slate-500">
                  CC {seleccionado.documento}
                  {seleccionado.telefono ? ` · Tel. ${seleccionado.telefono}` : ''}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <EstadoBadge estado={seleccionado.estado} />
                  {seleccionado.diasAtraso > 0 && (
                    <span className="text-xs font-semibold text-rose-600">
                      {seleccionado.diasAtraso} días de atraso
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Saldo pendiente
                </p>
                <p className="text-lg font-extrabold tabular-nums text-slate-900">
                  {formatCOP(seleccionado.saldo)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-slate-200 p-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-400">Prestado</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">
                  {formatCOP(seleccionado.montoCapital)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-400">Total + Int.</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">
                  {formatCOP(seleccionado.montoTotal)}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5">
                <p className="text-[10px] font-bold uppercase text-emerald-700">Abonado</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-700">
                  {formatCOP(seleccionado.abonado)}
                </p>
              </div>
            </div>

            {/* Línea vertical cronológica de eventos */}
            <div>
              <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                Historial en línea de tiempo
              </h4>
              <ol className="relative ml-2 space-y-3 border-l-2 border-slate-200 pl-4">
                <li className="relative">
                  <span className="absolute -left-[23px] top-1 h-3 w-3 rounded-full bg-indigo-600 ring-2 ring-white" />
                  <p className="text-xs font-semibold text-indigo-700">
                    {formatFecha(seleccionado.fechaInicio)} · Inicio de la deuda
                  </p>
                  <p className="text-xs text-slate-600">
                    Capital {formatCOP(seleccionado.montoCapital)} · Total a cobrar{' '}
                    {formatCOP(seleccionado.montoTotal)} ({seleccionado.cuotas.length} cuotas)
                  </p>
                </li>

                {seleccionado.abonos.map((abono, idx) => {
                  const esFinal =
                    seleccionado.estado === 'PAGADO' && idx === seleccionado.abonos.length - 1;
                  return (
                    <li key={abono.id} className="relative">
                      <span
                        className={`absolute -left-[23px] top-1 h-3 w-3 rounded-full ring-2 ring-white ${
                          esFinal ? 'bg-emerald-600' : 'bg-emerald-500'
                        }`}
                      />
                      <p className="text-xs font-semibold text-emerald-700">
                        {formatFecha(abono.fecha)} · {esFinal ? 'Pago final (¡Saldado!) ' : 'Abono recibido '}
                        · {formatCOP(abono.monto)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ETIQUETAS_METODO[abono.metodoPago] ?? abono.metodoPago}
                        {abono.referencia ? ` · Ref: ${abono.referencia}` : ''}
                        {abono.nota ? ` · ${abono.nota}` : ''}
                      </p>
                    </li>
                  );
                })}

                {seleccionado.cuotas
                  .filter((c) => c.estado !== 'PAGADA')
                  .map((cuota) => (
                    <li key={cuota.id} className="relative">
                      <span
                        className={`absolute -left-[23px] top-1 h-3 w-3 rounded-full ring-2 ring-white ${
                          cuota.estado === 'VENCIDA' ? 'bg-rose-500' : 'bg-amber-400'
                        }`}
                      />
                      <p
                        className={`flex items-center gap-1 text-xs font-semibold ${
                          cuota.estado === 'VENCIDA' ? 'text-rose-700' : 'text-amber-700'
                        }`}
                      >
                        {cuota.estado === 'VENCIDA' ? (
                          <IconAlert className="h-3.5 w-3.5" />
                        ) : (
                          <IconClock className="h-3.5 w-3.5" />
                        )}
                        {formatFecha(cuota.fechaVencimiento)} · Cuota #{cuota.numero}{' '}
                        {cuota.estado === 'VENCIDA' ? 'vencida' : 'por vencer'} ·{' '}
                        {formatCOP(cuota.monto)}
                      </p>
                    </li>
                  ))}

                {seleccionado.estado === 'PAGADO' && (
                  <li className="relative">
                    <span className="absolute -left-[23px] top-1 h-3 w-3 rounded-full bg-emerald-600 ring-2 ring-white" />
                    <p className="flex items-center gap-1 text-xs font-bold text-emerald-700">
                      <IconCheckCircle className="h-3.5 w-3.5" /> Paz y salvo completado
                    </p>
                  </li>
                )}
              </ol>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <Link to={`/creditos/${seleccionado.creditoId}`} className={btnSecundario}>
                  Ver crédito
                </Link>
                <Link to={`/clientes/${seleccionado.clienteId}`} className={btnSecundario}>
                  Ver cliente
                </Link>
              </div>
              {seleccionado.saldo > 0 &&
                seleccionado.estado !== 'PAGADO' &&
                seleccionado.estado !== 'CASTIGADO' && (
                  <button
                    type="button"
                    disabled={cargandoAbonoId !== null}
                    onClick={() => abrirRegistrarAbono(seleccionado.creditoId)}
                    className={btnPrimario}
                  >
                    <IconPlus className="h-4 w-4" />
                    {cargandoAbonoId === seleccionado.creditoId ? 'Cargando…' : 'Registrar abono'}
                  </button>
                )}
            </div>
          </div>
        </Modal>
      )}

      {creditoAbono && (
        <Modal
          titulo={`Registrar abono · Crédito #${creditoAbono.id}`}
          onClose={() => setCreditoAbono(null)}
        >
          <ModalAbono credito={creditoAbono} onCerrar={() => setCreditoAbono(null)} />
        </Modal>
      )}
    </section>
  );
}
