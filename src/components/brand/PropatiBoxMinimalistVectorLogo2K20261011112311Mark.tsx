'use client';

import MetallicPaint from './MetallicPaint';

interface PropatiBoxMinimalistVectorLogo2K20261011112311MarkProps {
  size?: number | string;
  className?: string;
}

export default function PropatiBoxMinimalistVectorLogo2K20261011112311Mark({
  size = 36,
  className,
}: PropatiBoxMinimalistVectorLogo2K20261011112311MarkProps) {
  return (
    <span
      className={`inline-flex shrink-0 ${className ?? ''}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <MetallicPaint
        imageSrc="/brand/propatibox-minimalist-vector-logo-2k-20261011112311.svg"
        color="#08e109"
        density={2.6}
        dispersion={0.45}
        distortion={0.22}
        edgeBend={0.92}
        scale={1}
      />
    </span>
  );
}
