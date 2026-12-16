'use client';

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  AnimatePresence,
  MotionConfig,
  animate as animateValue,
  motion,
  useMotionValue,
  useReducedMotion,
  type HTMLMotionProps,
  type MotionStyle,
} from 'motion/react';
import styles from './rotating-text.module.css';

type Effect = 'slide' | 'flip' | 'blur' | 'scale' | 'drop';
type Direction = 'up' | 'down';
type StaggerFrom = 'first' | 'last' | 'center' | 'random' | number;
type SplitBy = 'characters' | 'words' | 'lines' | string;
type AnimationState = Record<string, unknown>;

type RotatingTextProps = Omit<
  HTMLMotionProps<'span'>,
  'children' | 'style' | 'initial' | 'animate' | 'exit' | 'transition'
> & {
  texts?: string[];
  effect?: Effect;
  direction?: Direction;
  highlight?: boolean;
  highlightColor?: string;
  rotationInterval?: number;
  blur?: number;
  staggerDuration?: number;
  staggerFrom?: StaggerFrom;
  splitBy?: SplitBy;
  loop?: boolean;
  auto?: boolean;
  pauseOnHover?: boolean;
  initial?: unknown;
  animate?: unknown;
  exit?: unknown;
  transition?: unknown;
  animatePresenceMode?: 'wait' | 'sync' | 'popLayout';
  animatePresenceInitial?: boolean;
  onNext?: (index: number) => void;
  mainClassName?: string;
  splitLevelClassName?: string;
  elementLevelClassName?: string;
  style?: MotionStyle;
};

export type RotatingTextHandle = {
  next: () => void;
  previous: () => void;
  jumpTo: (index: number) => void;
  reset: () => void;
};

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const segmenter =
  typeof Intl !== 'undefined' && Intl.Segmenter
    ? new Intl.Segmenter('en', { granularity: 'grapheme' })
    : null;

const splitIntoCharacters = (text: string) =>
  segmenter ? Array.from(segmenter.segment(text), segment => segment.segment) : Array.from(text);

const cn = (...classes: Array<string | undefined | false>) => classes.filter(Boolean).join(' ');

const withFilter = (state: unknown, filter: string) =>
  state && typeof state === 'object' && !Array.isArray(state)
    ? { ...(state as AnimationState), filter }
    : state;

const LAYOUT_SPRING = { type: 'spring', damping: 25, stiffness: 300 } as const;
const WIDTH_SPRING = { type: 'spring', damping: 34, stiffness: 320 } as const;
const FLIP_STYLE = { transformOrigin: '50% 50% -0.45em', backfaceVisibility: 'hidden' };

const EFFECTS: Record<Effect, (up: boolean) => {
  initial: AnimationState;
  animate: AnimationState;
  exit: AnimationState;
  transition: Record<string, unknown>;
  exitTransition?: Record<string, unknown>;
}> = {
  slide: up => ({
    initial: { y: up ? '100%' : '-100%', opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: up ? '-120%' : '120%', opacity: 0 },
    transition: { type: 'spring', damping: 25, stiffness: 300 },
  }),
  flip: up => ({
    initial: { rotateX: up ? -90 : 90, opacity: 0, transformPerspective: 480 },
    animate: { rotateX: 0, opacity: 1, transformPerspective: 480 },
    exit: { rotateX: up ? 90 : -90, opacity: 0, transformPerspective: 480 },
    transition: { type: 'tween', duration: 0.6, ease: [0.34, 1.4, 0.64, 1] },
    exitTransition: { type: 'tween', duration: 0.32, ease: [0.5, 0, 0.75, 0] },
  }),
  blur: up => ({
    initial: { y: up ? '45%' : '-45%', opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: up ? '-45%' : '45%', opacity: 0 },
    transition: { type: 'tween', duration: 0.55, ease: [0.22, 1, 0.36, 1] },
  }),
  scale: up => ({
    initial: { scale: up ? 0.35 : 1.7, opacity: 0 },
    animate: { scale: 1, opacity: 1 },
    exit: { scale: up ? 1.7 : 0.35, opacity: 0 },
    transition: { type: 'spring', damping: 17, stiffness: 240 },
  }),
  drop: () => ({
    initial: { y: '-110%', opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: '110%', opacity: 0 },
    transition: { type: 'spring', damping: 18, stiffness: 320, mass: 0.9 },
    exitTransition: { type: 'tween', duration: 0.3, ease: [0.55, 0, 1, 0.45] },
  }),
};

