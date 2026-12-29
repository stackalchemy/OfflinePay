import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { AlertCircle, Camera, FileCode2, Loader2, Square, Upload } from 'lucide-react';
import { decodeQRCodeFromFile } from '../../services/qr/qrService';
import { Button } from '../common/Button';

function formatCameraError(err) {
  const raw = String(err?.name || '') + ' ' + String(err?.message || err || '');
  if (/NotAllowedError|Permission denied|PermissionDismissed/i.test(raw)) {
    return 'Camera permission was denied. Allow camera access in your browser site settings and click Start Scanning.';
  }
  if (/NotFoundError|DevicesNotFound|No camera|requested device not found/i.test(raw)) {
    return 'No camera was found on this device. Connect a webcam or use Upload QR / Paste JSON.';
  }
  if (/NotReadableError|TrackStartError|Could not start video source/i.test(raw)) {
    return 'Camera is currently in use by another app or tab. Close it and try again.';
  }
  if (/OverconstrainedError/i.test(raw)) {
    return 'The selected camera does not support the requested video configuration.';
  }
  if (/SecurityError|secure context|HTTPS/i.test(raw)) {
    return 'Camera access requires HTTPS or localhost.';
  }
  return err?.message || 'Unable to start the camera scanner.';
}

function stopContainerVideoTracks(element) {
  if (!element) return;
  const videos = element.querySelectorAll('video');
  videos.forEach((video) => {
    const stream = video.srcObject;
    if (stream && typeof stream.getTracks === 'function') {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Safe cleanup
        }
      });
    }
    video.srcObject = null;
  });
}

