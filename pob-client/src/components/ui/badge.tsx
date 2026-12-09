import * as React from "react"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-md border border-transparent px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        secondary: "bg-slate-100 text-slate-700 border-slate-200",
        destructive: "bg-rose-50 text-rose-700 border-rose-200",
        outline: "border-border bg-white text-foreground",
        ghost: "hover:bg-muted hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        success: "bg-emerald-50 text-emerald-800 border-emerald-200",
        warning: "bg-amber-50 text-amber-800 border-amber-200",
        info: "bg-blue-50 text-blue-700 border-blue-200",
        purple: "bg-slate-100 text-slate-800 border-slate-300",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends useRender.ComponentProps<"span">,
    VariantProps<typeof badgeVariants> {
  status?: string
}

function Badge({
  className,
  variant,
  status,
  children,
  render,
  ...props
}: BadgeProps) {
  let resolvedVariant = variant || "default"
  let content = children

  if (status && !variant) {
    content = children || status
    switch (status) {
      case "Approved":
      case "Sent":
        resolvedVariant = "info"
        break
      case "Received":
      case "Completed":
      case "Active":
        resolvedVariant = "success"
        break
      case "Partially Received":
      case "Pending":
        resolvedVariant = "warning"
        break
      case "Cancelled":
      case "Inactive":
      case "Overdue":
        resolvedVariant = "destructive"
        break
      case "Draft":
      default:
        resolvedVariant = "secondary"
        break
    }
  }

  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant: resolvedVariant }), className),
        children: content,
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant: resolvedVariant,
    },
  })
}

export { Badge, badgeVariants }
