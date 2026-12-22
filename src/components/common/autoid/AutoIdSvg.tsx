import React, { useMemo } from 'react';
import {
  encodeAutoBarcode,
  generateIsoQrMatrix,
  type AutoBarcodeFormat,
} from '../../../utils/autoIdEngine';

export interface IsoQrSvgProps {
  value: string;
  className?: string;
  sizePx?: number;
  errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
  ariaLabel?: string;
}

export const IsoQrSvg: React.FC<IsoQrSvgProps> = React.memo(
  ({ value, className = 'w-40 h-40', sizePx, errorCorrectionLevel = 'M', ariaLabel }) => {
    const matrix = useMemo(
      () => generateIsoQrMatrix(value, errorCorrectionLevel),
      [value, errorCorrectionLevel]
    );
    const dim = matrix.length;
    const quiet = 2;
    const total = dim + quiet * 2;

    return (
      <svg
        viewBox={`0 0 ${total} ${total}`}
        width={sizePx}
        height={sizePx}
        shapeRendering="crispEdges"
        className={className}
        role="img"
        aria-label={ariaLabel || `QR ${value}`}
      >
        <rect width={total} height={total} fill="#FFFFFF" />
        {matrix.map((row, r) =>
          row.map((on, c) =>
            on ? (
              <rect
                key={`${r}-${c}`}
                x={c + quiet}
                y={r + quiet}
                width={1}
                height={1}
                fill="#111111"
              />
            ) : null
          )
        )}
      </svg>
    );
  }
);

export interface StandardBarcodeSvgProps {
  value: string;
  format?: AutoBarcodeFormat;
  height?: number;
  showText?: boolean;
  className?: string;
  ariaLabel?: string;
}

export const StandardBarcodeSvg: React.FC<StandardBarcodeSvgProps> = React.memo(
  ({
    value,
    format = 'auto',
    height = 38,
    showText = true,
    className = 'w-full h-11',
    ariaLabel,
  }) => {
    const encoded = useMemo(() => encodeAutoBarcode(value, format), [value, format]);

    return (
      <div className="flex flex-col items-center w-full">
        <svg
          viewBox={`0 0 ${encoded.totalWidth} ${height}`}
          preserveAspectRatio="none"
          shapeRendering="crispEdges"
          className={className}
          role="img"
          aria-label={ariaLabel || encoded.normalizedValue}
        >
          <rect width={encoded.totalWidth} height={height} fill="#FFFFFF" />
          {encoded.bars.map((b, idx) => (
            <rect key={idx} x={b.x} y={2} width={b.w} height={height - 4} fill="#111111" />
          ))}
        </svg>
        {showText && (
          <div className="text-[11px] font-mono tracking-widest text-[var(--ink)] mt-0.5 select-all">
            {encoded.normalizedValue}
            <span className="ml-1.5 text-[9px] uppercase text-[var(--muted)]">
              [{encoded.format.toUpperCase()}]
            </span>
          </div>
        )}
      </div>
    );
  }
);