export function QRScanner({ onPacketDecoded, onError }) {
  const reactId = useId();
  const containerId = `offlinepay-qr-preview-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [mode, setMode] = useState('camera'); // 'camera' | 'upload' | 'paste'
  // Explicit camera state machine: 'stopped' | 'starting' | 'running' | 'error'
  const [cameraState, setCameraState] = useState('stopped');
  const [cameraError, setCameraError] = useState('');
  const [statusMessage, setStatusMessage] = useState('Camera is stopped. Click Start Scanning to begin.');
  const [cameras, setCameras] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');

  const [pasteText, setPasteText] = useState('');
  const [uploading, setUploading] = useState(false);

  const containerRef = useRef(null);
  const scannerRef = useRef(null);
  const mountedRef = useRef(true);
  const startingRef = useRef(false);
  const stoppingRef = useRef(false);
  const handledScanRef = useRef(false);
  const onPacketDecodedRef = useRef(onPacketDecoded);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onPacketDecodedRef.current = onPacketDecoded;
    onErrorRef.current = onError;
  }, [onPacketDecoded, onError]);

  const stopCamera = useCallback(async ({ silent = false } = {}) => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;

    const instance = scannerRef.current;
    scannerRef.current = null;

    try {
      if (instance) {
        try {
          const state = typeof instance.getState === 'function' ? instance.getState() : null;
          // Html5QrcodeScannerState: 2 = SCANNING, 3 = PAUSED
          if (state === 2 || state === 3 || state === null) {
            await instance.stop();
          }
        } catch {
          // Ignore stop errors if already stopped or not yet started
        }
        try {
          instance.clear();
        } catch {
          // Safe cleanup
        }
      }
      // Guarantee no orphaned MediaStream tracks remain active
      stopContainerVideoTracks(containerRef.current);
      if (mountedRef.current && !silent) {
        setCameraState('stopped');
        setStatusMessage('Camera is stopped. Click Start Scanning to begin.');
      }
    } finally {
      stoppingRef.current = false;
      startingRef.current = false;
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (startingRef.current || stoppingRef.current || scannerRef.current) return;
    if (!containerRef.current) return;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const msg = 'Camera API is unavailable in this browser or context (requires HTTPS or localhost).';
      setCameraState('error');
      setCameraError(msg);
      setStatusMessage(msg);
      onErrorRef.current?.(msg);
      return;
    }

    startingRef.current = true;
    handledScanRef.current = false;
    setCameraState('starting');
    setCameraError('');
    setStatusMessage('Requesting camera permission...');

    let instance = null;
    try {
      // Enumerate available cameras (safe if denied; we fall back to facingMode)
      let cameraConfig = { facingMode: 'environment' };
      if (selectedCameraId) {
        cameraConfig = selectedCameraId;
      } else {
        try {
          const available = await Html5Qrcode.getCameras();
          if (mountedRef.current && Array.isArray(available) && available.length > 0) {
            setCameras(available);
            const preferred =
              available.find((c) => /back|rear|environment/i.test(c.label)) || available[0];
            setSelectedCameraId(preferred.id);
            cameraConfig = preferred.id;
          }
        } catch {
          // Fall back to facingMode: 'environment'
        }
      }

      // If unmounted or user switched tabs while enumerating, abort cleanly
      if (!mountedRef.current || !containerRef.current) {
        startingRef.current = false;
        return;
      }

      // Clear any leftover DOM children before mounting single preview
      containerRef.current.innerHTML = '';

      instance = new Html5Qrcode(containerId, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      scannerRef.current = instance;

      await instance.start(
        cameraConfig,
        {
          fps: 10,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const side = Math.max(160, Math.min(260, Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.72)));
            return { width: side, height: side };
          },
          aspectRatio: 1,
        },
        async (decodedText) => {
          if (handledScanRef.current) return;
          handledScanRef.current = true;
          setStatusMessage('QR code detected. Decoding packet...');

          let parsed;
          try {
            parsed = JSON.parse(decodedText);
          } catch {
            handledScanRef.current = false;
            const errMsg = 'QR code does not contain a valid JSON OfflinePay packet.';
            setCameraError(errMsg);
            setStatusMessage('Invalid QR content. Point at an OfflinePay payment QR.');
            onErrorRef.current?.(errMsg);
            return;
          }

          await stopCamera({ silent: true });
          if (mountedRef.current) {
            setCameraState('stopped');
            setStatusMessage('QR code scanned successfully.');
            onPacketDecodedRef.current?.(parsed);
          }
        },
        () => {
          // Ignore normal per-frame scan misses while searching for a QR code
        }
      );

      // Guard against unmount / mode switch occurring while instance.start() was awaiting permission
      if (!mountedRef.current || scannerRef.current !== instance) {
        try {
          await instance.stop();
        } catch {
          // Safe cleanup
        }
        try {
          instance.clear();
        } catch {
          // Safe cleanup
        }
        stopContainerVideoTracks(containerRef.current);
        return;
      }

      setCameraState('running');
      setStatusMessage('Point your camera at the sender’s OfflinePay QR code.');
    } catch (err) {
      if (scannerRef.current === instance) {
        scannerRef.current = null;
      }
      if (instance) {
        try {
          instance.clear();
        } catch {
          // Safe cleanup
        }
      }
      stopContainerVideoTracks(containerRef.current);

      if (mountedRef.current) {
        const friendly = formatCameraError(err);
        setCameraState('error');
        setCameraError(friendly);
        setStatusMessage('Camera could not be started.');
        onErrorRef.current?.(friendly);
      }
    } finally {
      startingRef.current = false;
    }
  }, [containerId, selectedCameraId, stopCamera]);

  // Guaranteed cleanup on unmount (and StrictMode remount)
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera({ silent: true });
    };
  }, [stopCamera]);

  const handleModeChange = async (nextMode) => {
    if (nextMode === mode) return;
    if (mode === 'camera' && (cameraState === 'running' || cameraState === 'starting')) {
      await stopCamera();
    }
    setCameraError('');
    setMode(nextMode);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setCameraError('');
    setStatusMessage('Decoding QR image...');
    try {
      const decodedText = await decodeQRCodeFromFile(file);
      const parsed = JSON.parse(decodedText);
      onPacketDecodedRef.current?.(parsed);
    } catch (err) {
      const message = err?.message?.includes('JSON')
        ? 'The QR image does not contain a valid OfflinePay JSON packet.'
        : err?.message || 'Could not decode a QR code from the selected image.';
      setCameraError(message);
      setStatusMessage(message);
      onErrorRef.current?.(message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handlePasteSubmit = (e) => {
    e.preventDefault();
    setCameraError('');
    if (!pasteText.trim()) {
      const msg = 'Paste a signed payment packet JSON payload first.';
      setCameraError(msg);
      onErrorRef.current?.(msg);
      return;
    }
    try {
      const parsed = JSON.parse(pasteText.trim());
      onPacketDecodedRef.current?.(parsed);
    } catch {
      const msg = 'Invalid JSON format. Check the pasted payment packet.';
      setCameraError(msg);
      onErrorRef.current?.(msg);
    }
  };

  const isRunning = cameraState === 'running';
  const isStarting = cameraState === 'starting';

  return (
    <div className="space-y-4">
      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1">
        {[
          { id: 'camera', label: 'Camera', icon: Camera },
          { id: 'upload', label: 'Upload QR', icon: Upload },
          { id: 'paste', label: 'Paste JSON', icon: FileCode2 },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleModeChange(tab.id)}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors ${
                mode === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Camera Scanner (100% React-controlled: single preview, single control button) */}
      {mode === 'camera' && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          {/* Single Camera Preview Viewport */}
          <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-xl border border-slate-800 bg-navy-950">
            <div
              id={containerId}
              ref={containerRef}
              className="h-full w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover"
            />

            {!isRunning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-navy-950/95 px-6 text-center text-slate-300">
                {isStarting ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
                    <p className="text-xs font-medium text-white">Initializing camera…</p>
                    <p className="text-[11px] text-slate-400">
                      Approve the browser permission prompt if shown.
                    </p>
                  </>
                ) : cameraState === 'error' ? (
                  <>
                    <AlertCircle className="h-8 w-8 text-rose-400" />
                    <p className="text-xs font-medium text-white">Camera Unavailable</p>
                    <p className="text-[11px] leading-relaxed text-slate-300">{cameraError}</p>
                  </>
                ) : (
                  <>
                    <Camera className="h-8 w-8 text-slate-500" />
                    <p className="text-xs font-medium text-slate-200">Camera Preview Stopped</p>
                    <p className="text-[11px] text-slate-400">
                      Click Start Scanning below to activate your camera.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Optional camera selector when multiple cameras exist and stopped */}
          {cameras.length > 1 && !isRunning && !isStarting && (
            <div className="mx-auto max-w-sm">
              <label htmlFor="qr-camera-select" className="mb-1 block text-[11px] font-medium text-slate-600">
                Camera Device
              </label>
              <select
                id="qr-camera-select"
                value={selectedCameraId}
                onChange={(e) => setSelectedCameraId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-brand-600 focus:outline-none"
              >
                {cameras.map((cam) => (
                  <option key={cam.id} value={cam.id}>
                    {cam.label || `Camera ${cam.id.slice(0, 6)}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Single Mutually-Exclusive Control Button */}
          <div className="mx-auto flex max-w-sm justify-center">
            {isRunning || isStarting ? (
              <Button
                variant="danger"
                icon={Square}
                onClick={() => stopCamera()}
                className="w-full"
              >
                Stop Scanning
              </Button>
            ) : (
              <Button
                variant="primary"
                icon={Camera}
                onClick={startCamera}
                className="w-full"
              >
                Start Scanning
              </Button>
            )}
          </div>

          {/* Synchronized Status Text */}
          <p className="text-center text-xs text-slate-500" role="status">
            {statusMessage}
          </p>
        </div>
      )}

      {/* Upload QR Image */}
      {mode === 'upload' && (
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center transition-colors hover:border-brand-400 hover:bg-indigo-50/40">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-600 shadow-xs ring-1 ring-slate-200">
            {uploading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Upload className="h-5 w-5" />
            )}
          </div>
          <span className="text-sm font-medium text-slate-900">
            {uploading ? 'Scanning image...' : 'Select a QR code image'}
          </span>
          <span className="mt-1 text-xs text-slate-500">PNG, JPG, or WebP exported from OfflinePay</span>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
            disabled={uploading}
          />
        </label>
      )}

      {/* Paste JSON */}
      {mode === 'paste' && (
        <form onSubmit={handlePasteSubmit} className="space-y-3">
          <textarea
            rows={7}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder='{"packetVersion":1,"paymentId":"...","senderDeviceIdentifier":"...","signature":"..."}'
            className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
          <Button type="submit" className="w-full">
            Decode &amp; Verify Packet
          </Button>
        </form>
      )}
    </div>
  );
}
