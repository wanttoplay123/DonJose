import { useEffect } from 'react';
import type { ReactNode } from 'react';

interface ModalProps {
  titulo: string;
  onClose: () => void;
  children: ReactNode;
  ancho?: 'normal' | 'ancho';
}

export function Modal({ titulo, onClose, children, ancho = 'normal' }: ModalProps) {
  useEffect(() => {
    function alPresionarTecla(evento: KeyboardEvent) {
      if (evento.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', alPresionarTecla);
    return () => document.removeEventListener('keydown', alPresionarTecla);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-900/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
    >
      <div
        className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:my-auto sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl ${
          ancho === 'ancho' ? 'sm:max-w-2xl' : 'sm:max-w-lg'
        }`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:px-5 sm:py-4">
          <h2 className="min-w-0 text-base font-semibold text-slate-900">{titulo}</h2>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-2xl leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:h-8 sm:w-8 sm:text-lg"
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>
        <div className="px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-4">
          {children}
        </div>
      </div>
    </div>
  );
}
