"use client"

import * as React from "react"
import { cn } from "cn"
import { Checkbox as CheckboxPrimitive } from "radix-ui"
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check"
import { MinusIcon } from "@phosphor-icons/react/dist/ssr/Minus"

function Checkbox({
  className,
  onCheckedChange,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  const [interacted, setInteracted] = React.useState(false)
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      onCheckedChange={(value) => { setInteracted(true); onCheckedChange?.(value) }}
      className={cn(
        "peer relative flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-md border border-control bg-card outline-none transition-colors after:absolute after:-inset-1.5 hover:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive data-[state=checked]:border-ring data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=indeterminate]:bg-secondary",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="group/check grid place-content-center text-current transition-none [&>svg]:size-3.5"
      >
        {interacted && <span aria-hidden="true" className="check-spark" />}
        <CheckIcon weight="bold" aria-hidden="true" className="group-data-[state=indeterminate]/check:hidden" />
        <MinusIcon weight="bold" aria-hidden="true" className="hidden group-data-[state=indeterminate]/check:block" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
