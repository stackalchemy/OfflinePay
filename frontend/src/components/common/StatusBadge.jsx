import { STATUS_META } from '../../utils/formatters';

export function StatusBadge({ status, labelOverride }) {
  const key = (status || 'PENDING').toUpperCase();
  const meta = STATUS_META[key] || { label: key, tone: 'neutral' };
  const toneClass = `badge-${meta.tone}`;

  return (
    <span className={`badge ${toneClass}`}>
      <span className="status-dot" aria-hidden="true" />
      {labelOverride || meta.label}
    </span>
  );
}
