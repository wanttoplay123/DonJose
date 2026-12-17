import type { Response } from 'express';
import PDFDocument from 'pdfkit';

type DocumentoPDF = InstanceType<typeof PDFDocument>;

/* ------------------------------- CSV ------------------------------- */

export interface ColumnaCSV<T> {
  titulo: string;
  valor: (fila: T) => string | number | null | undefined;
}

function escaparCSV(valor: unknown): string {
  const texto = valor == null ? '' : String(valor);
  return /[";\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function generarCSV<T>(
  columnas: ColumnaCSV<T>[],
  filas: T[],
  totales?: T | null,
  notas?: string[],
): string {
  const lineas = [columnas.map((columna) => escaparCSV(columna.titulo)).join(';')];
  for (const fila of filas) {
    lineas.push(columnas.map((columna) => escaparCSV(columna.valor(fila))).join(';'));
  }
  if (totales) {
    lineas.push(columnas.map((columna) => escaparCSV(columna.valor(totales))).join(';'));
  }
  const cabeceraNotas = notas?.length ? `${notas.map((nota) => nota.replace(/[\r\n]+/g, ' ')).join('\r\n')}\r\n` : '';
  return `\uFEFFsep=;\r\n${cabeceraNotas}${lineas.join('\r\n')}`;
}

export function enviarCSV(res: Response, nombreArchivo: string, csv: string): void {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${nombreArchivo}"`);
  res.send(csv);
}

/* ------------------------------- PDF ------------------------------- */

export interface ColumnaPDF {
  titulo: string;
  ancho: number;
  alinear?: 'left' | 'right' | 'center';
  valor: (fila: any) => string;
}

export interface TablaPDF {
  titulo?: string;
  columnas: ColumnaPDF[];
  filas: any[];
  totales?: any;
}

export interface OpcionesPDF {
  titulo: string;
  subtitulo?: string;
  lineasResumen?: string[];
  tablas: TablaPDF[];
  nombreArchivo: string;
}

const MARGEN = 36;
const ALTO_FILA = 18;
const TAM_FUENTE = 7.5;

function recortar(doc: DocumentoPDF, texto: string, ancho: number): string {
  if (doc.widthOfString(texto) <= ancho) return texto;
  let recortado = texto;
  while (recortado.length > 1 && doc.widthOfString(`${recortado}…`) > ancho) {
    recortado = recortado.slice(0, -1);
  }
  return `${recortado}…`;
}

function dibujarTabla(doc: DocumentoPDF, tabla: TablaPDF, yInicial: number): number {
  let y = yInicial;
  const anchoUtil = doc.page.width - MARGEN * 2;
  const sumaAnchos = tabla.columnas.reduce((suma, columna) => suma + columna.ancho, 0) || 1;
  const anchos = tabla.columnas.map((columna) => (columna.ancho / sumaAnchos) * anchoUtil);
  const xs: number[] = [];
  let cursor = MARGEN;
  for (const ancho of anchos) {
    xs.push(cursor);
    cursor += ancho;
  }
  const limite = doc.page.height - MARGEN - 14;

  if (tabla.titulo) {
    if (y + 24 > limite) {
      doc.addPage();
      y = MARGEN;
    }
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text(tabla.titulo, MARGEN, y);
    y += 16;
  }

  const cabecera = (): void => {
    doc.rect(MARGEN, y, anchoUtil, ALTO_FILA).fill('#1e293b');
    doc.font('Helvetica-Bold').fontSize(TAM_FUENTE).fillColor('#ffffff');
    tabla.columnas.forEach((columna, indice) => {
      doc.text(recortar(doc, columna.titulo, anchos[indice] - 6), xs[indice] + 3, y + 5, {
        width: anchos[indice] - 6,
        align: columna.alinear ?? 'left',
        lineBreak: false,
      });
    });
    y += ALTO_FILA;
  };

  const fila = (valores: string[], fondo: string, negrita: boolean): void => {
    if (y + ALTO_FILA > limite) {
      doc.addPage();
      y = MARGEN;
      cabecera();
    }
    if (fondo) {
      doc.rect(MARGEN, y, anchoUtil, ALTO_FILA).fill(fondo);
    }
    doc.font(negrita ? 'Helvetica-Bold' : 'Helvetica').fontSize(TAM_FUENTE).fillColor('#0f172a');
    tabla.columnas.forEach((columna, indice) => {
      doc.text(recortar(doc, valores[indice] ?? '', anchos[indice] - 6), xs[indice] + 3, y + 5, {
        width: anchos[indice] - 6,
        align: columna.alinear ?? 'left',
        lineBreak: false,
      });
    });
    y += ALTO_FILA;
  };

  if (y + ALTO_FILA > limite) {
    doc.addPage();
    y = MARGEN;
  }
  cabecera();

  if (tabla.filas.length === 0) {
    doc.font('Helvetica-Oblique').fontSize(8).fillColor('#64748b').text('Sin registros para mostrar.', MARGEN + 3, y + 5);
    y += ALTO_FILA + 4;
  }

  tabla.filas.forEach((dato, indice) => {
    fila(
      tabla.columnas.map((columna) => columna.valor(dato)),
      indice % 2 === 1 ? '#f1f5f9' : '',
      false,
    );
  });

  if (tabla.totales != null) {
    fila(
      tabla.columnas.map((columna) => columna.valor(tabla.totales)),
      '#e2e8f0',
      true,
    );
  }

  return y + 12;
}

export function enviarPDF(res: Response, opciones: OpcionesPDF): void {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: MARGEN,
    info: { Title: opciones.titulo },
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${opciones.nombreArchivo}"`);
  doc.pipe(res);

  let y = MARGEN;
  doc.font('Helvetica-Bold').fontSize(16).fillColor('#0f172a').text(opciones.titulo, MARGEN, y);
  y = doc.y + 2;

  if (opciones.subtitulo) {
    doc.font('Helvetica').fontSize(9).fillColor('#475569').text(opciones.subtitulo, MARGEN, y);
    y = doc.y + 2;
  }
  y += 2;

  if (opciones.lineasResumen?.length) {
    doc.font('Helvetica').fontSize(8.5).fillColor('#334155');
    for (const linea of opciones.lineasResumen) {
      doc.text(linea, MARGEN, y, { width: doc.page.width - MARGEN * 2 });
      y = doc.y + 1;
    }
  }
  y += 10;

  for (const tabla of opciones.tablas) {
    y = dibujarTabla(doc, tabla, y);
  }

  doc
    .font('Helvetica')
    .fontSize(7)
    .fillColor('#94a3b8')
    .text(
      `Sistema de Abonos · Generado ${new Date().toLocaleString('es-CO')}`,
      MARGEN,
      doc.page.height - 24,
    );

  doc.end();
}
