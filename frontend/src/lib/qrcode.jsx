import React from 'react';
import QRCode from 'qrcode';

/**
 * Real ISO/IEC 18004 QR Code SVG Generator powered by the `qrcode` library.
 * Uses Reed-Solomon error correction (Level M) and a 4-module quiet zone
 * so iPhone Camera, Android Camera, and in-app jsQR scanners decode instantaneously.
 */
export function QRCodeSVG({
  value,
  size = 220,
  fgColor = '#0B4550',
  bgColor = '#FFFFFF',
  includeMargin = true,
  className = ''
}) {
  const { totalCells, pathData } = React.useMemo(() => {
    const safeValue = (value && String(value).trim()) || 'https://www.trackpoint.app/checkin';
    const qr = QRCode.create(safeValue, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const margin = includeMargin ? 4 : 0;
    const total = count + margin * 2;

    // Build a single unified SVG path for all dark modules (no sub-pixel gaps)
    const parts = [];
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (data[r * count + c]) {
          parts.push(`M${c + margin},${r + margin}h1v1h-1z`);
        }
      }
    }
    return { totalCells: total, pathData: parts.join('') };
  }, [value, includeMargin]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${totalCells} ${totalCells}`}
      className={`inline-block ${className}`}
      shapeRendering="crispEdges"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`QR Code for ${value || 'TrackPoint Check-In'}`}
    >
      <rect width={totalCells} height={totalCells} fill={bgColor} />
      <path d={pathData} fill={fgColor} />
    </svg>
  );
}

export default QRCodeSVG;
