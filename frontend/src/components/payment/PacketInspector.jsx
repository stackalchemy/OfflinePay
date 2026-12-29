import { useState } from 'react';
import { ChevronDown, ChevronUp, FileJson } from 'lucide-react';
import { createSigningPayload } from '../../services/crypto/paymentPacket';

export function PacketInspector({ packet, title = 'Packet & Signing Payload Inspector' }) {
  const [open, setOpen] = useState(false);
  if (!packet) return null;

  let signingPayload = '';
  try {
    signingPayload = createSigningPayload(packet);
  } catch {
    signingPayload = 'Unavailable';
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-medium text-slate-700 hover:text-slate-900"
      >
        <span className="flex items-center gap-2">
          <FileJson className="h-4 w-4 text-brand-600" />
          {title}
        </span>
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      {open && (
        <div className="space-y-3 border-t border-slate-200 p-4 text-xs">
          <div>
            <p className="mb-1 font-medium text-slate-600">Deterministic Signing Payload (ECDSA input)</p>
            <pre className="overflow-x-auto rounded-lg bg-navy-900 p-3 font-mono text-[11px] leading-relaxed text-indigo-100">
              {signingPayload}
            </pre>
          </div>
          <div>
            <p className="mb-1 font-medium text-slate-600">Complete Signed Packet</p>
            <pre className="max-h-64 overflow-auto rounded-lg bg-navy-900 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
              {JSON.stringify(packet, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
