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
    value ? new Date(value) : undefined
  )

  // Sync with external value
  React.useEffect(() => {
    setSelectedDate(value ? new Date(value) : undefined)
  }, [value])

  const handleSelect = (date: Date | undefined) => {
    if (date) {
      setSelectedDate(date)
      const formattedDate = date.toISOString().split('T')[0] ?? ''
      onChange?.(formattedDate)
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
