import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useNotification } from '../../context/NotificationContext';

const STYLES = {
  success: {
    border: 'border-l-emerald-500',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600',
  },
  warning: {
    border: 'border-l-amber-500',
    icon: AlertCircle,
    iconColor: 'text-amber-600',
  },
  danger: {
    border: 'border-l-rose-500',
    icon: AlertCircle,
    iconColor: 'text-rose-600',
  },
  info: {
    border: 'border-l-brand-600',
    icon: Info,
    iconColor: 'text-brand-600',
  },
};

export function ToastContainer() {
  const { toasts, dismiss } = useNotification();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed right-4 bottom-4 z-[70] flex w-full max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const meta = STYLES[toast.tone] || STYLES.info;
        const Icon = meta.icon;
        return (
          <div
            key={toast.id}
            className={`flex items-start gap-3 rounded-xl border border-slate-200 border-l-4 ${meta.border} bg-white p-3.5 shadow-lg`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.iconColor}`} />
            <div className="min-w-0 flex-1">
              {toast.title && (
                <p className="text-xs font-semibold text-slate-900">{toast.title}</p>
              )}
              {toast.message && (
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
