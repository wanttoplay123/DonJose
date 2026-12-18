import { CalendarioLineaTiempo } from '../components/CalendarioLineaTiempo';

export function CalendarioPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Agenda y Línea de Tiempo
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Seguimiento completo por cliente: inicio de deuda, abonos con fecha, cuotas vencidas y pagos totales.
        </p>
      </header>
      <CalendarioLineaTiempo />
    </div>
  );
}
