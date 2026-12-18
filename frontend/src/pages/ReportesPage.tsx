import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest, descargarArchivo } from '../api/client';
import type { PeriodoGanancias, ReporteGanancias } from '../api/types';
import { EstadoBadge } from '../components/EstadoBadge';
import { KpiCard } from '../components/KpiCard';
import { formatCOP, hoyISO } from '../lib/format';
import { btnPequeno, cardClass, inputClass, labelClass } from '../lib/ui';

const OPCIONES_PERIODO: { valor: PeriodoGanancias; texto: string }[] = [
  { valor: 'todo', texto: 'Todo' },
  { valor: 'dia', texto: 'Día' },
  { valor: 'semana', texto: 'Semana' },
  { valor: 'mes', texto: 'Mes' },
  { valor: 'trimestre', texto: 'Trimestre' },
  { valor: 'semestre', texto: 'Semestre' },
  { valor: 'anio', texto: 'Año' },
  { valor: 'personalizado', texto: 'Personalizado' },
];

function inicioMesISO(): string {
  return `${hoyISO().slice(0, 7)}-01`;
}

function moverFechaReferencia(
  fecha: string,
  periodo: PeriodoGanancias,
  direccion: -1 | 1,
): string {
  const [anioTexto, mesTexto, diaTexto] = fecha.split('-');
  const anio = Number(anioTexto);
  const mes = Number(mesTexto);
  const dia = Number(diaTexto);
  if (!anio || !mes || !dia) return hoyISO();

  const fechaUtc = new Date(Date.UTC(anio, mes - 1, dia, 12));
  switch (periodo) {
    case 'dia':
      fechaUtc.setUTCDate(fechaUtc.getUTCDate() + direccion);
      break;
    case 'semana':
      fechaUtc.setUTCDate(fechaUtc.getUTCDate() + 7 * direccion);
      break;
    case 'mes':
      fechaUtc.setUTCDate(1);
      fechaUtc.setUTCMonth(fechaUtc.getUTCMonth() + direccion);
      break;
    case 'trimestre':
      fechaUtc.setUTCDate(1);
      fechaUtc.setUTCMonth(fechaUtc.getUTCMonth() + 3 * direccion);
      break;
    case 'semestre':
      fechaUtc.setUTCDate(1);
      fechaUtc.setUTCMonth(fechaUtc.getUTCMonth() + 6 * direccion);
      break;
    case 'anio':
      fechaUtc.setUTCDate(1);
      fechaUtc.setUTCMonth(0);
      fechaUtc.setUTCFullYear(fechaUtc.getUTCFullYear() + direccion);
      break;
    default:
      break;
  }
  return fechaUtc.toISOString().slice(0, 10);
}

function DatoReporte({
  etiqueta,
  valor,
  tono = 'text-slate-900',
}: {
  etiqueta: string;
  valor: string;
  tono?: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {etiqueta}
      </dt>
      <dd className={`mt-0.5 break-words text-sm font-semibold tabular-nums ${tono}`}>{valor}</dd>
    </div>
  );
}

