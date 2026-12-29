export function Card({ children, className = '', padding = 'p-5' }) {
  return (
    <div
      className={`rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${padding} ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`mb-4 flex flex-wrap items-start justify-between gap-3 ${className}`}>
      <div>
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function StatCard({ label, value, sublabel, icon: Icon, accent = 'slate', badge }) {
  const accentStyles = {
    slate: 'bg-slate-100 text-slate-700',
    brand: 'bg-indigo-50 text-brand-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    navy: 'bg-navy-900 text-white',
    rose: 'bg-rose-50 text-rose-600',
  };

  return (
    <Card className="flex flex-col justify-between transition-shadow hover:shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium tracking-wide text-slate-500 uppercase">
          {label}
        </span>
        {Icon && (
          <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${accentStyles[accent] || accentStyles.slate}`}>
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      <div className="mt-3">
        <div className="tabular-nums text-2xl font-semibold tracking-tight text-slate-900">
          {value}
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          {sublabel && <span className="text-xs text-slate-500">{sublabel}</span>}
          {badge}
        </div>
      </div>
    </Card>
  );
}
