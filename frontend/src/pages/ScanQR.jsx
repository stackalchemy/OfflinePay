import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { AlertCircle, Camera, CameraOff, CheckCircle2, QrCode, Upload, ArrowUpRight } from 'lucide-react';
import { parseAndValidateQrPayload } from '../utils/qrPayload';
import { formatCurrency } from '../utils/formatters';
import { useNotifications } from '../context/NotificationContext';

export function ScanQR() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const rawId = useId().replace(/:/g, '');
  const readerElementId = `qr-reader-${rawId}`;
  const scannerRef = useRef(null);
  const fileInputRef = useRef(null);

  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [parseError, setParseError] = useState('');
  const [parsedQr, setParsedQr] = useState(null);
  const [manualText, setManualText] = useState('');

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch {
        // Ignore cleanup errors when stream already stopped
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleDecodedPayload = async (decodedText) => {
    setParseError('');
    try {
      const validated = await parseAndValidateQrPayload(decodedText);
      setParsedQr(validated);
      await stopCamera();
      notify({
        title: 'QR Verified',
        message: `Recipient ${validated.payeeName} detected.`,
        type: 'success',
      });
    } catch (err) {
      setParsedQr(null);
      setParseError(err.message || 'Invalid QR payload.');
    }
  };

  const startCamera = async () => {
    setCameraError('');
    setParseError('');
    setParsedQr(null);

    try {
      const instance = new Html5Qrcode(readerElementId);
      scannerRef.current = instance;
      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          handleDecodedPayload(decodedText);
        },
        () => {
          // Per-frame decode miss — normal while scanning
        }
      );
      setScanning(true);
    } catch (err) {
      const msg = err?.message || String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
        setCameraError('Camera permission was denied. Allow camera access or upload a QR image below.');
      } else if (msg.toLowerCase().includes('notfound') || msg.toLowerCase().includes('device')) {
        setCameraError('No camera device detected. You can upload a QR image file instead.');
      } else {
        setCameraError(`Unable to start camera scanner: ${msg}`);
      }
      await stopCamera();
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');
    setParseError('');
    setParsedQr(null);
    await stopCamera();

    try {
      const instance = new Html5Qrcode(readerElementId);
      const decodedText = await instance.scanFile(file, true);
      await instance.clear();
      await handleDecodedPayload(decodedText);
    } catch {
      setParseError('Could not detect a valid QR code inside the selected image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleManualParse = async (e) => {
    e.preventDefault();
    if (!manualText.trim()) {
      setParseError('Paste a QR payload string first.');
      return;
    }
    await handleDecodedPayload(manualText);
  };

  const proceedToPayment = () => {
    if (!parsedQr) return;
    navigate('/send', {
      state: {
        prefill: {
          receiver: parsedQr.payeePhone || parsedQr.payeeHandle,
          receiverName: parsedQr.payeeName,
          amount: parsedQr.amount || '',
          note: parsedQr.note || '',
        },
      },
    });
  };

  return (
    <div className="grid-2">
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div className="card-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="card-title">Camera & Image QR Scanner</h2>
            <p className="card-subtitle">Scan with webcam or upload a downloaded OfflinePay QR</p>
          </div>
          <QrCode size={20} style={{ color: 'var(--color-primary)' }} />
        </div>

        <div
          style={{
            minHeight: '270px',
            borderRadius: 'var(--radius-lg)',
            border: '2px dashed var(--color-border-strong)',
            background: 'var(--color-bg-subtle)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '12px',
            overflow: 'hidden',
          }}
        >
          <div id={readerElementId} style={{ width: '100%', maxWidth: '340px' }} />
          {!scanning && (
            <div style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: '18px' }}>
              <Camera size={36} style={{ marginBottom: '8px', opacity: 0.7 }} />
              <div style={{ fontSize: '0.88rem' }}>
                Camera preview is idle. Start camera or upload a QR image.
              </div>
            </div>
          )}
        </div>

        {cameraError && (
          <div className="alert alert-danger">
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{cameraError}</span>
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          {!scanning ? (
            <button type="button" className="btn btn-primary" onClick={startCamera}>
              <Camera size={16} /> Start Camera Scan
            </button>
          ) : (
            <button type="button" className="btn btn-danger" onClick={stopCamera}>
              <CameraOff size={16} /> Stop Camera
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            style={{ display: 'none' }}
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={16} /> Upload QR Image
          </button>
        </div>

        <form onSubmit={handleManualParse} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
          <label className="form-label" htmlFor="manual-qr-input">
            Or Paste QR Payload String (Testing / Fallback)
          </label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              id="manual-qr-input"
              type="text"
              className="input mono"
              style={{ fontSize: '0.8rem' }}
              placeholder='{"app":"OFFLINEPAY_QR","v":"1.0",...} or upi://pay?pa=...'
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary">
              Validate
            </button>
          </div>
        </form>
      </section>

      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <h2 className="card-title">Scanned Payment Verification</h2>
          <p className="card-subtitle">Review recipient & integrity check before paying</p>
        </div>

        {parseError && (
          <div className="alert alert-danger">
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{parseError}</span>
          </div>
        )}

        {parsedQr ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="alert alert-success">
              <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
              <div>
                <strong>Payload Validated ({parsedQr.format})</strong>
                <div style={{ fontSize: '0.82rem' }}>
                  SHA-256 structural & integrity check passed.
                </div>
              </div>
            </div>

            <div
              style={{
                padding: '16px',
                borderRadius: 'var(--radius-lg)',
                background: 'var(--color-bg-subtle)',
                display: 'grid',
                gap: '10px',
                fontSize: '0.9rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Recipient</span>
                <span style={{ fontWeight: 700 }}>{parsedQr.payeeName}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Handle / Phone</span>
                <span className="mono">{parsedQr.payeePhone || parsedQr.payeeHandle}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Requested Amount</span>
                <span className="tabular" style={{ fontWeight: 700 }}>
                  {parsedQr.amount ? formatCurrency(parsedQr.amount) : 'Open (enter on next step)'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--color-text-muted)' }}>Note</span>
                <span>{parsedQr.note || '—'}</span>
              </div>
            </div>

            <button type="button" className="btn btn-primary btn-lg" onClick={proceedToPayment}>
              <ArrowUpRight size={18} /> Confirm & Proceed to Pay
            </button>
          </div>
        ) : (
          <div
            style={{
              flex: 1,
              display: 'grid',
              placeItems: 'center',
              padding: '36px 20px',
              textAlign: 'center',
              color: 'var(--color-text-muted)',
              background: 'var(--color-bg-subtle)',
              borderRadius: 'var(--radius-lg)',
            }}
          >
            <div>
              <QrCode size={36} style={{ marginBottom: '10px', opacity: 0.5 }} />
              <div style={{ fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                No QR Payload Scanned Yet
              </div>
              <div style={{ fontSize: '0.84rem', marginTop: '4px' }}>
                Scan or upload an OfflinePay QR code to inspect recipient details and confirm payment.
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
