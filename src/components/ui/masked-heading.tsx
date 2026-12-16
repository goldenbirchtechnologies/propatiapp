'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type ElementType,
} from 'react';
import { gsap } from 'gsap';

import styles from './masked-heading.module.css';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const clamp = (value: number, min: number, max: number) =>
  value < min ? min : value > max ? max : value;

const SPOT_MASK = `radial-gradient(circle var(--mh-spot-r, 160px) at var(--mh-spot-x, 50%) var(--mh-spot-y, 50%), ${Array.from(
  { length: 9 },
  (_, index) => {
    const t = index / 8;
    const u = clamp((t - 0.1) / 0.9, 0, 1);
    return `rgba(0, 0, 0, ${(u * u * u * (u * (u * 6 - 15) + 10)).toFixed(3)}) ${(t * 100).toFixed(1)}%`;
  },
).join(', ')})`;

type MediaType = 'image' | 'video';
type Reveal = 'rise' | 'scale' | 'blur' | 'wipe' | 'fade' | 'none';
type Trigger = 'view' | 'mount' | 'hover';
type Align = 'left' | 'center' | 'right';

export type MaskedHeadingProps = {
  text?: string;
  tag?: keyof JSX.IntrinsicElements;
  mediaType?: MediaType;
  src?: string;
  poster?: string;
  fillScale?: number;
  parallax?: number;
  drift?: number;
  hoverZoom?: number;
  brightness?: number;
  saturation?: number;
  grayscale?: boolean;
  tint?: string;
  spotlight?: boolean;
  spotlightRadius?: number;
  outline?: boolean;
  outlineColor?: string;
  outlineWidth?: number;
  reveal?: Reveal;
  duration?: number;
  stagger?: number;
  trigger?: Trigger;
  align?: Align;
  weight?: number;
  tracking?: number;
  lineHeight?: number;
  textScale?: number;
  className?: string;
  style?: CSSProperties;
} & Record<string, unknown>;

type GlyphBox = {
  x: number;
  y: number;
  w: number;
  cx: number;
  cy: number;
  lc: number;
};

type GlyphState = { x: number; y: number; s: number };
type PaintState = { transform: string; filter: string; spot: string };

