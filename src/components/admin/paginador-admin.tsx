import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAdminPageNumbers } from "@/lib/paginacion-admin";
import { cn } from "@/lib/utilidades";

type AdminPaginationProps = {
  label: string;
  page: number;
  pageCount: number;
  total: number;
  first: number;
  last: number;
  className?: string;
} & (
  | { onPageChange: (page: number) => void; hrefForPage?: never }
  | { hrefForPage: (page: number) => string; onPageChange?: never }
);

export function AdminPagination({ label, page, pageCount, total, first, last, className, onPageChange, hrefForPage }: AdminPaginationProps) {
  if (!total) return null;

  function control(target: number, label: string, content: React.ReactNode, disabled = false) {
    const isCurrent = target === page && !disabled;
    const props = { size: "sm" as const, variant: isCurrent ? "default" as const : "outline" as const, className: "h-8 min-w-8 px-2", "aria-label": label, "aria-current": isCurrent ? "page" as const : undefined };
    return hrefForPage && !disabled && !isCurrent
      ? <Button asChild {...props}><Link href={hrefForPage(target)} scroll={false}>{content}</Link></Button>
      : <Button type="button" {...props} disabled={disabled} onClick={onPageChange && !isCurrent ? () => onPageChange(target) : undefined}>{content}</Button>;
  }

  return (
    <nav aria-label={`Paginación de ${label}`} className={cn("flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2", className)}>
      <p aria-live="polite" className="text-xs text-muted-foreground">
        {first}–{last} de {total}{pageCount > 1 ? ` · Página ${page} de ${pageCount}` : ""}
      </p>
      {pageCount > 1 ? (
        <div className="flex flex-wrap items-center gap-1">
          {control(page - 1, "Página anterior", <ChevronLeft aria-hidden="true" />, page <= 1)}
          {getAdminPageNumbers(page, pageCount).map((item, index) => item === "…" ? (
            <span key={`gap-${index}`} className="px-1 text-sm text-muted-foreground" aria-hidden="true">…</span>
          ) : (
            <span key={item}>{control(item, `Página ${item}`, item)}</span>
          ))}
          {control(page + 1, "Página siguiente", <ChevronRight aria-hidden="true" />, page >= pageCount)}
        </div>
      ) : null}
    </nav>
  );
}
