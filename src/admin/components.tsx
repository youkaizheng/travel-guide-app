import type { LucideIcon } from 'lucide-react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

export function AdminPageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description: string; actions?: ReactNode }) {
  return (
    <div className="admin-page-header">
      <div>{eyebrow && <span className="admin-eyebrow">{eyebrow}</span>}<h1>{title}</h1><p>{description}</p></div>
      {actions && <div className="admin-page-actions">{actions}</div>}
    </div>
  );
}

export function MetricCard({ label, value, note, icon: Icon, tone = 'cyan' }: { label: string; value: string | number; note: string; icon: LucideIcon; tone?: 'cyan' | 'orange' | 'purple' | 'green' | 'red' }) {
  return (
    <section className={`admin-metric-card tone-${tone}`}>
      <div className="admin-metric-head"><span>{label}</span><i><Icon size={16} /></i></div>
      <strong>{value}</strong>
      <small>{note}</small>
    </section>
  );
}

export function Panel({ title, subtitle, action, children, className = '' }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`admin-panel ${className}`}>
      <header><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</header>
      {children}
    </section>
  );
}

export function QueryState({ loading, error, onRetry, children }: { loading: boolean; error: Error | null; onRetry: () => void; children: ReactNode }) {
  if (loading) return <div className="admin-state" aria-busy="true"><div className="admin-loader" /><p>正在加载管理数据…</p></div>;
  if (error) return <div className="admin-state is-error"><AlertTriangle size={28} /><h2>数据加载失败</h2><p>{error.message}</p><button className="admin-button secondary" onClick={onRetry}><RefreshCw size={16} />重新加载</button></div>;
  return <>{children}</>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="admin-empty"><span>◎</span><h3>{title}</h3><p>{description}</p></div>;
}

export function MiniLineChart({ values, secondary }: { values: number[]; secondary?: number[] }) {
  const width = 520;
  const height = 160;
  const max = Math.max(1, ...values, ...(secondary || []));
  const points = (data: number[]) => data.map((value, index) => `${(index / Math.max(1, data.length - 1)) * width},${height - (value / max) * (height - 22) - 8}`).join(' ');
  return (
    <svg className="admin-line-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="最近七天趋势图">
      {[32, 64, 96, 128].map((y) => <line key={y} x1="0" y1={y} x2={width} y2={y} className="grid" />)}
      <polyline points={points(values)} className="primary" />
      {secondary && <polyline points={points(secondary)} className="secondary" />}
      {values.map((value, index) => <circle key={index} cx={(index / Math.max(1, values.length - 1)) * width} cy={height - (value / max) * (height - 22) - 8} r="3" className="point" />)}
    </svg>
  );
}
