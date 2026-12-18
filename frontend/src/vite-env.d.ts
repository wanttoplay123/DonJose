/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base de la API en producción (ej. https://sistema-abonos-api.onrender.com). Vacío en desarrollo usa el proxy de Vite. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