function TarjetaReporte({
  titulo,
  descripcion,
  children,
  descargando,
  onDescargar,
  descargaDeshabilitada = false,
}: {
  titulo: string;
  descripcion: string;
  children?: ReactNode;
  descargando: string;
  onDescargar: (formato: 'xlsx' | 'pdf') => void;
  descargaDeshabilitada?: boolean;
}) {
  return (
    <article className={`${cardClass} flex flex-col p-4 sm:p-5`}>
      <h2 className="text-sm font-semibold text-slate-900">{titulo}</h2>
      <p className="mt-1 text-xs text-slate-500">{descripcion}</p>
      {children && (
        <div className="mt-3 flex flex-col gap-3 min-[420px]:grid min-[420px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-end">
          {children}
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
        <button
          type="button"
          className={`${btnPequeno} w-full sm:w-auto`}
          disabled={descargando !== '' || descargaDeshabilitada}
          onClick={() => onDescargar('xlsx')}
        >
          {descargando === 'xlsx' ? 'Descargando…' : 'Excel'}
        </button>
        <button
          type="button"
          className={`${btnPequeno} w-full sm:w-auto`}
          disabled={descargando !== '' || descargaDeshabilitada}
          onClick={() => onDescargar('pdf')}
        >
          {descargando === 'pdf' ? 'Descargando…' : 'PDF'}
        </button>
      </div>
    </article>
  );
}

export function ReportesPage() {
  const [descargando, setDescargando] = useState('');
  const [error, setError] = useState('');
  const [abonosDesde, setAbonosDesde] = useState('');
  const [abonosHasta, setAbonosHasta] = useState('');
  const [diasMorosos, setDiasMorosos] = useState('30');

  const [periodo, setPeriodo] = useState<PeriodoGanancias>('todo');
  const [fechaReferencia, setFechaReferencia] = useState(hoyISO);
  const [desdePersonalizado, setDesdePersonalizado] = useState(inicioMesISO);
  const [hastaPersonalizado, setHastaPersonalizado] = useState(hoyISO);

  const errorRangoPersonalizado =
    periodo !== 'personalizado'
      ? ''
      : !desdePersonalizado || !hastaPersonalizado
        ? 'Elige las fechas desde y hasta para el rango personalizado.'
        : desdePersonalizado > hastaPersonalizado
          ? 'La fecha hasta debe ser igual o posterior a la fecha desde.'
          : '';
  const consultaHabilitada = errorRangoPersonalizado === '';

  const parametrosGanancias =
    periodo === 'todo'
      ? 'periodo=todo'
      : periodo === 'personalizado'
        ? `periodo=personalizado&desde=${desdePersonalizado}&hasta=${hastaPersonalizado}`
        : `periodo=${periodo}&fecha=${fechaReferencia}`;

  const consulta = useQuery({
    queryKey: ['ganancias-perdidas', parametrosGanancias],
    enabled: consultaHabilitada,
    queryFn: async () => {
      const respuesta = await apiRequest<{ data: ReporteGanancias }>(
        `/reportes/ganancias-perdidas?formato=json&${parametrosGanancias}`,
      );
      return respuesta.data;
    },
  });

  async function descargar(clave: string, ruta: string, nombre: string) {
    setDescargando(clave);
    setError('');
    try {
      await descargarArchivo(ruta, nombre);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo descargar el reporte.');
    } finally {
      setDescargando('');
    }
  }

  const parametrosAbonos = `${abonosDesde ? `desde=${abonosDesde}&` : ''}${abonosHasta ? `hasta=${abonosHasta}&` : ''}`;
  const datos = consultaHabilitada ? consulta.data : undefined;
  const resumen = datos?.resumen;
  const filtro = datos?.filtro;
  const esTodo = filtro?.esTodo ?? periodo === 'todo';
  const mostrarAcumulado = !esTodo;
  const totalColumnas = mostrarAcumulado ? 14 : 13;

  return (
    <div className="space-y-5 sm:space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Reportes</h1>
        <p className="mt-1 text-sm text-slate-500">
          Descargas en Excel y PDF con los mismos totales que se ven en pantalla
        </p>
      </header>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>
      )}

      <section className={`${cardClass} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">Filtro de ganancias y pérdidas</h2>
            <p className="mt-1 text-xs text-slate-500">
              Día, semana, mes, trimestre, semestre, año o rango personalizado. Aplica al Resultado
              total, al detalle y a las descargas Excel/PDF de Ganancias y pérdidas.
            </p>
          </div>
          {consulta.isFetching ? (
            <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
              Actualizando…
            </span>
          ) : (
            filtro && (
              <span className="inline-flex items-center rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
                {filtro.etiqueta}
              </span>
            )
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 min-[420px]:grid-cols-4 sm:flex sm:flex-wrap">
          {OPCIONES_PERIODO.map((opcion) => {
            const activo = periodo === opcion.valor;
            return (
              <button
                key={opcion.valor}
                type="button"
                aria-pressed={activo}
                onClick={() => setPeriodo(opcion.valor)}
                className={`inline-flex min-h-[44px] w-full items-center justify-center rounded-full px-3 py-2 text-xs font-semibold transition sm:min-h-0 sm:w-auto sm:py-1.5 ${
                  activo
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {opcion.texto}
              </button>
            );
          })}
        </div>

        {periodo !== 'todo' && periodo !== 'personalizado' && (
          <div className="mt-4 flex flex-col gap-3 rounded-xl bg-slate-50 p-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="w-full sm:w-auto">
              <label className={labelClass} htmlFor="fecha-referencia">
                Fecha dentro del período
              </label>
              <input
                id="fecha-referencia"
                type="date"
                className={inputClass}
                value={fechaReferencia}
                onChange={(e) => setFechaReferencia(e.target.value)}
              />
            </div>
            <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap">
              <button
                type="button"
                className={`${btnPequeno} w-full`}
                onClick={() => setFechaReferencia((actual) => moverFechaReferencia(actual, periodo, -1))}
              >
                ← Anterior
              </button>
              <button
                type="button"
                className={`${btnPequeno} w-full`}
                onClick={() => setFechaReferencia(hoyISO())}
              >
                Hoy
              </button>
              <button
                type="button"
                className={`${btnPequeno} w-full`}
                onClick={() => setFechaReferencia((actual) => moverFechaReferencia(actual, periodo, 1))}
              >
                Siguiente →
              </button>
            </div>
            <p className="w-full text-xs text-slate-500 sm:max-w-md">
              Elige cualquier fecha: el reporte calcula automáticamente el período que la contiene.
            </p>
          </div>
        )}

        {periodo === 'personalizado' && (
          <div className="mt-4 rounded-xl bg-slate-50 p-3">
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-end">
              <div className="w-full sm:w-auto">
                <label className={labelClass} htmlFor="rango-desde">
                  Desde
                </label>
                <input
                  id="rango-desde"
                  type="date"
                  className={inputClass}
                  value={desdePersonalizado}
                  max={hastaPersonalizado || undefined}
                  onChange={(e) => setDesdePersonalizado(e.target.value)}
                />
              </div>
              <div className="w-full sm:w-auto">
                <label className={labelClass} htmlFor="rango-hasta">
                  Hasta
                </label>
                <input
                  id="rango-hasta"
                  type="date"
                  className={inputClass}
                  value={hastaPersonalizado}
                  min={desdePersonalizado || undefined}
                  onChange={(e) => setHastaPersonalizado(e.target.value)}
                />
              </div>
            </div>
            {errorRangoPersonalizado ? (
              <p className="mt-2 text-xs font-medium text-red-600">{errorRangoPersonalizado}</p>
            ) : (
              <p className="mt-2 text-xs text-slate-500">Rango inclusivo en hora Colombia.</p>
            )}
          </div>
        )}

        {filtro && !consulta.isFetching && (
          <p className="mt-3 text-xs text-slate-500">
            {filtro.esTodo
              ? 'Mostrando todo el histórico de créditos y abonos.'
              : `Movimiento del período y saldos al cierre (${filtro.desde} a ${filtro.hasta}, hora Colombia).`}
          </p>
        )}
      </section>

      {consultaHabilitada && consulta.isLoading && (
        <section className={`${cardClass} p-4 text-sm text-slate-500 sm:p-5`}>
          Cargando resultado del período…
        </section>
      )}

      {consultaHabilitada && consulta.isError && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
          No se pudo cargar el reporte de ganancias y pérdidas.
        </p>
      )}

      {resumen && filtro ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Resultado total
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              {filtro.etiqueta}
            </span>
            {!filtro.esTodo && (
              <span className="text-xs text-slate-500">Movimiento del período + saldos al cierre</span>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            <KpiCard
              titulo={filtro.esTodo ? 'Ganancia realizada' : 'Ganancia realizada (período)'}
              valor={formatCOP(resumen.gananciaRealizada)}
              tono="verde"
              detalle={
                filtro.esTodo
                  ? 'Interés efectivamente cobrado'
                  : 'Interés reconocido por los abonos del período'
              }
            />
            <KpiCard
              titulo={filtro.esTodo ? 'Pérdida realizada' : 'Pérdida realizada (período)'}
              valor={formatCOP(resumen.perdidaRealizada)}
              tono="rojo"
              detalle={
                filtro.esTodo
                  ? 'Capital no recuperado de castigados'
                  : 'Capital no recuperado de castigos del período'
              }
            />
            <KpiCard
              titulo={filtro.esTodo ? 'Resultado total (balance)' : 'Resultado total del período'}
              valor={formatCOP(resumen.balance)}
              tono={resumen.balance >= 0 ? 'verde' : 'rojo'}
              detalle="Ganancia realizada − pérdida realizada"
            />
            <KpiCard
              titulo="Utilidad proyectada"
              valor={formatCOP(resumen.utilidadProyectada)}
              tono={resumen.utilidadProyectada >= 0 ? 'verde' : 'rojo'}
              detalle={
                filtro.esTodo
                  ? 'Ganancia realizada + potencial − pérdida potencial'
                  : 'Ganancia realizada del período + potencial − pérdida potencial'
              }
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
            <KpiCard
              titulo={filtro.esTodo ? 'Capital prestado' : 'Capital prestado (al corte)'}
              valor={formatCOP(resumen.capitalPrestado)}
            />
            <KpiCard
              titulo={filtro.esTodo ? 'Total por cobrar' : 'Total por cobrar (al cierre)'}
              valor={formatCOP(resumen.totalPorCobrar)}
            />
            <KpiCard
              titulo={filtro.esTodo ? 'Total abonado' : 'Abonado en el período'}
              valor={formatCOP(resumen.totalAbonado)}
              tono="verde"
              detalle={
                filtro.esTodo ? undefined : `Acumulado al cierre: ${formatCOP(resumen.abonadoAcumulado)}`
              }
            />
            <KpiCard
              titulo={filtro.esTodo ? 'Cartera pendiente' : 'Cartera pendiente (al cierre)'}
              valor={formatCOP(resumen.carteraPendiente)}
              tono="ambar"
            />
            <KpiCard
              titulo={filtro.esTodo ? 'Ganancia potencial' : 'Ganancia potencial (al cierre)'}
              valor={formatCOP(resumen.gananciaPotencial)}
              tono="azul"
            />
            <KpiCard
              titulo={filtro.esTodo ? 'Pérdida potencial' : 'Pérdida potencial (al cierre)'}
              valor={formatCOP(resumen.perdidaPotencial)}
              tono="ambar"
            />
          </div>
        </section>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <TarjetaReporte
          titulo="Resumen financiero"
          descripcion="Histórico completo: capital, cartera, ganancias, pérdidas, resultado total y utilidad proyectada."
          descargando={descargando === 'resumen' ? 'xlsx' : descargando === 'resumen-pdf' ? 'pdf' : ''}
          onDescargar={(formato) =>
            descargar(
              formato === 'xlsx' ? 'resumen' : 'resumen-pdf',
              `/reportes/resumen?formato=${formato}`,
              `resumen_financiero.${formato}`,
            )
          }
        />
        <TarjetaReporte
          titulo="Cartera"
          descripcion="Todos los créditos con capital, interés, abonado, saldo y estado."
          descargando={descargando === 'cartera' ? 'xlsx' : descargando === 'cartera-pdf' ? 'pdf' : ''}
          onDescargar={(formato) =>
            descargar(
              formato === 'xlsx' ? 'cartera' : 'cartera-pdf',
              `/reportes/cartera?formato=${formato}`,
              `cartera.${formato}`,
            )
          }
        />
        <TarjetaReporte
          titulo="Ganancias y pérdidas"
          descripcion={
            filtro
              ? `Período activo: ${filtro.etiqueta}. Incluye abonado del período y saldos al cierre.`
              : 'Resumen financiero y detalle por crédito: ganancias y pérdidas.'
          }
          descargando={descargando === 'gyp' ? 'xlsx' : descargando === 'gyp-pdf' ? 'pdf' : ''}
          descargaDeshabilitada={!consultaHabilitada}
          onDescargar={(formato) =>
            descargar(
              formato === 'xlsx' ? 'gyp' : 'gyp-pdf',
              `/reportes/ganancias-perdidas?formato=${formato}&${parametrosGanancias}`,
              `ganancias_perdidas.${formato}`,
            )
          }
        />
        <TarjetaReporte
          titulo="Abonos por rango"
          descripcion="Pagos recibidos entre dos fechas."
          descargando={descargando === 'abonos' ? 'xlsx' : descargando === 'abonos-pdf' ? 'pdf' : ''}
          onDescargar={(formato) =>
            descargar(
              formato === 'xlsx' ? 'abonos' : 'abonos-pdf',
              `/reportes/abonos?formato=${formato}&${parametrosAbonos}`,
              `abonos.${formato}`,
            )
          }
        >
          <div className="w-full sm:w-auto">
            <label className={labelClass} htmlFor="abonos-desde">
              Desde
            </label>
            <input
              id="abonos-desde"
              type="date"
              className={inputClass}
              value={abonosDesde}
              onChange={(e) => setAbonosDesde(e.target.value)}
            />
          </div>
          <div className="w-full sm:w-auto">
            <label className={labelClass} htmlFor="abonos-hasta">
              Hasta
            </label>
            <input
              id="abonos-hasta"
              type="date"
              className={inputClass}
              value={abonosHasta}
              onChange={(e) => setAbonosHasta(e.target.value)}
            />
          </div>
        </TarjetaReporte>
        <TarjetaReporte
          titulo="Clientes morosos"
          descripcion="Créditos en mora según días mínimos de atraso."
          descargando={descargando === 'morosos' ? 'xlsx' : descargando === 'morosos-pdf' ? 'pdf' : ''}
          onDescargar={(formato) =>
            descargar(
              formato === 'xlsx' ? 'morosos' : 'morosos-pdf',
              `/reportes/morosos?formato=${formato}&diasMinimos=${Number(diasMorosos) || 0}`,
              `morosos.${formato}`,
            )
          }
        >
          <div className="w-full sm:w-auto">
            <label className={labelClass} htmlFor="dias-morosos">
              Días mínimos de atraso
            </label>
            <input
              id="dias-morosos"
              type="number"
              min={0}
              className={`${inputClass} sm:max-w-[140px]`}
              value={diasMorosos}
              onChange={(e) => setDiasMorosos(e.target.value)}
            />
          </div>
        </TarjetaReporte>
      </section>

      <section className={`${cardClass} overflow-hidden`}>
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-700">
              Detalle de ganancias y pérdidas por crédito
            </h2>
            <p className="text-xs text-slate-500">
              {filtro
                ? filtro.esTodo
                  ? 'Histórico completo · También disponible en Clientes → Estado PDF/Excel por cliente'
                  : `${filtro.etiqueta} · Abonado, ganancia y pérdida realizadas del período; saldo, ganancia y pérdida potenciales al cierre`
                : 'También disponible en Clientes → Estado PDF/Excel por cliente'}
            </p>
          </div>
          {filtro && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              {filtro.etiqueta}
            </span>
          )}
        </div>

        {!consultaHabilitada ? (
          <p className="p-4 text-sm text-amber-700 sm:p-5">Corrige el rango personalizado para ver el reporte.</p>
        ) : consulta.isLoading ? (
          <p className="p-4 text-sm text-slate-500 sm:p-5">Cargando reporte…</p>
        ) : consulta.isError || !datos ? (
          <p className="p-4 text-sm text-red-600 sm:p-5">No se pudo cargar el reporte.</p>
        ) : datos.filas.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500 sm:px-5">
            {filtro?.esTodo ? 'Sin créditos todavía.' : 'Sin créditos para el período seleccionado.'}
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {datos.filas.map((fila) => (
                <article key={`movil-${fila.creditoId ?? fila.cliente}`} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">Crédito #{fila.creditoId}</p>
                      <p className="mt-0.5 break-words text-sm text-slate-600">{fila.cliente}</p>
                    </div>
                    <EstadoBadge estado={fila.estado} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5">
                    <DatoReporte etiqueta="Capital" valor={formatCOP(fila.capital)} />
                    <DatoReporte etiqueta="Interés" valor={formatCOP(fila.interes)} />
                    <DatoReporte etiqueta="Total" valor={formatCOP(fila.total)} />
                    <DatoReporte
                      etiqueta={mostrarAcumulado ? 'Abonado período' : 'Abonado'}
                      valor={formatCOP(fila.abonado)}
                      tono="text-emerald-700"
                    />
                    {mostrarAcumulado && (
                      <DatoReporte
                        etiqueta="Abonado acum."
                        valor={formatCOP(fila.abonadoAcumulado)}
                        tono="text-slate-600"
                      />
                    )}
                    <DatoReporte
                      etiqueta={mostrarAcumulado ? 'Saldo al cierre' : 'Saldo'}
                      valor={formatCOP(fila.saldo)}
                    />
                    <DatoReporte
                      etiqueta={mostrarAcumulado ? 'Gan. realizada período' : 'Gan. realizada'}
                      valor={formatCOP(fila.gananciaRealizada)}
                      tono="text-emerald-700"
                    />
                    <DatoReporte
                      etiqueta={mostrarAcumulado ? 'Gan. pendiente al cierre' : 'Gan. pendiente'}
                      valor={formatCOP(fila.gananciaPendiente)}
                      tono="text-blue-700"
                    />
                    <DatoReporte
                      etiqueta={mostrarAcumulado ? 'Pérd. realizada período' : 'Pérd. realizada'}
                      valor={formatCOP(fila.perdidaRealizada)}
                      tono="text-red-600"
                    />
                    <DatoReporte
                      etiqueta={mostrarAcumulado ? 'Pérd. potencial al cierre' : 'Pérd. potencial'}
                      valor={formatCOP(fila.perdidaPotencial)}
                      tono="text-amber-600"
                    />
                  </dl>
                </article>
              ))}

              <div className="bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {mostrarAcumulado ? 'Totales del período y saldos al cierre' : 'Totales'}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5">
                  <DatoReporte etiqueta="Capital" valor={formatCOP(datos.totales.capital)} />
                  <DatoReporte etiqueta="Interés" valor={formatCOP(datos.totales.interes)} />
                  <DatoReporte etiqueta="Total" valor={formatCOP(datos.totales.total)} />
                  <DatoReporte
                    etiqueta={mostrarAcumulado ? 'Abonado período' : 'Abonado'}
                    valor={formatCOP(datos.totales.abonado)}
                    tono="text-emerald-700"
                  />
                  {mostrarAcumulado && (
                    <DatoReporte
                      etiqueta="Abonado acum."
                      valor={formatCOP(datos.totales.abonadoAcumulado)}
                      tono="text-slate-600"
                    />
                  )}
                  <DatoReporte
                    etiqueta={mostrarAcumulado ? 'Saldo al cierre' : 'Saldo'}
                    valor={formatCOP(datos.totales.saldo)}
                  />
                  <DatoReporte
                    etiqueta={mostrarAcumulado ? 'Gan. realizada período' : 'Gan. realizada'}
                    valor={formatCOP(datos.totales.gananciaRealizada)}
                    tono="text-emerald-700"
                  />
                  <DatoReporte
                    etiqueta={mostrarAcumulado ? 'Gan. pendiente al cierre' : 'Gan. pendiente'}
                    valor={formatCOP(datos.totales.gananciaPendiente)}
                    tono="text-blue-700"
                  />
                  <DatoReporte
                    etiqueta={mostrarAcumulado ? 'Pérd. realizada período' : 'Pérd. realizada'}
                    valor={formatCOP(datos.totales.perdidaRealizada)}
                    tono="text-red-600"
                  />
                  <DatoReporte
                    etiqueta={mostrarAcumulado ? 'Pérd. potencial al cierre' : 'Pérd. potencial'}
                    valor={formatCOP(datos.totales.perdidaPotencial)}
                    tono="text-amber-600"
                  />
                </dl>
                <div className="mt-4 rounded-xl bg-white p-3 text-xs leading-relaxed text-slate-600 ring-1 ring-slate-200">
                  {filtro?.esTodo ? (
                    <>
                      <p>
                        Resultado total (balance: ganancia realizada − pérdida realizada):{' '}
                        <span className="font-bold text-slate-900">
                          {formatCOP(datos.resumen.balance)}
                        </span>
                      </p>
                      <p className="mt-1">
                        Utilidad proyectada:{' '}
                        <span className="font-bold text-slate-900">
                          {formatCOP(datos.resumen.utilidadProyectada)}
                        </span>
                      </p>
                    </>
                  ) : (
                    <>
                      <p>
                        Resultado total del período (ganancia realizada − pérdida realizada):{' '}
                        <span className="font-bold text-slate-900">
                          {formatCOP(datos.resumen.balance)}
                        </span>
                      </p>
                      <p className="mt-1">
                        Utilidad proyectada (ganancia realizada del período + ganancia potencial −
                        pérdida potencial):{' '}
                        <span className="font-bold text-slate-900">
                          {formatCOP(datos.resumen.utilidadProyectada)}
                        </span>
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="hidden overflow-x-auto md:block [&_td]:whitespace-nowrap [&_td]:!px-2 [&_td]:!py-2.5 [&_th]:!px-2 [&_th]:!py-2.5 [&_tfoot_tr:last-child_td]:whitespace-normal">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="w-12 px-4 py-3 text-center">#</th>
                    <th className="px-4 py-3">Crédito</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3 text-right">Capital</th>
                    <th className="px-4 py-3 text-right">Interés</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">
                      {mostrarAcumulado ? 'Abonado período' : 'Abonado'}
                    </th>
                    {mostrarAcumulado && <th className="px-4 py-3 text-right">Abonado acum.</th>}
                    <th className="px-4 py-3 text-right">
                      {mostrarAcumulado ? 'Saldo al cierre' : 'Saldo'}
                    </th>
                    <th className="px-4 py-3 text-right">
                      {mostrarAcumulado ? 'Gan. realizada período' : 'Gan. realizada'}
                    </th>
                    <th className="px-4 py-3 text-right">
                      {mostrarAcumulado ? 'Gan. pendiente al cierre' : 'Gan. pendiente'}
                    </th>
                    <th className="px-4 py-3 text-right">
                      {mostrarAcumulado ? 'Pérd. realizada período' : 'Pérd. realizada'}
                    </th>
                    <th className="px-4 py-3 text-right">
                      {mostrarAcumulado ? 'Pérd. potencial al cierre' : 'Pérd. potencial'}
                    </th>
                    <th className="px-4 py-3">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {datos.filas.map((fila, indice) => (
                    <tr key={fila.creditoId ?? fila.cliente} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 text-center text-xs font-bold tabular-nums text-slate-400">
                        {indice + 1}
                      </td>
                      <td className="px-4 py-3 font-medium">Créd. #{fila.creditoId}</td>
                      <td className="px-4 py-3">{fila.cliente}</td>
                      <td className="px-4 py-3 text-right">{formatCOP(fila.capital)}</td>
                      <td className="px-4 py-3 text-right">{formatCOP(fila.interes)}</td>
                      <td className="px-4 py-3 text-right">{formatCOP(fila.total)}</td>
                      <td className="px-4 py-3 text-right text-emerald-700">{formatCOP(fila.abonado)}</td>
                      {mostrarAcumulado && (
                        <td className="px-4 py-3 text-right text-slate-600">
                          {formatCOP(fila.abonadoAcumulado)}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-medium">{formatCOP(fila.saldo)}</td>
                      <td className="px-4 py-3 text-right text-emerald-700">
                        {formatCOP(fila.gananciaRealizada)}
                      </td>
                      <td className="px-4 py-3 text-right text-blue-700">
                        {formatCOP(fila.gananciaPendiente)}
                      </td>
                      <td className="px-4 py-3 text-right text-red-600">
                        {formatCOP(fila.perdidaRealizada)}
                      </td>
                      <td className="px-4 py-3 text-right text-amber-600">
                        {formatCOP(fila.perdidaPotencial)}
                      </td>
                      <td className="px-4 py-3">
                        <EstadoBadge estado={fila.estado} />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900">
                  <tr>
                    <td className="px-4 py-3" colSpan={3}>
                      TOTAL · {datos.filas.length} crédito(s)
                    </td>
                    <td className="px-4 py-3 text-right">{formatCOP(datos.totales.capital)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(datos.totales.interes)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(datos.totales.total)}</td>
                    <td className="px-4 py-3 text-right">{formatCOP(datos.totales.abonado)}</td>
                    {mostrarAcumulado && (
                      <td className="px-4 py-3 text-right">
                        {formatCOP(datos.totales.abonadoAcumulado)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right">{formatCOP(datos.totales.saldo)}</td>
                    <td className="px-4 py-3 text-right">
                      {formatCOP(datos.totales.gananciaRealizada)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatCOP(datos.totales.gananciaPendiente)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatCOP(datos.totales.perdidaRealizada)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatCOP(datos.totales.perdidaPotencial)}
                    </td>
                    <td className="px-4 py-3" />
                  </tr>
                  <tr className="bg-slate-100 text-xs font-medium text-slate-700">
                    <td className="px-4 py-2" colSpan={totalColumnas}>
                      {filtro?.esTodo ? (
                        <>
                          Resultado total (balance: ganancia realizada − pérdida realizada):{' '}
                          <span className="font-bold text-slate-900">
                            {formatCOP(datos.resumen.balance)}
                          </span>{' '}
                          · Utilidad proyectada:{' '}
                          <span className="font-bold text-slate-900">
                            {formatCOP(datos.resumen.utilidadProyectada)}
                          </span>
                        </>
                      ) : (
                        <>
                          Resultado total del período (ganancia realizada − pérdida realizada):{' '}
                          <span className="font-bold text-slate-900">
                            {formatCOP(datos.resumen.balance)}
                          </span>{' '}
                          · Utilidad proyectada (ganancia realizada + ganancia potencial − pérdida
                          potencial):{' '}
                          <span className="font-bold text-slate-900">
                            {formatCOP(datos.resumen.utilidadProyectada)}
                          </span>
                        </>
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
