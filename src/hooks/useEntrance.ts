'use client';

import { animate, stagger } from 'animejs';
import { useEffect, useLayoutEffect, useRef } from 'react';

const useClientLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

type Entrance = 'hero' | 'listing' | 'step' | 'count' | 'notice' | 'success';

function enter(element: HTMLElement | SVGElement, kind: Entrance, backwards: boolean, stop: () => void) {
  const options = { ease: 'out(3)', onComplete: stop };
  switch (kind) {
    case 'hero':
      return animate(element.querySelectorAll('[data-hero-reveal]'), {
        ...options, opacity: [0.65, 1], translateY: [10, 0], delay: stagger(50), duration: 460,
      });
    case 'listing':
      return animate(element.querySelectorAll('[data-listing-photo], [data-listing-details]'), {
        ...options, opacity: [0.55, 1], translateY: [6, 0], delay: stagger(35), duration: 240,
      });
    case 'step':
      return animate(element, {
        ...options, opacity: [0.55, 1], translateX: [backwards ? -10 : 10, 0], duration: 220,
      });
    case 'success':
      return animate(element, { ...options, opacity: [0.3, 1], scale: [0.9, 1], duration: 260 });
    case 'count':
    case 'notice':
      return animate(element, {
        ...options, opacity: [0.45, 1], translateY: [kind === 'count' ? 4 : -5, 0], duration: 180,
      });
  }
}

// Keep the server-rendered content visible. Only animate when a new state is ready.
export function useEntrance<T extends HTMLElement | SVGElement>(
  kind: Entrance,
  trigger: string | number | null = 'mount',
) {
  const ref = useRef<T>(null);
  const previous = useRef(trigger);

  useClientLayoutEffect(() => {
    const element = ref.current;
    const last = previous.current;
    previous.current = trigger;
    if (!element || trigger === null || !window.matchMedia) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motion.matches) return;

    const backwards = typeof last === 'number' && typeof trigger === 'number' && trigger < last;
    let animation: ReturnType<typeof enter> | undefined;
    let observer: IntersectionObserver | undefined;
    let stopped = false;

    function stop() {
      if (stopped) return;
      stopped = true;
      observer?.disconnect();
      motion.removeEventListener('change', stop);
      animation?.revert(false);
    }

    if (kind === 'listing') {
      if (typeof IntersectionObserver === 'undefined') return;
      observer = new IntersectionObserver(([entry]) => {
        if (stopped || animation || !entry.isIntersecting) return;
        observer?.disconnect();
        animation = enter(element, kind, backwards, stop);
      });
      observer.observe(element);
    } else {
      animation = enter(element, kind, backwards, stop);
    }
    motion.addEventListener('change', stop);
    return stop;
  }, [kind, trigger]);

  return ref;
}