const MaskedHeading = ({
  text = 'Designed in the details',
  tag = 'h2',
  mediaType = 'image',
  src = '',
  poster = '',
  fillScale = 1.25,
  parallax = 26,
  drift = 18,
  hoverZoom = 0,
  brightness = 1,
  saturation = 1,
  grayscale = false,
  tint = '',
  spotlight = false,
  spotlightRadius = 160,
  outline = false,
  outlineColor = '',
  outlineWidth = 1,
  reveal = 'rise',
  duration = 1.1,
  stagger = 0.09,
  trigger = 'view',
  align = 'center',
  weight = 700,
  tracking = -0.03,
  lineHeight = 1.06,
  textScale = 0.115,
  className = '',
  style,
  ...rest
}: MaskedHeadingProps) => {
  const rootRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const revealRef = useRef<HTMLSpanElement>(null);
  const clipRef = useRef<HTMLSpanElement>(null);
  const mediaRef = useRef<HTMLSpanElement>(null);
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const baseRefs = useRef<Array<HTMLElement | null>>([]);
  const glyphRefs = useRef<Array<SVGTextElement | null>>([]);
  const lineRefs = useRef<Array<SVGTextElement | null>>([]);
  const boxesRef = useRef<GlyphBox[]>([]);
  const statesRef = useRef<GlyphState[]>([]);
  const tweenRef = useRef<gsap.core.Tween | gsap.core.Timeline | null>(null);
  const offsetRef = useRef({ x: 0, y: 0, tx: 0, ty: 0, zoom: 0, px: 0, py: 0, sx: 0, sy: 0, lit: false });
  const paintRef = useRef<PaintState>({ transform: '', filter: '', spot: '' });
  const wakeRef = useRef<() => void>(() => {});

  const clipId = `mh-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const words = useMemo(() => String(text).split(/\s+/).filter(Boolean), [text]);
  const glyphs = useMemo(
    () => words.flatMap((word, wordIndex) => Array.from(word).map(char => ({ char, w: wordIndex }))),
    [words],
  );

  const settingsRef = useRef({
    fillScale,
    parallax,
    drift,
    hoverZoom,
    brightness,
    saturation,
    grayscale,
    textScale,
    spotlight,
  });
  settingsRef.current = {
    fillScale,
    parallax,
    drift,
    hoverZoom,
    brightness,
    saturation,
    grayscale,
    textScale,
    spotlight,
  };

  const place = useCallback(() => {
    const root = rootRef.current;
    const media = mediaRef.current;
    if (!root || !media) return;
    const settings = settingsRef.current;
    const offset = offsetRef.current;
    const scale = settings.fillScale * (1 + Math.max(0, offset.zoom));
    const maxX = Math.max(0, ((scale - 1) / 2) * root.clientWidth);
    const maxY = Math.max(0, ((scale - 1) / 2) * root.clientHeight);
    const transform = `translate3d(${clamp(offset.x, -maxX, maxX).toFixed(2)}px, ${clamp(offset.y, -maxY, maxY).toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    const filter = `brightness(${settings.brightness}) saturate(${settings.saturation})${settings.grayscale ? ' grayscale(1)' : ''}`;
    const paint = paintRef.current;

    if (paint.transform !== transform) {
      paint.transform = transform;
      media.style.transform = transform;
    }
    if (paint.filter !== filter) {
      paint.filter = filter;
      media.style.filter = filter;
    }

    const clip = clipRef.current;
    if (clip && settings.spotlight) {
      const spot = `${offset.sx.toFixed(1)}px ${offset.sy.toFixed(1)}px`;
      if (paint.spot !== spot) {
        paint.spot = spot;
        clip.style.setProperty('--mh-spot-x', `${offset.sx.toFixed(1)}px`);
        clip.style.setProperty('--mh-spot-y', `${offset.sy.toFixed(1)}px`);
      }
    }
  }, []);

  const renderGlyphs = useCallback(() => {
    const boxes = boxesRef.current;
    const states = statesRef.current;
    for (let index = 0; index < glyphRefs.current.length; index += 1) {
      const glyph = glyphRefs.current[index];
      if (!glyph) continue;
      const box = boxes[index];
      const state = states[index];
      if (!box || !state || (state.x === 0 && state.y === 0 && state.s === 1)) {
        if (glyph.hasAttribute('transform')) glyph.removeAttribute('transform');
        continue;
      }
      const scale = Math.max(state.s, 0.0001);
      const tx = box.cx * (1 - scale) + state.x * (box.cx - box.lc);
      const ty = box.cy * (1 - scale) + state.y;
      glyph.setAttribute('transform', `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(4)})`);
    }
  }, []);

  const sync = useCallback(() => {
    const root = rootRef.current;
    const measure = measureRef.current;
    if (!root || !measure) return;
    const settings = settingsRef.current;
    root.style.fontSize = `${clamp(root.clientWidth * settings.textScale, 20, 200).toFixed(1)}px`;

    const computedStyle = window.getComputedStyle(measure);
    const fontPx = parseFloat(computedStyle.fontSize) || 48;
    const rootRect = root.getBoundingClientRect();
    const ratio = root.offsetWidth ? rootRect.width / root.offsetWidth || 1 : 1;
    const range = document.createRange();
    const boxes: Array<GlyphBox | undefined> = [];
    let glyphIndex = 0;

    for (let wordIndex = 0; wordIndex < wordRefs.current.length; wordIndex += 1) {
      const word = wordRefs.current[wordIndex];
      const base = baseRefs.current[wordIndex];
      const node = word?.firstChild;
      if (!word || !base || !node || node.nodeType !== Node.TEXT_NODE) {
        glyphIndex += Array.from(word?.textContent ?? '').length;
        continue;
      }
      const wordRect = word.getBoundingClientRect();
      const baseline = base.offsetTop;
      let offset = 0;
      for (const char of Array.from(node.textContent ?? '')) {
        range.setStart(node, offset);
        range.setEnd(node, offset + char.length);
        offset += char.length;
        const rect = range.getBoundingClientRect();
        const x = word.offsetLeft + (rect.left - wordRect.left) / ratio;
        const width = rect.width / ratio;
        boxes[glyphIndex] = {
          x,
          y: baseline,
          w: width,
          cx: x + width / 2,
          cy: baseline - fontPx * 0.36,
          lc: 0,
        };
        glyphIndex += 1;
      }
    }

    const lines = new Map<number, { left: number; right: number }>();
    for (const box of boxes) {
      if (!box) continue;
      const line = lines.get(box.y) ?? { left: Infinity, right: -Infinity };
      line.left = Math.min(line.left, box.x);
      line.right = Math.max(line.right, box.x + box.w);
      lines.set(box.y, line);
    }
    for (const box of boxes) {
      if (!box) continue;
      const line = lines.get(box.y);
      if (line) box.lc = (line.left + line.right) / 2;
    }
    boxesRef.current = boxes as GlyphBox[];

    const copyFont = (element: SVGTextElement | null) => {
      if (!element) return;
      element.style.fontFamily = computedStyle.fontFamily;
      element.style.fontSize = computedStyle.fontSize;
      element.style.fontWeight = computedStyle.fontWeight;
      element.style.fontStyle = computedStyle.fontStyle;
      element.style.letterSpacing = computedStyle.letterSpacing;
    };
    for (let index = 0; index < boxes.length; index += 1) {
      const box = boxes[index];
      for (const element of [glyphRefs.current[index], lineRefs.current[index]]) {
        if (!element || !box) continue;
        element.setAttribute('x', box.x.toFixed(2));
        element.setAttribute('y', `${box.y}`);
        copyFont(element);
      }
    }
    renderGlyphs();
    place();
  }, [place, renderGlyphs]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    let alive = true;
    let needsSync = false;
    let raf = 0;
    let last = 0;
    let clock = 0;
    let visible = true;
    let hovering = false;
    const resizeObserver = new ResizeObserver(() => {
      needsSync = true;
      wake();
    });
    resizeObserver.observe(root);
    if (document.fonts?.ready) document.fonts.ready.then(() => alive && sync()).catch(() => {});

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const offset = offsetRef.current;

    const frame = (now: number) => {
      raf = 0;
      if (needsSync) {
        needsSync = false;
        sync();
      }
      const delta = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const settings = settingsRef.current;
      const reducedMotion = !!motionQuery?.matches;

      if (reducedMotion) {
        offset.x = 0;
        offset.y = 0;
        offset.zoom = 0;
      } else {
        clock += delta;
        const driftX = Math.sin(clock * 0.21) * settings.drift;
        const driftY = Math.cos(clock * 0.17) * settings.drift * 0.6;
        const ease = 1 - Math.exp(-delta / 0.18);
        offset.x += (offset.tx + driftX - offset.x) * ease;
        offset.y += (offset.ty + driftY - offset.y) * ease;
        offset.zoom += ((hovering ? settings.hoverZoom : 0) - offset.zoom) * (1 - Math.exp(-delta / 0.35));
      }

      if (settings.spotlight) {
        const width = root.clientWidth;
        const height = root.clientHeight;
        let goalX = width / 2;
        let goalY = height / 2;
        if (hovering) {
          goalX = offset.px;
          goalY = offset.py;
        } else if (!reducedMotion) {
          goalX = width * (0.5 + 0.36 * Math.sin(clock * 0.37));
          goalY = height * (0.5 + 0.22 * Math.sin(clock * 0.61 + 0.9));
        }
        if (!offset.lit || reducedMotion) {
          offset.sx = goalX;
          offset.sy = goalY;
          offset.lit = true;
        } else {
          const follow = 1 - Math.exp(-delta / (hovering ? 0.12 : 0.6));
          offset.sx += (goalX - offset.sx) * follow;
          offset.sy += (goalY - offset.sy) * follow;
        }
      } else {
        offset.lit = false;
      }

      place();
      if (visible && !reducedMotion && alive) raf = requestAnimationFrame(frame);
    };

    function wake() {
      if (raf || !alive) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    }
    wakeRef.current = wake;

    const onMove = (event: PointerEvent) => {
      const settings = settingsRef.current;
      const rect = root.getBoundingClientRect();
      const normalizedX = ((event.clientX - rect.left) / (rect.width || 1)) * 2 - 1;
      const normalizedY = ((event.clientY - rect.top) / (rect.height || 1)) * 2 - 1;
      offset.tx = clamp(normalizedX, -1, 1) * -Math.max(0, settings.parallax);
      offset.ty = clamp(normalizedY, -1, 1) * -Math.max(0, settings.parallax);
      offset.px = ((event.clientX - rect.left) / (rect.width || 1)) * root.clientWidth;
      offset.py = ((event.clientY - rect.top) / (rect.height || 1)) * root.clientHeight;
      if (settings.spotlight) wake();
    };
    const onEnter = (event: PointerEvent) => {
      hovering = event.pointerType !== 'touch';
      onMove(event);
      wake();
    };
    const onLeave = () => {
      hovering = false;
      offset.tx = 0;
      offset.ty = 0;
      wake();
    };
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
    });
    intersectionObserver.observe(root);

    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerenter', onEnter);
    root.addEventListener('pointerleave', onLeave);
    wake();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      raf = 0;
      wakeRef.current = () => {};
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerenter', onEnter);
      root.removeEventListener('pointerleave', onLeave);
    };
  }, [place, sync]);

  useEffect(() => {
    wakeRef.current();
  });

  useEffect(() => {
    const video = mediaRef.current?.querySelector('video');
    if (video && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) video.pause();
  }, [mediaType, src]);

  useIsomorphicLayoutEffect(() => {
    sync();
  }, [sync, words, tag, align, weight, tracking, lineHeight, textScale, outline]);

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    const layer = revealRef.current;
    if (!root || !layer) return undefined;
    const states = glyphs.map(() => ({ x: 0, y: 0, s: 1 }));
    statesRef.current = states;
    if (!states.length) return undefined;

    const em = () => parseFloat(window.getComputedStyle(root).fontSize) || 48;
    const wordDelay = (index: number) => glyphs[index].w * stagger;
    const letterDelay = (index: number) => index * stagger * 0.35;
    const clearLayer = () => {
      gsap.set(layer, { opacity: 1, scale: 1 });
      layer.style.clipPath = '';
      layer.style.filter = '';
    };
    const settle = () => {
      states.forEach(state => {
        state.x = 0;
        state.y = 0;
        state.s = 1;
      });
      renderGlyphs();
      clearLayer();
    };
    const rest = () => {
      const size = em();
      if (reveal === 'rise') {
        states.forEach(state => {
          state.y = size * 1.15;
        });
      } else if (reveal === 'scale') {
        states.forEach(state => {
          state.y = size * 0.1;
          state.s = 0;
        });
      } else if (reveal === 'blur') {
        states.forEach(state => {
          state.x = 0.22;
        });
        gsap.set(layer, { opacity: 0 });
        layer.style.filter = `blur(${(size * 0.3).toFixed(2)}px)`;
      } else if (reveal === 'wipe') {
        layer.style.clipPath = 'inset(0% 100% 0% 0%)';
      } else if (reveal === 'fade') {
        gsap.set(layer, { opacity: 0, scale: 1.08 });
      }
      renderGlyphs();
    };

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reveal === 'none' || reducedMotion) {
      settle();
      return undefined;
    }

    const play = () => {
      tweenRef.current?.kill();
      const size = em();
      if (reveal === 'rise') {
        clearLayer();
        tweenRef.current = gsap.fromTo(
          states,
          { x: 0, y: size * 1.15, s: 1 },
          { y: 0, duration, stagger: wordDelay, ease: 'power4.out', overwrite: 'auto', onUpdate: renderGlyphs },
        );
        renderGlyphs();
      } else if (reveal === 'scale') {
        clearLayer();
        tweenRef.current = gsap.fromTo(
          states,
          { x: 0, y: size * 0.1, s: 0 },
          { y: 0, s: 1, duration, stagger: letterDelay, ease: 'expo.out', overwrite: 'auto', onUpdate: renderGlyphs },
        );
        renderGlyphs();
      } else if (reveal === 'blur') {
        const focus = { blur: size * 0.3, opacity: 0 };
        gsap.set(layer, { scale: 1, opacity: 0 });
        layer.style.clipPath = '';
        layer.style.filter = `blur(${focus.blur.toFixed(2)}px)`;
        const timeline = gsap.timeline({ onUpdate: renderGlyphs });
        timeline.fromTo(states, { x: 0.22, y: 0, s: 1 }, { x: 0, duration: duration * 1.2, ease: 'expo.out' }, 0);
        timeline.to(
          focus,
          {
            blur: 0,
            opacity: 1,
            duration: duration * 1.2,
            ease: 'power2.out',
            onUpdate: () => {
              layer.style.filter = focus.blur > 0.05 ? `blur(${focus.blur.toFixed(2)}px)` : '';
              layer.style.opacity = focus.opacity.toFixed(3);
            },
          },
          0,
        );
        tweenRef.current = timeline;
        renderGlyphs();
      } else if (reveal === 'wipe') {
        settle();
        layer.style.clipPath = 'inset(0% 100% 0% 0%)';
        const state = { p: 100 };
        tweenRef.current = gsap.to(state, {
          p: 0,
          duration,
          ease: 'power3.inOut',
          overwrite: 'auto',
          onUpdate: () => {
            layer.style.clipPath = `inset(0% ${state.p}% 0% 0%)`;
          },
        });
      } else {
        settle();
        tweenRef.current = gsap.fromTo(
          layer,
          { opacity: 0, scale: 1.08 },
          { opacity: 1, scale: 1, duration, ease: 'power3.out', overwrite: 'auto' },
        );
      }
    };

    if (trigger === 'hover') {
      settle();
      root.addEventListener('pointerenter', play);
      return () => {
        root.removeEventListener('pointerenter', play);
        tweenRef.current?.kill();
      };
    }

    if (trigger === 'view') {
      settle();
      rest();
      const intersectionObserver = new IntersectionObserver(
        entries => {
          if (entries.some(entry => entry.isIntersecting)) {
            play();
            intersectionObserver.disconnect();
          }
        },
        { threshold: 0.25 },
      );
      intersectionObserver.observe(root);
      return () => {
        intersectionObserver.disconnect();
        tweenRef.current?.kill();
      };
    }

    play();
    return () => tweenRef.current?.kill();
  }, [reveal, trigger, duration, stagger, glyphs, renderGlyphs]);

  const Tag = tag as ElementType;
  const clipStyle = {
    clipPath: `url(#${clipId})`,
    '--mh-spot-r': `${Math.max(1, spotlightRadius)}px`,
  } as CSSProperties & Record<string, string>;

  return (
    <Tag
      ref={rootRef}
      className={`${styles.maskedHeading} ${className}`.trim()}
      style={{
        textAlign: align,
        fontWeight: weight,
        letterSpacing: `${tracking}em`,
        lineHeight,
        ...style,
      }}
      {...rest}
    >
      <span ref={measureRef} className={styles.measure}>
        {words.map((word, index) => (
          <span
            key={`${word}-${index}`}
            ref={element => {
              wordRefs.current[index] = element;
            }}
            className={styles.word}
          >
            {word}
            <i
              ref={element => {
                baseRefs.current[index] = element;
              }}
              className={styles.baseline}
            />
          </span>
        ))}
      </span>

      <svg className={styles.defs} aria-hidden="true" focusable="false">
        <defs>
          <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
            {glyphs.map((glyph, index) => (
              <text
                key={index}
                ref={element => {
                  glyphRefs.current[index] = element;
                }}
              >
                {glyph.char}
              </text>
            ))}
          </clipPath>
        </defs>
      </svg>

      <span ref={revealRef} className={styles.reveal}>
        <span ref={clipRef} className={styles.clip} style={clipStyle}>
          <span ref={mediaRef} className={styles.media}>
            {mediaType === 'video' ? (
              <video
                className={styles.source}
                src={src || undefined}
                poster={poster || undefined}
                autoPlay
                muted
                loop
                playsInline
              />
            ) : (
              <img className={styles.source} src={src || undefined} alt="" draggable={false} />
            )}
          </span>
          {tint ? <span className={styles.tint} style={{ background: tint }} /> : null}
          {spotlight ? (
            <>
              <span className={`${styles.spot} ${styles.spotTone}`} style={{ maskImage: SPOT_MASK, WebkitMaskImage: SPOT_MASK }} />
              <span className={`${styles.spot} ${styles.spotShade}`} style={{ maskImage: SPOT_MASK, WebkitMaskImage: SPOT_MASK }} />
            </>
          ) : null}
        </span>
      </span>

      {outline ? (
        <svg
          className={styles.outline}
          aria-hidden="true"
          focusable="false"
          style={{ stroke: outlineColor || 'currentColor', strokeWidth: Math.max(0, outlineWidth) }}
        >
          {glyphs.map((glyph, index) => (
            <text
              key={index}
              ref={element => {
                lineRefs.current[index] = element;
              }}
            >
              {glyph.char}
            </text>
          ))}
        </svg>
      ) : null}
    </Tag>
  );
};

export default MaskedHeading;
