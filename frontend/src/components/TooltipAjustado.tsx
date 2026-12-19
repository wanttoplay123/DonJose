import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Mantiene un tooltip completamente dentro de la pantalla (derecha, izquierda,
 * arriba y abajo), sin depender del tamaño del contenedor de la gráfica.
 *
 * Se coloca como capa interior del tooltip de recharts. `clave` debe cambiar
 * cuando cambia la posición del cursor (coordinate de recharts) para volver a
 * medir y corregir el desplazamiento.
 */
export function TooltipAjustado({
  children,
  className,
  clave,
}: {
  children: ReactNode;
  className?: string;
  clave: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [ajuste, setAjuste] = useState({ clave: '', x: 0, y: 0 });
  // Si la clave cambió, aún no hay desplazamiento válido: se parte de cero.
  const desplazamiento = ajuste.clave === clave ? ajuste : { x: 0, y: 0 };

  useLayoutEffect(() => {
    const nodo = ref.current;
    if (!nodo) return;

    const margen = 8;
    const rect = nodo.getBoundingClientRect();
    const actual = ajuste.clave === clave ? ajuste : { x: 0, y: 0 };

    let dx = 0;
    let dy = 0;
    if (rect.right > window.innerWidth - margen) {
      dx = window.innerWidth - margen - rect.right;
    } else if (rect.left < margen) {
      dx = margen - rect.left;
    }
    if (rect.bottom > window.innerHeight - margen) {
      dy = window.innerHeight - margen - rect.bottom;
    } else if (rect.top < margen) {
      dy = margen - rect.top;
    }
    // Seguridad: si aun así queda fuera (pantallas muy pequeñas), se pega al borde.
    if (rect.left + dx < margen) dx = margen - rect.left;
    if (rect.top + dy < margen) dy = margen - rect.top;

    const x = actual.x + dx;
    const y = actual.y + dy;
    if (x !== actual.x || y !== actual.y || ajuste.clave !== clave) {
      setAjuste({ clave, x, y });
    }
  }, [clave, ajuste]);

  useEffect(() => {
    const reiniciar = () => setAjuste({ clave: '', x: 0, y: 0 });
    window.addEventListener('scroll', reiniciar, true);
    window.addEventListener('resize', reiniciar);
    return () => {
      window.removeEventListener('scroll', reiniciar, true);
      window.removeEventListener('resize', reiniciar);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={{ transform: `translate(${desplazamiento.x}px, ${desplazamiento.y}px)` }}
    >
      {children}
    </div>
  );
}