const readableText = (color: string | undefined) => {
  const value = String(color ?? '').trim();
  let rgb: number[] | null = null;
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);

  if (hex) {
    const digits =
      hex[1].length < 6
        ? [...hex[1].slice(0, 3)].map(character => character + character).join('')
        : hex[1].slice(0, 6);
    rgb = [0, 2, 4].map(index => parseInt(digits.slice(index, index + 2), 16));
  } else {
    const fn = value.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
    if (fn) rgb = fn.slice(1, 4).map(Number);
  }

  if (!rgb) return undefined;

  const [r, g, b] = rgb.map(channel => {
    const normalized = Math.min(Math.max(channel / 255, 0), 1);
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#0b0b0c' : '#ffffff';
};

const RotatingText = forwardRef<RotatingTextHandle, RotatingTextProps>(
  (
    {
      texts = [],
      transition,
      initial,
      animate,
      exit,
      effect = 'slide',
      direction = 'up',
      highlight = false,
      highlightColor = '#a855f7',
      animatePresenceMode = 'wait',
      animatePresenceInitial = false,
      rotationInterval = 2000,
      staggerDuration = 0,
      staggerFrom = 'first',
      loop = true,
      auto = true,
      pauseOnHover = false,
      blur = 0,
      splitBy = 'characters',
      onNext,
      onMouseEnter,
      onMouseLeave,
      mainClassName,
      splitLevelClassName,
      elementLevelClassName,
      style,
      ...rest
    },
    ref,
  ) => {
    const [currentTextIndex, setCurrentTextIndex] = useState(0);
    const [hovered, setHovered] = useState(false);
    const indexRef = useRef(0);
    const onNextRef = useRef(onNext);
    onNextRef.current = onNext;

    const contentRef = useRef<HTMLSpanElement>(null);
    const width = useMotionValue(0);
    const reduceMotion = useReducedMotion();

    const lastIndex = Math.max(texts.length - 1, 0);
    const activeIndex = Math.min(currentTextIndex, lastIndex);

    const elements = useMemo(() => {
      const currentText = texts[activeIndex] ?? '';

      if (splitBy === 'characters') {
        const words = currentText.split(' ');
        return words.map((word, index) => ({
          characters: splitIntoCharacters(word),
          needsSpace: index !== words.length - 1,
        }));
      }

      if (splitBy === 'words') {
        return currentText.split(' ').map((word, index, array) => ({
          characters: [word],
          needsSpace: index !== array.length - 1,
        }));
      }

      if (splitBy === 'lines') {
        return currentText.split('\n').map((line, index, array) => ({
          characters: [line],
          needsSpace: index !== array.length - 1,
        }));
      }

      return currentText.split(splitBy).map((part, index, array) => ({
        characters: [part],
        needsSpace: index !== array.length - 1,
      }));
    }, [texts, activeIndex, splitBy]);

    const order = useMemo(() => {
      const total = elements.reduce((sum, word) => sum + word.characters.length, 0);
      const shuffled = Array.from({ length: total }, (_, index) => index).sort(
        () => Math.random() - 0.5,
      );
      return { total, shuffled };
    }, [elements]);

    const getStaggerDelay = (index: number) => {
      const { total, shuffled } = order;
      if (staggerFrom === 'first') return index * staggerDuration;
      if (staggerFrom === 'last') return (total - 1 - index) * staggerDuration;
      if (staggerFrom === 'center') return Math.abs(Math.floor(total / 2) - index) * staggerDuration;
      if (staggerFrom === 'random') return shuffled[index] * staggerDuration;
      return Math.abs(staggerFrom - index) * staggerDuration;
    };

    const goTo = useCallback((index: number) => {
      if (index === indexRef.current) return;
      indexRef.current = index;
      setCurrentTextIndex(index);
      onNextRef.current?.(index);
    }, []);

    const next = useCallback(() => {
      const current = Math.min(indexRef.current, lastIndex);
      goTo(current < lastIndex ? current + 1 : loop ? 0 : current);
    }, [goTo, lastIndex, loop]);

    const previous = useCallback(() => {
      const current = Math.min(indexRef.current, lastIndex);
      goTo(current > 0 ? current - 1 : loop ? lastIndex : current);
    }, [goTo, lastIndex, loop]);

    const jumpTo = useCallback(
      (index: number) => goTo(Math.max(0, Math.min(index, lastIndex))),
      [goTo, lastIndex],
    );

    const reset = useCallback(() => goTo(0), [goTo]);

    useImperativeHandle(ref, () => ({ next, previous, jumpTo, reset }), [next, previous, jumpTo, reset]);

    const paused = pauseOnHover && hovered;

    useEffect(() => {
      if (!auto || paused || texts.length < 2) return undefined;
      const timeoutId = setTimeout(next, rotationInterval);
      return () => clearTimeout(timeoutId);
    }, [activeIndex, auto, next, paused, rotationInterval, texts.length]);

    useIsomorphicLayoutEffect(() => {
      const content = contentRef.current;
      if (!highlight || !content) {
        width.set(0);
        return undefined;
      }

      let controls: { stop: () => void } | null = null;
      let settled = false;
      const fit = () => {
        const target = content.offsetWidth + 1;
        controls?.stop();
        if (!settled || reduceMotion) {
          settled = true;
          width.set(target);
          return;
        }
        controls = animateValue(width, target, WIDTH_SPRING);
      };

      fit();
      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
      observer?.observe(content);

      return () => {
        observer?.disconnect();
        controls?.stop();
      };
    }, [highlight, reduceMotion, width]);

    const handleMouseEnter = (event: React.MouseEvent<HTMLSpanElement>) => {
      if (pauseOnHover) setHovered(true);
      onMouseEnter?.(event);
    };

    const handleMouseLeave = (event: React.MouseEvent<HTMLSpanElement>) => {
      setHovered(false);
      onMouseLeave?.(event);
    };

    const motionPreset = EFFECTS[effect] ?? EFFECTS.slide;
    const preset = motionPreset(direction !== 'down');
    const blurAmount = blur > 0 ? blur : effect === 'blur' ? 10 : 0;
    const enterState = initial ?? preset.initial;
    const restState = animate ?? preset.animate;
    const leaveState = exit ?? preset.exit;
    const charTransition = (transition ?? preset.transition) as Record<string, unknown>;
    const exitTransition = transition || exit ? null : preset.exitTransition;
    const enterFrom = blurAmount > 0 ? withFilter(enterState, `blur(${blurAmount}px)`) : enterState;
    const enterTo = blurAmount > 0 ? withFilter(restState, 'blur(0px)') : restState;
    const leaveTo = blurAmount > 0 ? withFilter(leaveState, `blur(${blurAmount}px)`) : leaveState;
    const charStyle = effect === 'flip' ? FLIP_STYLE : undefined;

    const blockStyle = (highlight
      ? {
          ...style,
          width,
          backgroundColor: highlightColor,
          color: readableText(highlightColor) ?? style?.color,
        }
      : style) as MotionStyle;

    const presence = (
      <AnimatePresence mode={animatePresenceMode} initial={animatePresenceInitial}>
        <motion.span
          key={activeIndex}
          className={cn(splitBy === 'lines' ? styles.textRotateLines : styles.textRotate)}
          layout={!highlight}
          aria-hidden="true"
        >
          {elements.map((wordObject, wordIndex, array) => {
            const previousCharactersCount = array
              .slice(0, wordIndex)
              .reduce((sum, word) => sum + word.characters.length, 0);

            return (
              <span
                key={wordIndex}
                className={cn(styles.textRotateWord, splitLevelClassName)}
              >
                {wordObject.characters.map((character, characterIndex) => {
                  const delay = getStaggerDelay(previousCharactersCount + characterIndex);
                  return (
                    <motion.span
                      key={characterIndex}
                      initial={enterFrom as never}
                      animate={enterTo as never}
                      exit={
                        exitTransition
                          ? { ...(leaveTo as AnimationState), transition: { ...exitTransition, delay } }
                          : (leaveTo as never)
                      }
                      transition={{ ...charTransition, delay } as never}
                      className={cn(styles.textRotateElement, elementLevelClassName)}
                      style={charStyle as CSSProperties | undefined}
                    >
                      {character}
                    </motion.span>
                  );
                })}
                {wordObject.needsSpace && (
                  <span className={styles.textRotateSpace}> </span>
                )}
              </span>
            );
          })}
        </motion.span>
      </AnimatePresence>
    );

    return (
      <MotionConfig reducedMotion="user">
        <motion.span
          className={cn(styles.textRotate, highlight && styles.textRotateHighlight, mainClassName)}
          {...rest}
          style={blockStyle}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          layout={!highlight}
          transition={(transition ?? LAYOUT_SPRING) as never}
        >
          <span className={styles.textRotateSrOnly}>{texts[activeIndex] ?? ''}</span>
          {highlight ? (
            <span ref={contentRef} className={styles.textRotateHighlightContent}>
              {presence}
            </span>
          ) : (
            presence
          )}
        </motion.span>
      </MotionConfig>
    );
  },
);

RotatingText.displayName = 'RotatingText';

export default RotatingText;
