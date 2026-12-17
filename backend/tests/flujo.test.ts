import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { app } from '../src/app';
import { prisma } from '../src/config/prisma';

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
});
