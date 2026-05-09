"use client"

import * as React from "react"
import { Calendar } from "@workspace/ui/components/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@workspace/ui/components/popover"
import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"
import { Calendar as CalendarIcon } from "lucide-react"

interface DatePickerProps {
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  id?: string
  name?: string
}

// Parse a "YYYY-MM-DD" string as a *local* Date (midnight in the user's
// timezone), not UTC midnight. `new Date("2026-05-01")` is parsed as UTC
// per ECMAScript, which renders as the previous day for any user east of
// UTC — that's why the picker used to show "30 Apr" after selecting "1 May".
function parseDateLocal(value: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!m) return undefined
  const y = Number(m[1])
  const mo = Number(m[2]) - 1
  const d = Number(m[3])
  if (Number.isNaN(y) || Number.isNaN(mo) || Number.isNaN(d)) return undefined
  return new Date(y, mo, d)
}

// Format a Date as "YYYY-MM-DD" using local components — never UTC. The
// picker hands us a local Date (midnight in the user's tz); converting via
// toISOString() previously rolled the day back across the UTC boundary.
function formatDateLocal(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  disabled = false,
  className,
  id,
  name,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)
  const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(
    value ? parseDateLocal(value) : undefined
  )

  // Sync with external value
  React.useEffect(() => {
    setSelectedDate(value ? parseDateLocal(value) : undefined)
  }, [value])

  const handleSelect = (date: Date | undefined) => {
    if (date) {
      setSelectedDate(date)
      onChange?.(formatDateLocal(date))
      setOpen(false)
    }
  }

  const formatDate = (date: Date | undefined) => {
    if (!date) return ""
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          id={id}
          className={cn(
            "w-full justify-start text-start font-normal",
            !selectedDate && "text-muted-foreground",
            className
          )}
          disabled={disabled}
          type="button"
        >
          <CalendarIcon className="me-2 h-4 w-4" />
          {selectedDate ? formatDate(selectedDate) : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selectedDate}
          onSelect={handleSelect}
          captionLayout="dropdown"
          startMonth={new Date(1900, 0)}
          endMonth={new Date(2100, 11)}
          initialFocus
        />
      </PopoverContent>
      {/* Hidden input for form submission */}
      {name && value && <input type="hidden" name={name} value={value} />}
    </Popover>
  )
}
