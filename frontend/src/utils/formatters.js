export function formatCurrency(amount, currency = 'INR') {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return currency === 'INR' ? '₹0.00' : '0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateShort(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function parseBackendTimestamp(value) {
  if (typeof value === 'number') return value;
  const str = String(value).trim();
  // Timezone-less ISO LocalDateTime from backend is stored in UTC
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(str)) {
    return new Date(`${str}Z`).getTime();
  }
  return new Date(str).getTime();
}

export function formatRelativeExpiry(expiresAt) {
  if (!expiresAt) return '—';
  const parsed = parseBackendTimestamp(expiresAt);
  if (!Number.isFinite(parsed)) return '—';
  const diffMs = parsed - Date.now();
  if (diffMs <= 0) return 'Expired';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins}m left`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m left`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h left`;
}

export function truncateId(id, start = 8, end = 6) {
  if (!id) return '—';
  const str = String(id);
  if (str.length <= start + end + 3) return str;
  return `${str.slice(0, start)}…${str.slice(-end)}`;
}

export function getInitials(name) {
  if (!name) return 'OP';
  const parts = String(name).trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export const PAYMENT_STATUS_META = {
  LOCALLY_VERIFIED: { label: 'Locally Verified', tone: 'info' },
  PENDING: { label: 'Pending Sync', tone: 'warning' },
  SETTLED: { label: 'Settled', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
};

export const AUTH_STATUS_META = {
  ACTIVE: { label: 'Active', tone: 'success' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
  REVOKED: { label: 'Revoked', tone: 'danger' },
  EXHAUSTED: { label: 'Exhausted', tone: 'warning' },
};

export const DEVICE_STATUS_META = {
  ACTIVE: { label: 'Active', tone: 'success' },
  REVOKED: { label: 'Revoked', tone: 'danger' },
  UNREGISTERED: { label: 'Unregistered', tone: 'neutral' },
};
