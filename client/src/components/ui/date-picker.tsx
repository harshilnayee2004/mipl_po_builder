"use client"

import * as React from "react"
import { format, parseISO } from "date-fns"
import { Calendar as CalendarIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

export interface DatePickerProps {
  value?: string
  onChange?: (dateString: string) => void
  onValueChange?: (dateString: string) => void
  placeholder?: string
  className?: string
  disabled?: boolean
  label?: string
  id?: string
}

export function DatePicker({
  value,
  onChange,
  onValueChange,
  placeholder = "Pick a date",
  className,
  disabled = false,
  label,
  id,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)

  const selectedDate = React.useMemo(() => {
    if (!value) return undefined
    try {
      const parsed = parseISO(value)
      return isNaN(parsed.getTime()) ? undefined : parsed
    } catch {
      return undefined
    }
  }, [value])

  const handleSelect = (date: Date | undefined) => {
    if (date) {
      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, "0")
      const day = String(date.getDate()).padStart(2, "0")
      const formattedStr = `${year}-${month}-${day}`
      onChange?.(formattedStr)
      onValueChange?.(formattedStr)
    } else {
      onChange?.("")
      onValueChange?.("")
    }
    setOpen(false)
  }

  const datePickerBtn = (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            variant="outline"
            disabled={disabled}
            data-empty={!selectedDate}
            className={cn(
              "w-full justify-start text-left font-normal h-8 text-xs bg-white border-slate-200 data-[empty=true]:text-muted-foreground",
              className
            )}
          />
        }
      >
        <CalendarIcon className="mr-2 h-3.5 w-3.5 shrink-0" />
        {selectedDate ? format(selectedDate, "PPP") : <span>{placeholder}</span>}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selectedDate}
          onSelect={handleSelect}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  )

  if (label) {
    return (
      <div className="space-y-1 w-full">
        <label className="block text-[11px] font-medium text-slate-500 mb-1">
          {label}
        </label>
        {datePickerBtn}
      </div>
    )
  }

  return datePickerBtn
}