"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utilidades";

const firstDate = "0001-01-01";
const weekdays = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];
const dayFormat = new Intl.DateTimeFormat("es-EC", { dateStyle: "full", timeZone: "UTC" });
const valueFormat = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("es-EC", { month: "long", year: "numeric", timeZone: "UTC" });
const dayOffsets: Record<string, number | undefined> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function parseDay(value: string) {
  return new Date(`${value}T00:00:00Z`);
}

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function DatePicker({ label, value, max = "9999-12-31", today = max, disabled, onChange }: {
  label: string;
  value: string;
  max?: string;
  today?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(value);
  const trigger = useRef<HTMLButtonElement>(null);
  const focusedDay = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  const first = parseDay(cursor);
  first.setUTCDate(1);
  const next = new Date(first);
  next.setUTCMonth(first.getUTCMonth() + 1);
  const last = new Date(next);
  last.setUTCDate(0);
  const leading = (first.getUTCDay() + 6) % 7;

  useEffect(() => {
    if (open && moveFocus.current) {
      focusedDay.current?.focus();
      moveFocus.current = false;
    }
  }, [cursor, open]);

  function closeCalendar() {
    setOpen(false);
    trigger.current?.focus();
  }

  function selectDate(day: string) {
    onChange(day);
    closeCalendar();
  }

  function moveMonth(offset: number) {
    const month = new Date(first);
    month.setUTCMonth(first.getUTCMonth() + offset);
    setCursor(dateKey(month));
  }

  function handleCalendarKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      closeCalendar();
    }
    const offset = dayOffsets[event.key];
    if (!offset || event.target !== focusedDay.current) return;
    event.preventDefault();
    const target = parseDay(cursor);
    target.setUTCDate(target.getUTCDate() + offset);
    const key = dateKey(target);
    if (target.getUTCFullYear() < 1 || target.getUTCFullYear() > 9999 || key > max) return;
    moveFocus.current = true;
    setCursor(key);
  }

  return (
    <div className="min-w-0 space-y-1.5" onKeyDown={handleCalendarKey}>
      <span id={`${id}-label`} className="block text-sm font-medium text-dark-blue">{label}</span>
      <button ref={trigger} type="button" disabled={disabled}
        aria-labelledby={`${id}-label ${id}-value`} aria-expanded={open} aria-controls={`${id}-calendar`}
        className={cn(buttonVariants({ variant: "outline" }), "w-full justify-between rounded-lg border-primary/20 bg-white px-3 font-medium shadow-sm hover:border-primary/50 hover:bg-white")}
        onClick={() => {
          if (open) return closeCalendar();
          moveFocus.current = true;
          setCursor(value);
          setOpen(true);
        }}>
        <span id={`${id}-value`}>{valueFormat.format(parseDay(value))}</span>
        <CalendarDays className="opacity-50" aria-hidden="true" />
      </button>
      {open && !disabled ? (
        <div id={`${id}-calendar`} role="group" aria-label="Calendario" className="rounded-xl border border-primary/20 bg-white p-2 shadow-sm">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1">
            <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Mes anterior" disabled={dateKey(first) === firstDate} onClick={() => moveMonth(-1)}><ChevronLeft aria-hidden="true" /></Button>
            <p aria-live="polite" className="text-center text-sm font-semibold text-dark-blue capitalize">{monthFormat.format(first)}</p>
            <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Mes siguiente" disabled={next.getUTCFullYear() > 9999 || dateKey(next) > max} onClick={() => moveMonth(1)}><ChevronRight aria-hidden="true" /></Button>
          </div>
          <div aria-hidden="true" className="mt-2 grid grid-cols-7 text-center text-xs font-medium text-muted-foreground">
            {weekdays.map((name) => <span key={name}>{name}</span>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-y-0.5">
            {Array.from({ length: leading }, (_, index) => <span aria-hidden="true" key={`blank-${index}`} />)}
            {Array.from({ length: last.getUTCDate() }, (_, index) => {
              const day = new Date(first);
              day.setUTCDate(index + 1);
              const key = dateKey(day);
              return (
                <button key={key} ref={key === cursor ? focusedDay : undefined} type="button"
                  className={cn(buttonVariants({ size: "sm", variant: key === value ? "default" : "ghost" }),
                    "h-8 min-w-0 px-0 tabular-nums", key === today && key !== value && "text-primary ring-1 ring-inset ring-primary/30")}
                  disabled={key > max} tabIndex={key === cursor ? 0 : -1} onFocus={() => setCursor(key)}
                  aria-label={dayFormat.format(day)} aria-pressed={key === value} aria-current={key === today ? "date" : undefined}
                  onClick={() => selectDate(key)}>{index + 1}</button>
              );
            })}
          </div>
          <div className="mt-2 flex justify-end border-t border-border pt-1">
            <Button type="button" size="sm" variant="ghost" disabled={today > max} onClick={() => selectDate(today)}>Hoy</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
