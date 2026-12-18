import ExcelJS from 'exceljs';
import type { Response } from 'express';

/**
 * Exportación XLSX con formato de reporte profesional:
 * encabezado, bandas de filas, cabecera fija, autofiltro, formatos de moneda/fecha,
 * fila de totales destacada, colores por estado y configuración de impresión.
 */

const PALETA = {
  titulo: 'FF0F172A',
  subtitulo: 'FF475569',
  texto: 'FF1E293B',
  secundario: 'FF64748B',
  borde: 'FFE2E8F0',
  bordeCabecera: 'FF334155',
  banda: 'FFF8FAFC',
  cabecera: 'FF1E293B',
  blanco: 'FFFFFFFF',
  totalFondo: 'FFE2E8F0',
  acento: 'FF059669',
  acentoSuave: 'FFECFDF5',
} as const;

const FORMATO_DINERO = '"$" #,##0;[Red]-"$" #,##0';
const FORMATO_ENTERO = '#,##0';
const FORMATO_FECHA = 'dd/mm/yyyy';

export type FormatoColumnaXLSX = 'texto' | 'dinero' | 'entero' | 'fecha' | (string & {});

export interface ColumnaXLSX<T = any> {
  titulo: string;
  /** Ancho fijo en caracteres. Si se omite, se calcula con el contenido. */
  ancho?: number;
  /** Preajuste ('dinero', 'entero', 'fecha'), formato numérico de Excel o función por fila. */
  formato?: FormatoColumnaXLSX | ((fila: T) => FormatoColumnaXLSX | undefined);
  alinear?: 'left' | 'center' | 'right';
  wrap?: boolean;
  /** Color ARGB del texto por fila (por ejemplo, según el estado). */
  color?: (fila: T) => string | undefined;
  valor: (fila: T) => string | number | Date | null | undefined;
}

export interface SeccionXLSX<T = any> {
  titulo?: string;
  columnas: ColumnaXLSX<T>[];
  filas: T[];
  totales?: T | null;
  /** Marca filas para resaltarlas (por ejemplo, Balance o Resultado total). */
  resaltar?: (fila: T) => boolean;
  filtro?: boolean;
}

export interface HojaXLSX {
  nombre: string;
  titulo: string;
  subtitulo?: string;
  lineas?: string[];
  secciones: SeccionXLSX[];
  congelar?: boolean;
}

export interface OpcionesXLSX {
  nombreArchivo: string;
  hojas: HojaXLSX[];
}

