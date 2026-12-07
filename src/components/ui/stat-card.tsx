import * as React from "react"
import { TrendingUp, TrendingDown, Minus } from "lucide-react"
import Link from "next/link"

import { cn } from "@/lib/utils"

interface StatCardProps {
  label: string
  value: string | number
  sub?: string
  // "up"/"down"/"flat" render the standard trend arrow; any other string is
  // rendered verbatim as the trend label (call sites use both conventions).
  trend?: "up" | "down" | "flat" | string
  trendPositive?: boolean
  trendValue?: string | null | undefined
  icon?: React.ElementType | React.ReactNode
  accentColor?: string
  className?: string
  href?: string
}

function StatCard({
  label,
  value,
  sub,
  trend,
  trendValue,
  trendPositive,
  icon,
  accentColor = "#006c49",
  className,
  href,
}: StatCardProps) {
  const isDirection = trend === "up" || trend === "down" || trend === "flat"
  const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus
  const trendColor = trendPositive === true || trend === "up" ? "text-primary" : trendPositive === false || trend === "down" ? "text-red-600 dark:text-red-400" : "text-muted-foreground"

  // Accept both `icon={Users}` (component) and `icon={<Users />}` (element) —
  // call sites use both, and the element form is not a valid component.
  const iconNode = React.isValidElement(icon)
    ? icon
    : icon
      ? React.createElement(icon as React.ElementType, { size: 15, style: { color: accentColor } })
      : null

  const content = (
    <div className={cn("flex min-h-[124px] flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30", className)}>
      <div className="flex items-start justify-between">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {iconNode && (
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground"
          >
            {iconNode}
          </div>
        )}
      </div>
      <div className="font-mono-numeric text-2xl font-semibold tracking-tight text-foreground">{value}</div>
      {(sub || trendValue || trend) && (
        <div className="flex items-center gap-2">
          {trendValue && (
            <span className={cn("flex items-center gap-1 text-xs font-medium", trendColor)}>
              {isDirection && <TrendIcon size={12} />}
              {trendValue}
            </span>
          )}
          {!trendValue && trend && !isDirection && (
            <span className={cn("text-xs font-medium", trendColor)}>{trend}</span>
          )}
          {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
        </div>
      )}
    </div>
  )

  if (href) {
    return (
      <Link href={href} className="block no-underline">
        {content}
      </Link>
    )
  }

  return content
}

export { StatCard }
