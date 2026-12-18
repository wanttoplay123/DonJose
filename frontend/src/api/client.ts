export const TOKEN_KEY = 'abonos.token';
export const USUARIO_KEY = 'abonos.usuario';

/**
 * URL base de la API.
 * - Desarrollo: vacío → usa el proxy de Vite (`/api` → localhost:3000).
 * - Producción: `VITE_API_URL` apunta al servicio de la API (Render).
 */
const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

export function urlApi(path: string): string {
  return `${API_BASE}/api${path}`;
}

export interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function obtenerToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function limpiarSesion(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USUARIO_KEY);
}

async function leerError(response: Response): Promise<ApiError> {
  let body: ApiErrorBody = {};
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    // respuesta sin JSON
  }
  return new ApiError(
    response.status,
    body.error?.code ?? 'ERROR_API',
    body.error?.message ?? `Error HTTP ${response.status}`,
  );
}

interface OpcionesRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
}

export async function apiRequest<T>(path: string, opciones: OpcionesRequest = {}): Promise<T> {
  const token = obtenerToken();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opciones.body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(urlApi(path), {
    method: opciones.method ?? 'GET',
    headers,
    body: opciones.body !== undefined ? JSON.stringify(opciones.body) : undefined,
  });

  if (!response.ok) {
    const error = await leerError(response);
    if (response.status === 401 && token && !path.startsWith('/auth/login')) {
      limpiarSesion();
      // HashRouter: evita recargar una ruta que el hosting estático respondería 404.
      window.location.hash = '#/login';
      window.location.reload();
    }
    throw error;
  }

  return (await response.json()) as T;
}

/** Descarga un reporte (CSV/PDF) con el token de sesión y respeta el nombre de archivo del backend. */
export async function descargarArchivo(path: string, nombrePorDefecto: string): Promise<void> {
  const token = obtenerToken();
  const response = await fetch(urlApi(path), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    throw await leerError(response);
  }

  const blob = await response.blob();
  const disposicion = response.headers.get('Content-Disposition') ?? '';
  const coincidencia = /filename="?([^";]+)"?/i.exec(disposicion);
  const nombre = coincidencia?.[1] ?? nombrePorDefecto;

  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}
