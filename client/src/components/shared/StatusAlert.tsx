import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';

export interface StatusBanner {
  type: 'ok' | 'err' | 'loading';
  text: string;
}

interface StatusAlertProps {
  status: StatusBanner | null;
  onDismiss?: () => void;
}

export function StatusAlert({ status, onDismiss }: StatusAlertProps) {
  if (!status) return null;

  const styles =
    status.type === 'ok'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : status.type === 'err'
      ? 'border-red-200 bg-red-50 text-red-700'
      : 'border-sky-200 bg-sky-50 text-sky-800';

  return (
    <div
      role={status.type === 'err' ? 'alert' : 'status'}
      className={`flex items-center justify-between gap-3 rounded-brand border px-4 py-2.5 text-xs font-medium ${styles}`}
    >
      <div className="flex items-center gap-2">
        {status.type === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
        {status.type === 'err' && <AlertCircle className="h-4 w-4 shrink-0" />}
        {status.type === 'loading' && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
        <span>{status.text}</span>
      </div>
      {onDismiss && status.type !== 'loading' && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded p-0.5 opacity-70 hover:opacity-100"
          aria-label="Dismiss message"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
