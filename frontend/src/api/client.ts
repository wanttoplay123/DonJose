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

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`/api${path}`, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    let body: ApiErrorBody = {};
    try {
      body = (await response.json()) as ApiErrorBody;
    } catch {
      // respuesta sin JSON
    }
    throw new ApiError(
      response.status,
      body.error?.code ?? 'ERROR_API',
      body.error?.message ?? `Error HTTP ${response.status}`,
    );
  }

  return (await response.json()) as T;
}
