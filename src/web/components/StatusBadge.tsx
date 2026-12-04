import type { ReactNode } from 'react';

export type BadgeTone = 'info' | 'warn' | 'danger' | 'success' | 'neutral';

export interface StatusBadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
}

export function StatusBadge({ tone = 'neutral', children }: StatusBadgeProps) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

