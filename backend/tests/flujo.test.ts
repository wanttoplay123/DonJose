import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';
import { fechaHoyBogota } from '../src/utils/periodos';

const DOC_TEST = `TEST-${Date.now()}`;
const EMAIL_ADMIN = 'test-admin@abonos.local';
const EMAIL_COBRADOR = 'test-cobrador@abonos.local';
const PASSWORD = 'Test123*';

let tokenAdmin = '';
let tokenCobrador = '';
let clienteId = 0;
const creditoIds: number[] = [];

const parseBinario = (res: NodeJS.ReadableStream, callback: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
};

beforeAll(async () => {
  const hash = await bcrypt.hash(PASSWORD, 4);
  await prisma.usuario.upsert({
    where: { email: EMAIL_ADMIN },
    update: { passwordHash: hash, rol: 'ADMIN', activo: true },
    create: { nombre: 'Admin Test', email: EMAIL_ADMIN, passwordHash: hash, rol: 'ADMIN' },
  });
  await prisma.usuario.upsert({
    where: { email: EMAIL_COBRADOR },
    update: { passwordHash: hash, rol: 'COBRADOR', activo: true },
    create: { nombre: 'Cobrador Test', email: EMAIL_COBRADOR, passwordHash: hash, rol: 'COBRADOR' },
  });

  const loginAdmin = await request(app).post('/api/auth/login').send({ email: EMAIL_ADMIN, password: PASSWORD });
  expect(loginAdmin.status).toBe(200);
  tokenAdmin = loginAdmin.body.data.token;

  const loginCobrador = await request(app).post('/api/auth/login').send({ email: EMAIL_COBRADOR, password: PASSWORD });
  expect(loginCobrador.status).toBe(200);
  tokenCobrador = loginCobrador.body.data.token;
});

afterAll(async () => {
  if (creditoIds.length) {
    await prisma.abono.deleteMany({ where: { creditoId: { in: creditoIds } } });
    await prisma.cuota.deleteMany({ where: { creditoId: { in: creditoIds } } });
    await prisma.credito.deleteMany({ where: { id: { in: creditoIds } } });
  }
  await prisma.cliente.deleteMany({ where: { documento: DOC_TEST } });
  await prisma.usuario.deleteMany({ where: { email: { in: [EMAIL_ADMIN, EMAIL_COBRADOR] } } });
  await prisma.$disconnect();
});

describe('autenticación y autorización', () => {
  it('rechaza login con contraseña incorrecta', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: EMAIL_ADMIN, password: 'mal' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('CREDENCIALES_INVALIDAS');
  });

  it('protege endpoints sin token', async () => {
    const res = await request(app).get('/api/clientes');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('NO_AUTENTICADO');
  });

  it('devuelve el perfil con token válido', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${tokenAdmin}`);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(EMAIL_ADMIN);
    expect(res.body.data.passwordHash).toBeUndefined();
  });

  it('un COBRADOR no puede castigar créditos', async () => {
    const res = await request(app)
      .post('/api/creditos/999999/castigar')
      .set('Authorization', `Bearer ${tokenCobrador}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('SIN_PERMISO');
  });
});

