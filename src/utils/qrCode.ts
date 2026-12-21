/**
 * QR code SVG generation for share links.
 *
 * Renders the QR matrix as a single SVG <path> so it can be embedded
 * inline without external image assets.
 */
import QRCode from 'qrcode';

export interface QrSvgData {
  viewBoxSize: number;
  path: string;
}

/**
 * Build SVG path data for a QR code encoding `text`.
 * Returns null when the text is empty or too long (> 2000 chars), or when
 * the QR encoder fails.
 */
export function buildQrSvgData(text: string, margin = 4): QrSvgData | null {
  if (!text || text.length > 2000) {
    return null;
  }

  let qr: QRCode.QRCode;
  try {
    qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  } catch {
    return null;
  }

  const size = qr.modules.size;
  const modules = qr.modules;
  let path = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (modules.get(y, x)) {
        path += `M${x + margin} ${y + margin}h1v1h-1z`;
      }
    }
  }

  return { viewBoxSize: size + margin * 2, path };
}