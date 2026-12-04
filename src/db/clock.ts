import { AsyncLocalStorage } from 'node:async_hooks';

const clock = new AsyncLocalStorage<Date>();

/** Request-scoped demo clock. No process-global Date patch or execution bypass. */
export function workflowNow(): Date {
  return new Date((clock.getStore() ?? new Date()).getTime());
}

export function withWorkflowClock<T>(date: Date, fn: () => T): T {
  if (!Number.isFinite(date.getTime())) throw new Error('Relógio de simulação inválido.');
  return clock.run(new Date(date.getTime()), fn);
}
