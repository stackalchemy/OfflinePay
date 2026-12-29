import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';

/**
 * Generates a high-contrast PNG data URL for a signed offline payment packet.
 */
export async function generatePaymentQRCode(signedPacket) {
  if (!signedPacket || typeof signedPacket !== 'object') {
    throw new Error('A valid signed payment packet is required.');
  }

  const packetJson = JSON.stringify(signedPacket);
  if (!packetJson) {
    throw new Error('Payment packet is empty.');
  }

  return QRCode.toDataURL(packetJson, {
    errorCorrectionLevel: 'M',
    type: 'image/png',
    width: 360,
    margin: 2,
    color: {
      dark: '#0B132B',
      light: '#FFFFFF',
    },
  });
}

/**
 * Decodes a QR code from an uploaded image file (PNG/JPG/WebP).
 */
export async function decodeQRCodeFromFile(file) {
  if (!file) {
    throw new Error('Please choose an image file containing a QR code.');
  }

  const tempId = 'offlinepay-qr-file-decoder';
  let container = document.getElementById(tempId);
  if (!container) {
    container = document.createElement('div');
    container.id = tempId;
    container.style.display = 'none';
    document.body.appendChild(container);
  }

  const scanner = new Html5Qrcode(tempId);
  try {
    const decodedText = await scanner.scanFile(file, false);
    return decodedText;
  } finally {
    try {
      scanner.clear();
    } catch {
      // Safe cleanup
    }
  }
}
