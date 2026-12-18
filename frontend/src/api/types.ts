export type Rol = 'ADMIN' | 'COBRADOR';
export type EstadoCredito = 'PENDIENTE' | 'PARCIAL' | 'PAGADO' | 'EN_MORA' | 'CASTIGADO';
export type EstadoCuota = 'PENDIENTE' | 'PAGADA' | 'VENCIDA';
export type MetodoPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA' | 'OTRO';
export type PeriodoGanancias =
  | 'todo'
  | 'dia'
  | 'semana'
  | 'mes'
  | 'trimestre'
  | 'semestre'
  | 'anio'
  | 'personalizado';

export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: Rol;
}

export interface LoginRespuesta {
  token: string;
  usuario: Usuario;
}

export interface Cliente {
  id: number;
  nombre: string;
  documento: string;
  telefono: string | null;
  direccion: string | null;
  notas: string | null;
  activo: boolean;
  creadoEn: string;
  creditosActivos?: number;
  saldoPendiente?: number;
}

export interface MetaPagina {
  page: number;
  pageSize: number;
  total: number;
  totalPaginas: number;
}

export interface ListaRespuesta<T> {
  data: T[];
  meta: MetaPagina;
}

export interface CreditoListado {
  id: number;
  cliente: { id: number; nombre: string; documento: string };
  montoCapital: number;
  interesPorcentaje: number | null;
  montoInteres: number;
  montoTotal: number;
  fechaInicio: string;
  numeroCuotas: number;
  estado: EstadoCredito;
  abonado: number;
  saldo: number;
  gananciaRealizada: number;
  gananciaPendiente: number;
  diasAtraso: number;
  creadoEn: string;
}

export interface Cuota {
  id: number;
  numero: number;
  monto: number;
  fechaVencimiento: string;
  estado: EstadoCuota;
}

export interface Abono {
  id: number;
  monto: number;
  fecha: string;
  metodoPago: MetodoPago;
  referencia: string | null;
  nota: string | null;
  registradoPor: { id: number; nombre: string };
  creadoEn?: string;
}

export interface ResumenCredito {
  abonado: number;
  saldo: number;
  porcentajeCobrado: number;
  gananciaRealizada: number;
  gananciaPendiente: number;
  capitalNoRecuperado: number;
  perdidaRealizada: number;
  perdidaPotencial: number;
  diasAtraso: number;
  estadoEfectivo: EstadoCredito;
}

export interface CreditoDetalle {
  id: number;
  cliente: Cliente;
  montoCapital: number;
  interesPorcentaje: number | null;
  montoInteres: number;
  montoTotal: number;
  fechaInicio: string;
  numeroCuotas: number;
  estado: EstadoCredito;
  fechaCastigo: string | null;
  creadoEn: string;
  creadoPor: { id: number; nombre: string };
  cuotas: Cuota[];
  abonos: Abono[];
  resumen: ResumenCredito;
}

export interface ResumenFinanciero {
  generadoEn: string;
  capitalPrestado: number;
  totalPorCobrar: number;
  totalAbonado: number;
  carteraPendiente: number;
  gananciaRealizada: number;
  gananciaPotencial: number;
  perdidaRealizada: number;
  perdidaPotencial: number;
  balance: number;
  utilidadProyectada: number;
  creditosActivos: number;
  clientesEnMora: number;
  abonosDelMes: number;
  abonosPorMes: {
    mes: string;
    etiqueta: string;
    etiquetaLarga: string;
    total: number;
    cantidad: number;
    ultimoAbono: string | null;
  }[];
  carteraPorEstado: { estado: EstadoCredito; cantidad: number; saldo: number }[];
}

export interface FilaAbonoReporte {
  id: number | null;
  fecha: string | null;
  cliente: string;
  documento: string;
  creditoId: number | null;
  monto: number;
  metodoPago: string;
  referencia: string;
  nota: string;
  registradoPor: string;
}

export interface ReporteAbonos {
  generadoEn: string;
  filas: FilaAbonoReporte[];
  totales: FilaAbonoReporte;
}

export interface FilaGanancias {
  creditoId: number | null;
  cliente: string;
  capital: number;
  interes: number;
  total: number;
  abonado: number;
  abonadoAcumulado: number;
  saldo: number;
  gananciaRealizada: number;
  gananciaPendiente: number;
  perdidaRealizada: number;
  perdidaPotencial: number;
  estado: string;
}

export interface EstadoCreditoCliente {
  id: number;
  fechaInicio: string;
  montoCapital: number;
  montoInteres: number;
  montoTotal: number;
  numeroCuotas: number;
  estado: EstadoCredito;
  abonado: number;
  saldo: number;
  gananciaRealizada: number;
  gananciaPendiente: number;
  diasAtraso: number;
}

export interface AbonoEstadoCuenta {
  id: number;
  fecha: string;
  creditoId: number;
  monto: number;
  metodoPago: MetodoPago;
  referencia: string;
  nota: string;
  registradoPor: string;
}

export interface EstadoCuenta {
  generadoEn: string;
  cliente: {
    id: number;
    nombre: string;
    documento: string;
    telefono: string;
    direccion: string;
    notas: string;
  };
  creditos: EstadoCreditoCliente[];
  abonos: AbonoEstadoCuenta[];
  totales: {
    capital: number;
    intereses: number;
    total: number;
    abonado: number;
    saldo: number;
    gananciaRealizada: number;
  };
}

export interface ReporteGanancias {
  generadoEn: string;
  filtro: {
    periodo: PeriodoGanancias;
    etiqueta: string;
    fechaReferencia: string | null;
    desde: string | null;
    hasta: string | null;
    corte: string;
    esTodo: boolean;
  };
  resumen: {
    capitalPrestado: number;
    totalPorCobrar: number;
    totalAbonado: number;
    abonadoAcumulado: number;
    carteraPendiente: number;
    gananciaRealizada: number;
    gananciaPotencial: number;
    perdidaRealizada: number;
    perdidaPotencial: number;
    balance: number;
    utilidadProyectada: number;
  };
  filas: FilaGanancias[];
  totales: FilaGanancias;
}

export interface CuotaLineaTiempo {
  id: number;
  numero: number;
  monto: number;
  fechaVencimiento: string;
  estado: EstadoCuota;
}

export interface AbonoLineaTiempo {
  id: number;
  monto: number;
  fecha: string;
  metodoPago: MetodoPago;
  referencia: string;
  nota: string;
}

export interface LineaTiempoItem {
  creditoId: number;
  clienteId: number;
  clienteNombre: string;
  documento: string;
  telefono: string;
  montoCapital: number;
  montoInteres: number;
  montoTotal: number;
  abonado: number;
  saldo: number;
  porcentajeCobrado: number;
  diasAtraso: number;
  estado: EstadoCredito;
  fechaInicio: string;
  fechaFinEstimada: string;
  fechaPagoFinal: string | null;
  fechaCastigo?: string | null;
  cuotas: CuotaLineaTiempo[];
  abonos: AbonoLineaTiempo[];
}

export interface LineaTiempoRespuesta {
  generadoEn: string;
  items: LineaTiempoItem[];
}
