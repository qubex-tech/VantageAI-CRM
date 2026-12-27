import * as React from "react"

import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full min-w-0 rounded-[10px] border border-vantage-border bg-white px-3 py-2 text-base text-vantage-ink ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-vantage-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vantage-forest focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
