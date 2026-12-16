'use client';

import { motion, MotionConfig } from 'motion/react';
import { type CSSProperties, type ElementType } from 'react';

type BlurTextProps = {
  text?: string;
  as?: ElementType;
  delay?: number;
  duration?: number;
  className?: string;
  animateBy?: 'words' | 'letters';
  direction?: 'top' | 'bottom' | 'left' | 'right';
  blur?: number;
  distance?: number;
};

const SCREEN_READER_ONLY: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

const offsets = {
  top: { y: -1 },
  bottom: { y: 1 },
  left: { x: -1 },
  right: { x: 1 },
} as const;

/**
 * React Bits-inspired soft-focus text reveal.
 * Kept as a local component so dashboard motion remains editable in-project.
 */
export default function BlurText({
  text = '',
  as: Component = 'p',
  delay = 55,
  duration = 0.45,
  className = '',
  animateBy = 'words',
  direction = 'top',
  blur = 8,
  distance = 18,
}: BlurTextProps) {
  const pieces = animateBy === 'words'
    ? text.split(' ').map((piece, index, all) => ({
        key: `word-${index}`,
        value: index === all.length - 1 ? piece : `${piece}\u00a0`,
      }))
    : Array.from(text).map((character, index) => ({
        key: `letter-${index}`,
        value: character === ' ' ? '\u00a0' : character,
      }));

  const offset = offsets[direction];
  const inline = Component === 'span';

  return (
    <MotionConfig reducedMotion="user">
      <Component
        className={className}
        style={inline ? { display: 'inline-block' } : undefined}
      >
        <span style={SCREEN_READER_ONLY}>{text}</span>
        <span aria-hidden="true">
          {pieces.map((piece, index) => (
            <motion.span
              key={piece.key}
              initial={{
                opacity: 0,
                filter: `blur(${blur}px)`,
                ...('x' in offset ? { x: offset.x * distance } : { y: offset.y * distance }),
              }}
              animate={{ opacity: 1, filter: 'blur(0px)', x: 0, y: 0 }}
              transition={{
                delay: (index * delay) / 1000,
                duration,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ display: 'inline-block', whiteSpace: 'pre' }}
            >
              {piece.value}
            </motion.span>
          ))}
        </span>
      </Component>
    </MotionConfig>
  );
}
