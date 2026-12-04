import type { ReactNode } from 'react';

export interface LoadingStateProps {
  label?: string;
}

export function LoadingState({
  label = 'Carregando informações da interface...',
}: LoadingStateProps) {
  return (
    <div className="feedback-box" role="status" aria-live="polite">
      <p className="feedback-title">Carregando</p>
      <p className="feedback-text">{label}</p>
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="feedback-box">
      <p className="feedback-title">{title}</p>
      <p className="feedback-text">{description}</p>
      {action ? <div>{action}</div> : null}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Não foi possível concluir a ação',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="feedback-box feedback-error" role="alert">
      <p className="feedback-title">{title}</p>
      <p className="feedback-text">{message}</p>
      {onRetry ? (
        <div>
          <button type="button" className="btn btn-secondary" onClick={onRetry}>
            Tentar novamente
          </button>
        </div>
      ) : null}
    </div>
  );
}

