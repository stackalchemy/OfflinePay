const TONE_CLASSES = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
  info: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  neutral: 'bg-slate-100 text-slate-600 border-slate-200',
  navy: 'bg-navy-900 text-slate-100 border-navy-700',
};

const DOT_CLASSES = {
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
  info: 'bg-indigo-500',
  neutral: 'bg-slate-400',
  navy: 'bg-indigo-400',
};

export function Badge({ children, tone = 'neutral', dot = false, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        TONE_CLASSES[tone] || TONE_CLASSES.neutral
      } ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone] || DOT_CLASSES.neutral}`} />}
      {children}
    </span>
  );
}

export function DemoBadge() {
  return (
    <Badge tone="warning" dot>
      Demo Data
    </Badge>
  );
}