describe('flujo completo: cliente → crédito con interés → abonos → reportes', () => {
  let creditoId = 0;

  it('crea un cliente', async () => {
    const res = await request(app)
      .post('/api/clientes')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ nombre: 'Cliente Prueba', documento: DOC_TEST, telefono: '3000000000' });
    expect(res.status).toBe(201);
    clienteId = res.body.data.id;
    expect(clienteId).toBeGreaterThan(0);
  });

  it('rechaza documento duplicado', async () => {
    const res = await request(app)
      .post('/api/clientes')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ nombre: 'Otro', documento: DOC_TEST });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DOCUMENTO_DUPLICADO');
  });

  it('crea un crédito de $1.000.000 con 20% de interés y 4 cuotas', async () => {
    const res = await request(app)
      .post('/api/creditos')
      .set('Authorization', `Bearer ${tokenCobrador}`)
      .send({
        clienteId,
        montoCapital: 100_000_000,
        interesPorcentaje: 20,
        numeroCuotas: 4,
        fechaInicio: new Date().toISOString(),
      });
    expect(res.status).toBe(201);
    creditoId = res.body.data.id;
    creditoIds.push(creditoId);
    expect(res.body.data.montoInteres).toBe(20_000_000);
    expect(res.body.data.montoTotal).toBe(120_000_000);
    expect(res.body.data.estado).toBe('PENDIENTE');
    expect(res.body.data.cuotas).toHaveLength(4);
    expect(res.body.data.cuotas[0].monto).toBe(30_000_000);
  });

  it('registra un abono parcial y recalcula saldo y estado', async () => {
    const res = await request(app)
      .post(`/api/creditos/${creditoId}/abonos`)
      .set('Authorization', `Bearer ${tokenCobrador}`)
      .send({ monto: 30_000_000, metodoPago: 'EFECTIVO' });
    expect(res.status).toBe(201);
    expect(res.body.data.credito.saldo).toBe(90_000_000);
    expect(res.body.data.credito.estado).toBe('PARCIAL');
  });

  it('rechaza un abono que supera el saldo', async () => {
    const res = await request(app)
      .post(`/api/creditos/${creditoId}/abonos`)
      .set('Authorization', `Bearer ${tokenCobrador}`)
      .send({ monto: 90_000_001 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MONTO_EXCEDE_SALDO');
  });

  it('rechaza abono en cero o negativo', async () => {
    const res = await request(app)
      .post(`/api/creditos/${creditoId}/abonos`)
      .set('Authorization', `Bearer ${tokenCobrador}`)
      .send({ monto: 0 });
    expect(res.status).toBe(400);
  });

  it('completa el pago y marca PAGADO', async () => {
    const res = await request(app)
      .post(`/api/creditos/${creditoId}/abonos`)
      .set('Authorization', `Bearer ${tokenCobrador}`)
      .send({ monto: 90_000_000, metodoPago: 'TRANSFERENCIA', referencia: 'TRX-TEST' });
    expect(res.status).toBe(201);
    expect(res.body.data.credito.saldo).toBe(0);
    expect(res.body.data.credito.estado).toBe('PAGADO');
  });

  it('rechaza abonos sobre un crédito pagado', async () => {
    const res = await request(app)
      .post(`/api/creditos/${creditoId}/abonos`)
      .set('Authorization', `Bearer ${tokenCobrador}`)
      .send({ monto: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CREDITO_PAGADO');
  });

  it('detalle del crédito: ganancia realizada = interés completo', async () => {
    const res = await request(app)
      .get(`/api/creditos/${creditoId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(res.status).toBe(200);
    expect(res.body.data.estado).toBe('PAGADO');
    expect(res.body.data.resumen.gananciaRealizada).toBe(20_000_000);
    expect(res.body.data.resumen.saldo).toBe(0);
    expect(res.body.data.cuotas.every((cuota: { estado: string }) => cuota.estado === 'PAGADA')).toBe(true);
  });

  it('castiga un crédito y genera pérdida realizada', async () => {
    const creado = await request(app)
      .post('/api/creditos')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ clienteId, montoCapital: 50_000_000, interesPorcentaje: 10, numeroCuotas: 1, fechaInicio: new Date().toISOString() });
    expect(creado.status).toBe(201);
    const idCastigo = creado.body.data.id;
    creditoIds.push(idCastigo);

    const castigado = await request(app)
      .post(`/api/creditos/${idCastigo}/castigar`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(castigado.status).toBe(200);
    expect(castigado.body.data.estado).toBe('CASTIGADO');
    expect(castigado.body.data.resumen.perdidaRealizada).toBe(50_000_000);

    const abono = await request(app)
      .post(`/api/creditos/${idCastigo}/abonos`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ monto: 10_000_000 });
    expect(abono.status).toBe(409);
    expect(abono.body.error.code).toBe('CREDITO_CASTIGADO');
  });

  it('reportes JSON: resumen y estado de cuenta incluyen los datos esperados', async () => {
    const resumen = await request(app)
      .get('/api/reportes/resumen')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(resumen.status).toBe(200);
    expect(resumen.body.data.gananciaRealizada).toBeGreaterThanOrEqual(20_000_000);
    expect(resumen.body.data.perdidaRealizada).toBeGreaterThanOrEqual(50_000_000);
    expect(resumen.body.data.abonosPorMes).toHaveLength(6);

    const estado = await request(app)
      .get(`/api/reportes/estado-cuenta/${clienteId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(estado.status).toBe(200);
    expect(estado.body.data.cliente.documento).toBe(DOC_TEST);
    expect(estado.body.data.abonos.length).toBeGreaterThanOrEqual(2);
  });

  it('reportes CSV: cabecera, BOM y separador ;', async () => {
    const res = await request(app)
      .get('/api/reportes/ganancias-perdidas?formato=csv')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.text).toContain('sep=;');
    expect(res.text).toContain('Ganancia realizada');
  });

  it('reportes PDF: devuelve un PDF válido', async () => {
    const res = await request(app)
      .get('/api/reportes/cartera?formato=pdf')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .buffer(true)
      .parse(parseBinario);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    const cuerpo = res.body as Buffer;
    expect(cuerpo.length).toBeGreaterThan(500);
    expect(cuerpo.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('estado de cuenta PDF se genera', async () => {
    const res = await request(app)
      .get(`/api/reportes/estado-cuenta/${clienteId}?formato=pdf`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .buffer(true)
      .parse(parseBinario);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect((res.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });

  it('rechaza créditos con capital, interés o cuotas inválidas', async () => {
    const casos = [
      { montoCapital: 0, numeroCuotas: 1 },
      { montoCapital: 100_000_000, interesPorcentaje: -1, numeroCuotas: 1 },
      { montoCapital: 100_000_000, numeroCuotas: 0 },
    ];
    for (const caso of casos) {
      const res = await request(app)
        .post('/api/creditos')
        .set('Authorization', `Bearer ${tokenCobrador}`)
        .send({ clienteId, ...caso });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDACION');
    }
  });

  it('crea un crédito con interés fijo manual sin porcentaje', async () => {
    const res = await request(app)
      .post('/api/creditos')
      .set('Authorization', `Bearer ${tokenCobrador}`)
      .send({
        clienteId,
        montoCapital: 20_000_000,
        montoInteres: 3_000_000,
        numeroCuotas: 2,
        fechaInicio: new Date().toISOString(),
      });
    expect(res.status).toBe(201);
    creditoIds.push(res.body.data.id);
    expect(res.body.data.interesPorcentaje).toBeNull();
    expect(res.body.data.montoInteres).toBe(3_000_000);
    expect(res.body.data.montoTotal).toBe(23_000_000);
    expect(res.body.data.cuotas.map((cuota: { monto: number }) => cuota.monto)).toEqual([11_500_000, 11_500_000]);
    expect(res.body.data.estado).toBe('PENDIENTE');
  });

  it('clientes: el saldo pendiente coincide con el estado de cuenta', async () => {
    const lista = await request(app)
      .get(`/api/clientes?buscar=${encodeURIComponent(DOC_TEST)}`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(lista.status).toBe(200);
    const fila = lista.body.data.find((cliente: { documento: string }) => cliente.documento === DOC_TEST);
    expect(fila).toBeTruthy();

    const estado = await request(app)
      .get(`/api/reportes/estado-cuenta/${clienteId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(estado.status).toBe(200);
    expect(fila.saldoPendiente).toBe(estado.body.data.totales.saldo);
    expect(fila.saldoPendiente).toBe(78_000_000);
    expect(fila.creditosActivos).toBe(1);
  });

  it('resumen financiero: balance y utilidad proyectada cuadran con sus fórmulas', async () => {
    const res = await request(app)
      .get('/api/reportes/resumen')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.balance).toBe(d.gananciaRealizada - d.perdidaRealizada);
    expect(d.utilidadProyectada).toBe(d.gananciaRealizada + d.gananciaPotencial - d.perdidaPotencial);
    expect(d.carteraPendiente).toBe(d.totalPorCobrar - d.totalAbonado);
  });

  it('reporte de abonos: filtro por rango, totales y descargas CSV/PDF', async () => {
    const hoy = new Date().toISOString().slice(0, 10);
    const rango = await request(app)
      .get(`/api/reportes/abonos?formato=json&clienteId=${clienteId}&desde=${hoy}&hasta=${hoy}`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(rango.status).toBe(200);
    expect(rango.body.data.filas).toHaveLength(2);
    expect(rango.body.data.totales.monto).toBe(120_000_000);
    expect(
      rango.body.data.filas.every((fila: { cliente: string }) => fila.cliente === 'Cliente Prueba'),
    ).toBe(true);

    const csv = await request(app)
      .get(`/api/reportes/abonos?formato=csv&clienteId=${clienteId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain('sep=;');
    expect(csv.text).toContain('Cliente Prueba');
    expect(csv.text).toContain('1200000');

    const pdf = await request(app)
      .get(`/api/reportes/abonos?formato=pdf&clienteId=${clienteId}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .buffer(true)
      .parse(parseBinario);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
  });

  it('todos los reportes descargan en CSV y PDF', async () => {
    const rutasCsv = [
      '/api/reportes/resumen?formato=csv',
      '/api/reportes/cartera?formato=csv',
      '/api/reportes/ganancias-perdidas?formato=csv',
      `/api/reportes/estado-cuenta/${clienteId}?formato=csv`,
      '/api/reportes/morosos?formato=csv&diasMinimos=0',
    ];
    for (const ruta of rutasCsv) {
      const res = await request(app).get(ruta).set('Authorization', `Bearer ${tokenAdmin}`);
      expect(res.status, ruta).toBe(200);
      expect(res.headers['content-type'], ruta).toContain('text/csv');
      expect(res.headers['content-disposition'], ruta).toContain('attachment');
      expect(res.text, ruta).toContain('sep=;');
    }

    const rutasPdf = [
      '/api/reportes/resumen?formato=pdf',
      '/api/reportes/cartera?formato=pdf',
      '/api/reportes/ganancias-perdidas?formato=pdf',
      `/api/reportes/estado-cuenta/${clienteId}?formato=pdf`,
      '/api/reportes/morosos?formato=pdf&diasMinimos=0',
    ];
    for (const ruta of rutasPdf) {
      const res = await request(app)
        .get(ruta)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .buffer(true)
        .parse(parseBinario);
      expect(res.status, ruta).toBe(200);
      expect(res.headers['content-type'], ruta).toContain('application/pdf');
      expect(res.headers['content-disposition'], ruta).toContain('attachment');
      const cuerpo = res.body as Buffer;
      expect(cuerpo.length, ruta).toBeGreaterThan(500);
      expect(cuerpo.subarray(0, 4).toString(), ruta).toBe('%PDF');
    }
  });

  it('todos los reportes descargan en Excel (.xlsx) con formato profesional', async () => {
    const rutas = [
      '/api/reportes/resumen?formato=xlsx',
      '/api/reportes/cartera?formato=xlsx',
      '/api/reportes/ganancias-perdidas?formato=xlsx',
      `/api/reportes/estado-cuenta/${clienteId}?formato=xlsx`,
      '/api/reportes/abonos?formato=xlsx',
      '/api/reportes/morosos?formato=xlsx&diasMinimos=0',
    ];
    for (const ruta of rutas) {
      const res = await request(app)
        .get(ruta)
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .buffer(true)
        .parse(parseBinario);
      expect(res.status, ruta).toBe(200);
      expect(res.headers['content-type'], ruta).toContain(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      expect(res.headers['content-disposition'], ruta).toContain('attachment');
      expect(res.headers['content-disposition'], ruta).toContain('.xlsx');
      const cuerpo = res.body as Buffer;
      expect(cuerpo.length, ruta).toBeGreaterThan(1000);
      expect(cuerpo.subarray(0, 2).toString(), ruta).toBe('PK');
    }

    const gyp = await request(app)
      .get('/api/reportes/ganancias-perdidas?formato=xlsx')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .buffer(true)
      .parse(parseBinario);
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(gyp.body as Buffer);
    expect(libro.worksheets.map((hoja) => hoja.name)).toEqual(['Resumen', 'Detalle']);

    const resumen = libro.getWorksheet('Resumen')!;
    expect(resumen.getCell('A1').value).toBe('Ganancias y pérdidas');

    const detalle = libro.getWorksheet('Detalle')!;
    let numeroCabecera = 0;
    detalle.eachRow((fila, numero) => {
      if (fila.getCell(1).value === 'Crédito') numeroCabecera = numero;
    });
    expect(numeroCabecera).toBeGreaterThan(0);
    const celdaCabecera = detalle.getRow(numeroCabecera).getCell(2);
    expect(celdaCabecera.value).toBe('Cliente');
    expect(celdaCabecera.font?.bold).toBe(true);
    expect(celdaCabecera.fill).toMatchObject({
      type: 'pattern',
      fgColor: { argb: 'FF1E293B' },
    });
    expect(detalle.views[0]).toMatchObject({ state: 'frozen' });
    const celdaCapital = detalle.getRow(numeroCabecera + 1).getCell(3);
    expect(typeof celdaCapital.value).toBe('number');
    expect(String(celdaCapital.numFmt)).toContain('$');

    let filaTotal = 0;
    detalle.eachRow((fila, numero) => {
      if (fila.getCell(2).value === 'TOTAL') filaTotal = numero;
    });
    expect(filaTotal).toBeGreaterThan(numeroCabecera);
    expect(detalle.getRow(filaTotal).getCell(2).font?.bold).toBe(true);

    const estado = await request(app)
      .get(`/api/reportes/estado-cuenta/${clienteId}?formato=xlsx`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .buffer(true)
      .parse(parseBinario);
    const libroEstado = new ExcelJS.Workbook();
    await libroEstado.xlsx.load(estado.body as Buffer);
    expect(libroEstado.worksheets.map((hoja) => hoja.name)).toEqual([
      'Resumen',
      'Créditos',
      'Historial abonos',
    ]);

    // Los indicadores del resumen van en pesos colombianos, no en centavos.
    const resumenJson = await request(app)
      .get('/api/reportes/resumen')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(resumenJson.status).toBe(200);
    const resumenXlsx = await request(app)
      .get('/api/reportes/resumen?formato=xlsx')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .buffer(true)
      .parse(parseBinario);
    const libroResumen = new ExcelJS.Workbook();
    await libroResumen.xlsx.load(resumenXlsx.body as Buffer);
    const hojaResumen = libroResumen.worksheets[0];
    let filaCapital = 0;
    hojaResumen.eachRow((fila, numero) => {
      if (fila.getCell(1).value === 'Capital prestado') filaCapital = numero;
    });
    expect(filaCapital).toBeGreaterThan(0);
    expect(hojaResumen.getRow(filaCapital).getCell(2).value).toBe(
      Math.round(resumenJson.body.data.capitalPrestado / 100),
    );
  });

  it('ganancias y pérdidas: el modo todo sigue cuadrando con el resumen del dashboard', async () => {
    const gyp = await request(app)
      .get('/api/reportes/ganancias-perdidas?formato=json')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    const dash = await request(app)
      .get('/api/reportes/resumen')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(gyp.status).toBe(200);
    expect(dash.status).toBe(200);

    const d = gyp.body.data;
    const r = dash.body.data;
    expect(d.filtro.esTodo).toBe(true);
    expect(d.filtro.periodo).toBe('todo');
    expect(d.filtro.etiqueta).toBe('Todo el histórico');
    expect(d.resumen.capitalPrestado).toBe(r.capitalPrestado);
    expect(d.resumen.totalPorCobrar).toBe(r.totalPorCobrar);
    expect(d.resumen.totalAbonado).toBe(r.totalAbonado);
    expect(d.resumen.abonadoAcumulado).toBe(r.totalAbonado);
    expect(d.resumen.carteraPendiente).toBe(r.carteraPendiente);
    expect(d.resumen.gananciaRealizada).toBe(r.gananciaRealizada);
    expect(d.resumen.gananciaPotencial).toBe(r.gananciaPotencial);
    expect(d.resumen.perdidaRealizada).toBe(r.perdidaRealizada);
    expect(d.resumen.perdidaPotencial).toBe(r.perdidaPotencial);
    expect(d.resumen.balance).toBe(r.balance);
    expect(d.resumen.utilidadProyectada).toBe(r.utilidadProyectada);

    const campos = [
      'capital',
      'interes',
      'total',
      'abonado',
      'abonadoAcumulado',
      'saldo',
      'gananciaRealizada',
      'gananciaPendiente',
      'perdidaRealizada',
      'perdidaPotencial',
    ];
    for (const campo of campos) {
      const suma = d.filas.reduce((total: number, fila: Record<string, number>) => total + fila[campo], 0);
      expect(d.totales[campo], campo).toBe(suma);
    }
    expect(d.resumen.balance).toBe(d.resumen.gananciaRealizada - d.resumen.perdidaRealizada);
    expect(d.resumen.utilidadProyectada).toBe(
      d.resumen.gananciaRealizada + d.resumen.gananciaPotencial - d.resumen.perdidaPotencial,
    );
    expect(d.resumen.carteraPendiente).toBe(d.resumen.totalPorCobrar - d.resumen.abonadoAcumulado);
  });

  it('ganancias y pérdidas: presets de día, semana, mes, trimestre, semestre y año', async () => {
    const hoy = fechaHoyBogota();
    const periodos = ['dia', 'semana', 'mes', 'trimestre', 'semestre', 'anio'];
    for (const periodo of periodos) {
      const res = await request(app)
        .get(`/api/reportes/ganancias-perdidas?formato=json&periodo=${periodo}&fecha=${hoy}`)
        .set('Authorization', `Bearer ${tokenAdmin}`);
      expect(res.status, periodo).toBe(200);
      const d = res.body.data;
      expect(d.filtro.periodo, periodo).toBe(periodo);
      expect(d.filtro.fechaReferencia, periodo).toBe(hoy);
      expect(d.filtro.desde, periodo).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(d.filtro.hasta, periodo).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(d.filtro.desde <= d.filtro.hasta, periodo).toBe(true);
      expect(d.filtro.etiqueta.length, periodo).toBeGreaterThan(4);
      expect(d.resumen.balance, periodo).toBe(
        d.resumen.gananciaRealizada - d.resumen.perdidaRealizada,
      );
      expect(d.resumen.utilidadProyectada, periodo).toBe(
        d.resumen.gananciaRealizada + d.resumen.gananciaPotencial - d.resumen.perdidaPotencial,
      );
      expect(d.resumen.carteraPendiente, periodo).toBe(
        d.resumen.totalPorCobrar - d.resumen.abonadoAcumulado,
      );
      expect(d.resumen.totalAbonado, periodo).toBeLessThanOrEqual(d.resumen.abonadoAcumulado);
    }

    const dia = await request(app)
      .get(`/api/reportes/ganancias-perdidas?formato=json&periodo=dia&fecha=${hoy}`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(dia.status).toBe(200);
    expect(dia.body.data.filtro.etiqueta).toContain('Día ·');
    expect(dia.body.data.resumen.totalAbonado).toBeGreaterThanOrEqual(120_000_000);
    expect(dia.body.data.resumen.gananciaRealizada).toBeGreaterThanOrEqual(20_000_000);
  });

  it('ganancias y pérdidas: rango personalizado vacío, filtros coherentes y validaciones', async () => {
    const vacio = await request(app)
      .get(
        '/api/reportes/ganancias-perdidas?formato=json&periodo=personalizado&desde=2020-01-01&hasta=2020-12-31',
      )
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(vacio.status).toBe(200);
    expect(vacio.body.data.filtro.etiqueta).toBe('Del 1 ene 2020 al 31 dic 2020');
    expect(vacio.body.data.filas).toHaveLength(0);
    expect(vacio.body.data.resumen.capitalPrestado).toBe(0);
    expect(vacio.body.data.resumen.totalPorCobrar).toBe(0);
    expect(vacio.body.data.resumen.totalAbonado).toBe(0);
    expect(vacio.body.data.resumen.balance).toBe(0);
    expect(vacio.body.data.resumen.utilidadProyectada).toBe(0);

    const casosInvalidos = [
      '/api/reportes/ganancias-perdidas?periodo=personalizado&desde=2026-12-10',
      '/api/reportes/ganancias-perdidas?periodo=personalizado&desde=2026-12-18&hasta=2026-12-10',
      '/api/reportes/ganancias-perdidas?periodo=trimestre&fecha=2026-02-30',
      '/api/reportes/ganancias-perdidas?periodo=invalido',
    ];
    for (const ruta of casosInvalidos) {
      const res = await request(app).get(ruta).set('Authorization', `Bearer ${tokenAdmin}`);
      expect(res.status, ruta).toBe(400);
      expect(res.body.error.code, ruta).toBe('VALIDACION');
    }
  });

  it('ganancias y pérdidas: CSV y PDF respetan el período y los nuevos totales', async () => {
    const ruta =
      '/api/reportes/ganancias-perdidas?periodo=personalizado&desde=2020-01-01&hasta=2020-12-31';
    const csv = await request(app)
      .get(`${ruta}&formato=csv`)
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['content-disposition']).toContain('attachment');
    expect(csv.text).toContain('Período: Del 1 ene 2020 al 31 dic 2020');
    expect(csv.text).toContain('Abonado acumulado');
    expect(csv.text).toContain('Ganancia realizada');

    const pdf = await request(app)
      .get(`${ruta}&formato=pdf`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .buffer(true)
      .parse(parseBinario);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.headers['content-disposition']).toContain('attachment');
    const cuerpo = pdf.body as Buffer;
    expect(cuerpo.length).toBeGreaterThan(500);
    expect(cuerpo.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('devuelve la línea de tiempo por persona con cuotas y abonos', async () => {
    const res = await request(app)
      .get('/api/reportes/linea-tiempo')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.items)).toBe(true);
    const encontrado = res.body.data.items.find(
      (item: { clienteId: number }) => item.clienteId === clienteId,
    );
    expect(encontrado).toBeDefined();
    expect(encontrado.fechaInicio).toBeTruthy();
    expect(Array.isArray(encontrado.cuotas)).toBe(true);
    expect(Array.isArray(encontrado.abonos)).toBe(true);
  });
});
