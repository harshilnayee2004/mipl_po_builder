import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import type { POStatus } from '../../types';

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 select-none",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-slate-900 text-white shadow-2xs hover:bg-slate-800",
        secondary:
          "border-transparent bg-slate-100 text-slate-900 hover:bg-slate-200/80",
        destructive:
          "border-rose-200 bg-rose-50 text-rose-700",
        outline: "text-slate-950 border-slate-200",
        success: "border-emerald-200 bg-emerald-50 text-emerald-700",
        warning: "border-amber-200 bg-amber-50 text-amber-700",
        purple: "border-purple-200 bg-purple-50 text-purple-700",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  status?: POStatus;
}

function Badge({ className, variant, status, children, ...props }: BadgeProps) {
  if (status) {
    let statusStyle = "bg-slate-100 text-slate-700 border-slate-200";
    switch (status) {
      case 'Draft':
        statusStyle = "bg-slate-100 text-slate-700 border-slate-200";
        break;
      case 'Pending':
        statusStyle = "bg-amber-50 text-amber-700 border-amber-200";
        break;
      case 'Approved':
        statusStyle = "bg-blue-50 text-blue-700 border-blue-200";
        break;
      case 'Sent':
        statusStyle = "bg-indigo-50 text-indigo-700 border-indigo-200";
        break;
      case 'Completed':
        statusStyle = "bg-emerald-50 text-emerald-700 border-emerald-200";
        break;
      case 'Cancelled':
        statusStyle = "bg-rose-50 text-rose-700 border-rose-200";
        break;
    }

    return (
      <div className={cn(badgeVariants({ variant: "outline" }), statusStyle, className)} {...props}>
        <span className="flex items-center gap-1.5">
          <span className={cn("w-1.5 h-1.5 rounded-full", {
            'bg-slate-400': status === 'Draft',
            'bg-amber-500': status === 'Pending',
            'bg-blue-500': status === 'Approved',
            'bg-indigo-500': status === 'Sent',
            'bg-emerald-500': status === 'Completed',
            'bg-rose-500': status === 'Cancelled',
          })} />
          {status}
        </span>
      </div>
    );
  }

  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props}>
      {children}
    </div>
  );
}

export { Badge, badgeVariants };
