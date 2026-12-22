import React from 'react';

interface MarqueeStripProps {
  items: string[];
}

export const MarqueeStrip: React.FC<MarqueeStripProps> = ({ items }) => {
  if (!items || items.length === 0) return null;
  const repeated = [...items, ...items];
  return (
    <div className="mqw" aria-label="Marquee partners">
      <div className="mq">
        {repeated.map((label, idx) => (
          <span key={`${label}-${idx}`}>{label}</span>
        ))}
      </div>
    </div>
  );
};
