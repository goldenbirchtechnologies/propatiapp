"use client"

import * as React from "react"
import { Progress as ProgressPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function Progress({
  className,
  value,
  max = 100,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root>) {
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      max={max}
      className={cn(
        "relative flex h-1.5 w-full items-center overflow-x-hidden rounded-full bg-muted",
        className
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn(
          "size-full flex-1 bg-primary motion-safe:transition-transform motion-safe:duration-200",
          value == null && "opacity-50 motion-safe:animate-pulse"
        )}
        style={{ transform: value == null ? undefined : `scaleX(${value / max})`, transformOrigin: 'left' }}
      />
    </ProgressPrimitive.Root>
  )
}

export { Progress }
