'use client';

import { useEffect, useRef, type CSSProperties } from 'react';

export interface MetallicPaintProps {
  imageSrc: string;
  color?: string;
  backgroundColor?: string;
  density?: number;
  dispersion?: number;
  distortion?: number;
  edgeBend?: number;
  angle?: number;
  speed?: number;
  scale?: number;
  rotation?: number;
  mouseTilt?: number;
  paused?: boolean;
  className?: string;
  style?: CSSProperties;
}

type MetallicStyle = CSSProperties & {
  '--metal-color'?: string;
  '--metal-background'?: string;
  '--metal-density'?: string;
  '--metal-dispersion'?: string;
  '--metal-distortion'?: string;
  '--metal-edge-bend'?: string;
  '--metal-angle'?: string;
  '--metal-speed'?: string;
  '--metal-fringe-speed'?: string;
  '--metal-scale'?: number;
  '--metal-rotation'?: string;
  '--metal-tilt-x'?: string;
  '--metal-tilt-y'?: string;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Lightweight liquid-metal treatment for transparent SVG marks.
 * The SVG is used as a CSS mask, so the effect remains crisp at every logo size
 * and does not add a WebGL context for every sidebar instance.
 */
export default function MetallicPaint({
  imageSrc,
  color = '#ffffff',
  backgroundColor = 'transparent',
  density = 2,
  dispersion = 0.3,
  distortion = 0.07,
  edgeBend = 0.6,
  angle = 70,
  speed = 1,
  scale = 0.6,
  rotation = 0,
  mouseTilt = 0.5,
  paused = false,
  className = '',
  style,
}: MetallicPaintProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mouseTilt === 0) return undefined;

    const onMove = (event: PointerEvent) => {
      const bounds = container.getBoundingClientRect();
      const x = clamp(((event.clientX - bounds.left) / Math.max(bounds.width, 1)) * 2 - 1, -1, 1);
      const y = clamp(((event.clientY - bounds.top) / Math.max(bounds.height, 1)) * 2 - 1, -1, 1);
      container.style.setProperty('--metal-tilt-x', `${x * mouseTilt * 12}px`);
      container.style.setProperty('--metal-tilt-y', `${y * mouseTilt * 12}px`);
    };
    const onLeave = () => {
      container.style.setProperty('--metal-tilt-x', '0px');
      container.style.setProperty('--metal-tilt-y', '0px');
    };

    container.addEventListener('pointermove', onMove);
    container.addEventListener('pointerleave', onLeave);
    return () => {
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', onLeave);
    };
  }, [mouseTilt]);

  const maskStyle: MetallicStyle = {
    WebkitMaskImage: `url("${imageSrc}")`,
    maskImage: `url("${imageSrc}")`,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
  };

  const paintStyle: MetallicStyle = {
    ...style,
    '--metal-color': color,
    '--metal-background': backgroundColor,
    '--metal-density': `${clamp(density, 0.5, 12) * 10}%`,
    '--metal-dispersion': `${clamp(Math.abs(dispersion), 0, 1) * 14}px`,
    '--metal-distortion': `${clamp(distortion, 0, 1) * 2}px`,
    '--metal-edge-bend': `${clamp(edgeBend, 0, 1) * 4}px`,
    '--metal-angle': `${angle}deg`,
    '--metal-speed': speed === 0 ? '0s' : `${Math.max(1.8, 5 / Math.abs(speed))}s`,
    '--metal-fringe-speed': speed === 0 ? '0s' : `${Math.max(2.1, 5.9 / Math.abs(speed))}s`,
    '--metal-scale': Math.max(0.05, scale),
    '--metal-rotation': `${rotation}deg`,
    '--metal-tilt-x': '0px',
    '--metal-tilt-y': '0px',
  };

  return (
    <div ref={containerRef} className={`metallic-paint ${paused || speed === 0 ? 'metallic-paint-paused' : ''} ${className}`.trim()} style={paintStyle}>
      <img src={imageSrc} alt="" aria-hidden="true" className="metallic-paint-fallback" />
      <span aria-hidden="true" className="metallic-paint-layer metallic-paint-layer-main" style={maskStyle} />
      <span aria-hidden="true" className="metallic-paint-layer metallic-paint-layer-fringe" style={maskStyle} />
    </div>
  );
}
