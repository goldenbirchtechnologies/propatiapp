import * as React from "react"

import { cn } from "@/lib/utils"

function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium text-primary",
        className
      )}
    >
      {children}
    </span>
  )
}

export { SectionLabel }
