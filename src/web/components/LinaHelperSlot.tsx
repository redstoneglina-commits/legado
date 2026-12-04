import { useState } from 'react';

export type LinaPose =
  | 'ola'
  | 'explicando'
  | 'pensando'
  | 'prancheta'
  | 'alerta'
  | 'comparando'
  | 'cofrinho'
  | 'comemorando'
  | 'bracos-cruzados'
  | 'rosto';

export interface LinaHelperSlotProps {
  pose?: LinaPose;
  title: string;
  message: string;
}

const POSE_FILE_MAP: Record<LinaPose, string> = {
  ola: '/assets/lina/lina-ola.png',
  explicando: '/assets/lina/lina-explicando.png',
  pensando: '/assets/lina/lina-pensando.png',
  prancheta: '/assets/lina/lina-prancheta.png',
  alerta: '/assets/lina/lina-alerta.png',
  comparando: '/assets/lina/lina-comparando.png',
  cofrinho: '/assets/lina/lina-cofrinho.png',
  comemorando: '/assets/lina/lina-comemorando.png',
  'bracos-cruzados': '/assets/lina/lina-bracos-cruzados.png',
  rosto: '/assets/lina/lina-rosto.png',
};

/**
 * Componente institucional de apoio visual da mascote Lina.
 * Restrito a boas-vindas, orientação e estados vazios — nunca comunica
 * aprovação jurídica ou certeza de sucessão.
 */
export function LinaHelperSlot({
  pose = 'ola',
  title,
  message,
}: LinaHelperSlotProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <aside className="lina-helper" aria-label="Orientação da interface">
      <div className="lina-avatar-wrap">
        {!imgFailed ? (
          <img
            src={POSE_FILE_MAP[pose]}
            alt="Mascote Lina em postura de orientação"
            className="lina-avatar-img"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <span className="badge badge-info">Lina</span>
        )}
      </div>
      <div className="lina-content">
        <h3 className="lina-title">{title}</h3>
        <p className="lina-message">{message}</p>
        <p className="lina-disclaimer">
          Apoio visual de navegação — não representa validação documental nem parecer jurídico.
        </p>
      </div>
    </aside>
  );
}

