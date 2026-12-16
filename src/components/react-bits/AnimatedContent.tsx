'use client';

import { useLayoutEffect, useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { gsap } from 'gsap';

export interface AnimatedContentProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onAnimationStart'> {
  children?: ReactNode;
  distance?: number;
  duration?: number;
  ease?: string;
  initialOpacity?: number;
  blur?: number;
  delay?: number;
  style?: CSSProperties;
}

/**
 * React Bits AnimatedContent-style mount entrance for dashboard surfaces.
 * The dashboard uses a mount trigger so the card does not replay while scrolling.
 */
export default function AnimatedContent({
  children,
  distance = 24,
  duration = 0.65,
  ease = 'power3.out',
  initialOpacity = 0,
  blur = 6,
  delay = 0,
  className = '',
  style,
  ...props
}: AnimatedContentProps) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const context = gsap.context(() => {
      if (reduceMotion) {
        gsap.set(element, { clearProps: 'all', opacity: 1, visibility: 'visible' });
        return;
      }

      gsap.set(element, {
        opacity: initialOpacity,
        visibility: 'visible',
        y: distance,
        filter: blur > 0 ? `blur(${blur}px)` : 'none',
      });

      gsap.to(element, {
        opacity: 1,
        y: 0,
        filter: 'blur(0px)',
        duration,
        delay,
        ease,
        clearProps: 'filter,transform',
      });
    }, element);

    return () => context.revert();
  }, [blur, delay, distance, duration, ease, initialOpacity]);

  return (
    <div
      ref={ref}
      className={className}
      style={{ visibility: 'hidden', ...style }}
      {...props}
    >
      {children}
    </div>
  );
}
