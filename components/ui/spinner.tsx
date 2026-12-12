import { cn } from "cn"
import { CircleNotchIcon as Loader2Icon } from "@phosphor-icons/react/dist/ssr/CircleNotch";

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <Loader2Icon weight="bold" data-slot="spinner" role="status" aria-label="Loading" className={cn("size-4 animate-spin", className)} {...props} />
  )
}

export { Spinner }
