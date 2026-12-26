import { useState } from 'react';
import { Copy, Check, RefreshCw, X, ShieldCheck } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { formatPairingCode } from '../../utils/rules';

interface BindDeviceModalProps {
  open: boolean;
  onClose: () => void;
  pairingCode: string;
  onRegenerate: () => Promise<void>;
  onJumpToKids?: () => void;
}

export function BindDeviceModal({
  open,
  onClose,
  pairingCode,
  onRegenerate,
  onJumpToKids,
}: BindDeviceModalProps) {
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  if (!open) return null;

  const formatted = formatPairingCode(pairingCode);
  const pairUrl = `${window.location.origin}/?mode=kids&code=${pairingCode}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(pairingCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await onRegenerate();
    setRefreshing(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bind-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 id="bind-modal-title" className="font-display text-lg font-bold text-slate-900">
              Bind a Veera Kids Device
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter this 9-digit code inside Veera Kids to link the device.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pairing dialog"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="p-3 bg-white border border-slate-200 rounded-xl shrink-0">
              <QRCodeSVG value={pairUrl} size={132} fgColor="#0F172A" bgColor="#FFFFFF" />
            </div>

            <div className="flex-1 text-center sm:text-left">
              <p className="text-xs font-medium text-slate-500">One-time binding code</p>
              <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tracking-wider text-slate-900 tabular-nums">
                {formatted}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1E7CF2] text-white hover:bg-[#1562C9] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  New Code
                </button>
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-start gap-2.5 text-xs text-slate-600 bg-slate-50 rounded-xl p-3.5 border border-slate-100">
            <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Pairing requires explicit, revocable parent or legal guardian consent inside Veera Kids before screen monitoring, app controls, or Google Maps location tracking activate.
            </p>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2">
            {onJumpToKids && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onJumpToKids();
                }}
                className="px-4 py-2 text-xs font-medium text-[#1E7CF2] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Open Veera Kids Pairing
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
