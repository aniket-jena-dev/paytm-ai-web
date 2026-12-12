"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CheckCircleIcon as CircleCheckIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { InfoIcon } from "@phosphor-icons/react/dist/ssr/Info";
import { WarningIcon as TriangleAlertIcon } from "@phosphor-icons/react/dist/ssr/Warning";
import { XCircleIcon as OctagonXIcon } from "@phosphor-icons/react/dist/ssr/XCircle";
import { CircleNotchIcon as Loader2Icon } from "@phosphor-icons/react/dist/ssr/CircleNotch";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon weight="duotone" aria-hidden="true" className="size-4" />
        ),
        info: (
          <InfoIcon weight="duotone" aria-hidden="true" className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon weight="duotone" aria-hidden="true" className="size-4" />
        ),
        error: (
          <OctagonXIcon weight="duotone" aria-hidden="true" className="size-4" />
        ),
        loading: (
          <Loader2Icon weight="bold" aria-hidden="true" className="size-4 animate-spin" />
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
