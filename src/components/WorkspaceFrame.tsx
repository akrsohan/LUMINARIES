import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

export function WorkspaceFrame({ title, children, actions, className = '' }: { title: string; children: ReactNode; actions?: ReactNode; className?: string }) {
  const navigate = useNavigate();
  return <section className="workspace-backdrop">
    <div className={`workspace-modal ${className}`}>
      <div className="modal-header"><h2>{title}</h2><div style={{ display: 'flex', gap: 8 }}>
        {actions}
        <button className="btn-outline-sm" type="button" onClick={() => navigate('/dashboard')}>← Back to Explore</button>
      </div></div>
      {children}
    </div>
  </section>;
}

export function DemoNotice({ children = 'Demo mode — no account, database, file storage, or AI provider is connected in this milestone.' }: { children?: string }) {
  return <div className="demo-notice" role="note"><span>Frontend demo</span>{children}</div>;
}
