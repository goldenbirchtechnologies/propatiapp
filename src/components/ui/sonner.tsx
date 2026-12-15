"use client"

import { useTheme } from "@/components/providers/ThemeProvider"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { Info, TriangleAlert, CircleX, LoaderCircle } from "lucide-react"
import { SuccessCheck } from "@/components/ui/success-check"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <SuccessCheck className="size-4" />
        ),
        info: (
          <Info className="size-4" />
        ),
        warning: (
          <TriangleAlert className="size-4" />
        ),
        error: (
          <CircleX className="size-4" />
        ),
        loading: (
          <LoaderCircle className="size-4 motion-safe:animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
