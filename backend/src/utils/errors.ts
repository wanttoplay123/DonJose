export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Recurso no encontrado') {
    super(404, 'NO_ENCONTRADO', message);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Datos inválidos') {
    super(400, 'VALIDACION', message);
  }
}