/** Fecha y hora de generación en zona horaria de Colombia. */
export function fechaHoraReporte(fecha: Date | string = new Date()): string {
  return new Date(fecha).toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function resolverFormato(formato: string | undefined): string | undefined {
  if (!formato || formato === 'texto') return undefined;
  if (formato === 'dinero') return FORMATO_DINERO;
  if (formato === 'entero') return FORMATO_ENTERO;
  if (formato === 'fecha') return FORMATO_FECHA;
  return formato;
}

function formatoDeColumna<T>(columna: ColumnaXLSX<T>, fila: T): string | undefined {
  const formato = typeof columna.formato === 'function' ? columna.formato(fila) : columna.formato;
  return resolverFormato(formato);
}

function alineacionDeColumna<T>(
  columna: ColumnaXLSX<T>,
  fila: T,
  valor: string | number | Date | null | undefined,
): 'left' | 'center' | 'right' {
  if (columna.alinear) return columna.alinear;
  const formato = columna.formato;
  if (formato === 'dinero' || formato === 'entero') return 'right';
  if (formato === 'fecha') return 'center';
  if (valor instanceof Date) return 'center';
  if (typeof valor === 'number' && formatoDeColumna(columna, fila) !== undefined) return 'right';
  return 'left';
}

function calcularAncho<T>(columna: ColumnaXLSX<T>, filas: T[], totales?: T | null): number {
  if (columna.ancho && columna.ancho > 0) return columna.ancho;
  let maximo = columna.titulo.length;
  const medir = (fila: T): void => {
    const valor = columna.valor(fila);
    if (valor == null || valor === '') return;
    let texto: string;
    if (valor instanceof Date) texto = '00/00/0000';
    else if (typeof valor === 'number') {
      const formato = formatoDeColumna(columna, fila);
      if (formato?.includes('$')) texto = `$ ${Math.round(valor).toLocaleString('en-US')}`;
      else texto = Math.round(valor).toLocaleString('en-US');
    } else texto = String(valor);
    maximo = Math.max(maximo, texto.length);
  };
  filas.forEach(medir);
  if (totales != null) medir(totales);
  return Math.max(9, Math.min(40, maximo + 3));
}

function escribirValorCelda<T>(celda: ExcelJS.Cell, columna: ColumnaXLSX<T>, fila: T): void {
  const bruto = columna.valor(fila);
  if (bruto == null) {
    celda.value = null;
  } else if (typeof bruto === 'string' && bruto.startsWith('=')) {
    // Evita que un texto libre (notas, referencias) se interprete como fórmula.
    celda.value = { richText: [{ text: bruto }] };
  } else {
    celda.value = bruto;
  }
  const numFmt = formatoDeColumna(columna, fila);
  if (numFmt && (typeof bruto === 'number' || bruto instanceof Date)) {
    celda.numFmt = numFmt;
  }
}

function escribirHoja(
  workbook: ExcelJS.Workbook,
  hoja: HojaXLSX,
  esPrimera: boolean,
  piePagina: string,
): void {
  const secciones: SeccionXLSX[] =
    hoja.secciones.length > 0 ? hoja.secciones : [{ columnas: [], filas: [] }];
  const maxColumnas = Math.max(1, ...secciones.map((seccion) => seccion.columnas.length));

  const primera = secciones[0];
  const anchosCabecera: number[] = [];
  for (let i = 0; i < maxColumnas; i += 1) {
    const columna = primera.columnas[i];
    anchosCabecera.push(columna ? calcularAncho(columna, primera.filas, primera.totales) : 12);
  }
  const anchoTotal = anchosCabecera.reduce((suma, ancho) => suma + ancho, 0);

  const ws = workbook.addWorksheet(hoja.nombre, {
    properties: {
      tabColor: { argb: esPrimera ? PALETA.acento : PALETA.cabecera },
      defaultRowHeight: 18,
    },
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.25 },
    },
    headerFooter: {
      oddFooter: `&L&8Sistema de Abonos&C&8Página &P de &N&R&8${piePagina}`,
    },
    views: [{ state: 'normal', showGridLines: false, zoomScale: 100 }],
  });

  let fila = 1;

  const pintarRango = (numeroFila: number, desde: number, hasta: number, fondo: string): void => {
    for (let columna = desde; columna <= hasta; columna += 1) {
      ws.getCell(numeroFila, columna).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: fondo },
      };
    }
  };

  const escribirLinea = (
    texto: string,
    opciones: {
      tamano: number;
      negrita?: boolean;
      color: string;
      alto?: number;
      wrap?: boolean;
      espaciado?: number;
    },
  ): void => {
    const numeroFila = fila;
    fila += 1;
    ws.mergeCells(numeroFila, 1, numeroFila, maxColumnas);
    const celda = ws.getCell(numeroFila, 1);
    celda.value = texto;
    celda.font = {
      name: 'Calibri',
      size: opciones.tamano,
      bold: opciones.negrita ?? false,
      color: { argb: opciones.color },
    };
    celda.alignment = { vertical: 'middle', horizontal: 'left', wrapText: opciones.wrap ?? false };
    if (opciones.alto != null) {
      ws.getRow(numeroFila).height = opciones.alto;
    } else if (opciones.wrap) {
      const caracteresPorLinea = Math.max(24, Math.floor(anchoTotal * (11 / opciones.tamano)));
      const lineas = Math.max(1, Math.ceil(texto.length / caracteresPorLinea));
      ws.getRow(numeroFila).height = Math.max(15, lineas * (opciones.tamano + 5)) + (opciones.espaciado ?? 0);
    }
  };

  escribirLinea(hoja.titulo, {
    tamano: 18,
    negrita: true,
    color: PALETA.titulo,
    alto: 30,
  });
  if (hoja.subtitulo) {
    escribirLinea(hoja.subtitulo, {
      tamano: 10,
      color: PALETA.subtitulo,
      wrap: true,
    });
  }
  for (const linea of hoja.lineas ?? []) {
    if (!linea) continue;
    escribirLinea(linea, {
      tamano: 9,
      color: PALETA.secundario,
      wrap: true,
      espaciado: 1,
    });
  }

  const filaAcento = fila;
  fila += 1;
  pintarRango(filaAcento, 1, maxColumnas, PALETA.acento);
  ws.getRow(filaAcento).height = 3;

  ws.getRow(fila).height = 8;
  fila += 1;

  const anchosUsados = new Map<number, number>();

  secciones.forEach((seccion, indiceSeccion) => {
    const columnas = seccion.columnas;
    const numColumnas = columnas.length;
    if (numColumnas === 0) return;

    if (seccion.titulo) {
      const numeroFila = fila;
      fila += 1;
      ws.mergeCells(numeroFila, 1, numeroFila, numColumnas);
      const celda = ws.getCell(numeroFila, 1);
      celda.value = seccion.titulo;
      celda.font = {
        name: 'Calibri',
        size: 12,
        bold: true,
        color: { argb: PALETA.titulo },
      };
      celda.alignment = { vertical: 'middle', horizontal: 'left' };
      ws.getRow(numeroFila).height = 24;
    }

    const anchos = columnas.map((columna) =>
      calcularAncho(columna, seccion.filas, seccion.totales),
    );
    anchos.forEach((ancho, indice) => {
      const columnaExcel = indice + 1;
      const nuevoAncho = Math.max(anchosUsados.get(columnaExcel) ?? 0, ancho);
      anchosUsados.set(columnaExcel, nuevoAncho);
      ws.getColumn(columnaExcel).width = nuevoAncho;
    });

    const filaCabecera = fila;
    fila += 1;
    for (let indice = 0; indice < numColumnas; indice += 1) {
      const celda = ws.getCell(filaCabecera, indice + 1);
      celda.value = columnas[indice].titulo;
      celda.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: PALETA.blanco },
      };
      celda.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: PALETA.cabecera },
      };
      celda.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      celda.border = {
        top: { style: 'thin', color: { argb: PALETA.bordeCabecera } },
        left: { style: 'thin', color: { argb: PALETA.bordeCabecera } },
        right: { style: 'thin', color: { argb: PALETA.bordeCabecera } },
        bottom: { style: 'medium', color: { argb: PALETA.acento } },
      };
    }
    ws.getRow(filaCabecera).height = 26;

    const escribirFila = (
      dato: unknown,
      tipo: 'dato' | 'total',
      indice: number,
    ): void => {
      const numeroFila = fila;
      fila += 1;
      const esTotal = tipo === 'total';
      const esResaltada = !esTotal && Boolean(seccion.resaltar?.(dato));

      for (let indiceCol = 0; indiceCol < numColumnas; indiceCol += 1) {
        const columna = columnas[indiceCol];
        const celda = ws.getCell(numeroFila, indiceCol + 1);
        escribirValorCelda(celda, columna, dato);
        const valor = columna.valor(dato);
        const alineacion = alineacionDeColumna(columna, dato, valor);
        const colorTexto = esTotal
          ? PALETA.titulo
          : columna.color?.(dato) ?? PALETA.texto;

        celda.font = {
          name: 'Calibri',
          size: 10,
          bold: esTotal || esResaltada,
          color: { argb: colorTexto },
        };
        celda.alignment = {
          vertical: 'middle',
          horizontal: alineacion,
          wrapText: columna.wrap ?? false,
          ...(alineacion === 'center' ? {} : { indent: 1 }),
        };

        const fondo = esTotal
          ? PALETA.totalFondo
          : esResaltada
            ? PALETA.acentoSuave
            : indice % 2 === 1
              ? PALETA.banda
              : null;
        if (fondo) {
          celda.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: fondo },
          };
        }

        celda.border = esTotal
          ? {
              top: { style: 'medium', color: { argb: PALETA.cabecera } },
              bottom: { style: 'double', color: { argb: PALETA.cabecera } },
              left: { style: 'thin', color: { argb: PALETA.borde } },
              right: { style: 'thin', color: { argb: PALETA.borde } },
            }
          : {
              bottom: { style: 'hair', color: { argb: PALETA.borde } },
              left: { style: 'thin', color: { argb: PALETA.borde } },
              right: { style: 'thin', color: { argb: PALETA.borde } },
            };
      }

      ws.getRow(numeroFila).height = esTotal ? 22 : 19;
    };

    if (seccion.filas.length === 0) {
      const numeroFila = fila;
      fila += 1;
      ws.mergeCells(numeroFila, 1, numeroFila, numColumnas);
      const celda = ws.getCell(numeroFila, 1);
      celda.value = 'Sin registros para mostrar.';
      celda.font = {
        name: 'Calibri',
        size: 10,
        italic: true,
        color: { argb: PALETA.secundario },
      };
      celda.alignment = { vertical: 'middle', horizontal: 'left' };
      celda.border = { bottom: { style: 'hair', color: { argb: PALETA.borde } } };
      ws.getRow(numeroFila).height = 21;
    } else {
      seccion.filas.forEach((dato, indice) => escribirFila(dato, 'dato', indice));
    }

    if (seccion.totales != null) {
      escribirFila(seccion.totales, 'total', seccion.filas.length);
    }

    if (indiceSeccion === 0 && seccion.filtro !== false && seccion.filas.length > 0) {
      ws.autoFilter = {
        from: { row: filaCabecera, column: 1 },
        to: { row: filaCabecera + seccion.filas.length, column: numColumnas },
      };
    }

    if (indiceSeccion === 0 && hoja.congelar !== false) {
      ws.views = [{ state: 'frozen', ySplit: filaCabecera, showGridLines: false }];
      ws.pageSetup.printTitlesRow = `${filaCabecera}:${filaCabecera}`;
    }

    if (indiceSeccion < secciones.length - 1) {
      ws.getRow(fila).height = 10;
      fila += 1;
    }
  });
}

export async function enviarXLSX(res: Response, opciones: OpcionesXLSX): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistema de Abonos';
  workbook.lastModifiedBy = 'Sistema de Abonos';
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.title = opciones.hojas[0]?.titulo ?? 'Reporte';

  const pie = `Generado ${fechaHoraReporte()} (hora Colombia)`;
  opciones.hojas.forEach((hoja, indice) => {
    escribirHoja(workbook, hoja, indice === 0, pie);
  });

  const salida = await workbook.xlsx.writeBuffer();
  const buffer: Buffer = Buffer.isBuffer(salida)
    ? salida
    : Buffer.from(salida as unknown as ArrayBuffer);

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader('Content-Disposition', `attachment; filename="${opciones.nombreArchivo}"`);
  res.setHeader('Content-Length', String(buffer.length));
  res.send(buffer);
}
