import type { ReactNode } from 'react';

export interface SectionCardProps {
  title: string;
  description?: string;
  badge?: ReactNode;
  children: ReactNode;
}

export function SectionCard({
  title,
  description,
  badge,
  children,
}: SectionCardProps) {
  return (
    <section className="section-card">
      <header className="section-card-header">
        <div>
          <h2 className="section-title">{title}</h2>
          {description ? (
            <p className="section-description">{description}</p>
          ) : null}
        </div>
        {badge ? <div>{badge}</div> : null}
      </header>
      <div>{children}</div>
    </section>
  );
}

