export type TransitionErrorCode =
  | 'INVALID_TRANSITION'
  | 'PERMISSION_DENIED'
  | 'PRECONDITION_FAILED'
  | 'CONCURRENCY_CONFLICT'
  | 'ENTITY_NOT_FOUND';

export class TransitionError extends Error {
  readonly code: TransitionErrorCode;
  readonly httpStatus: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: TransitionErrorCode,
    httpStatus: number,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

export class InvalidTransitionError extends TransitionError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('INVALID_TRANSITION', 409, message, details);
  }
}

export class PermissionDeniedError extends TransitionError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('PERMISSION_DENIED', 403, message, details);
  }
}

export class PreconditionFailedError extends TransitionError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('PRECONDITION_FAILED', 422, message, details);
  }
}

export class ConcurrencyConflictError extends TransitionError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('CONCURRENCY_CONFLICT', 409, message, details);
  }
}

export class EntityNotFoundError extends TransitionError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('ENTITY_NOT_FOUND', 404, message, details);
  }
}

