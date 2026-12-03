"use client";

import { ArrowLeft, ChevronRight, History, Minus, Package, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import { AdminPagination } from "@/components/admin/paginador-admin";
import OptimizedImage from "@/components/shared/imagen-optimizada";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/selector-fecha";
import {
  isStockAdjustmentDate, MAX_STOCK_ADJUSTMENT, stockOptionKey, STOCK_PAYMENT_LABELS,
  type StockOption, type StockPayment,
} from "@/lib/ajustes-stock";
import { adminNameCollator, normalizeAdminSearch, paginateAdminRows } from "@/lib/paginacion-admin";
import { discountStock } from "./acciones";

function optionTitle(option: StockOption) {
  return option.variante ? `${option.producto} · ${option.variante}` : option.producto;
}

type StockProduct = {
  id: string;
  name: string;
  image: StockOption["imagen"];
  available: number;
  options: { option: StockOption; searchText: string }[];
};

const productsPerPage = 6;
const optionButton = "flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none";

export function StockAdjustmentForm({ today, initialOptions, initialProductId, available }: {
  today: string;
  initialOptions: StockOption[];
  initialProductId?: string;
  available: boolean;
}) {
  const [options, setOptions] = useState(initialOptions);
  const [search, setSearch] = useState(() => initialOptions.find((option) => option.producto_id === initialProductId)?.producto ?? "");
  const [page, setPage] = useState(1);
  const [productId, setProductId] = useState(() => initialOptions.filter((option) => option.producto_id === initialProductId).length > 1 ? initialProductId : undefined);
  const [variantPage, setVariantPage] = useState(1);
  const [selectedKey, setSelectedKey] = useState(() => {
    const matches = initialOptions.filter((option) => option.producto_id === initialProductId);
    return matches.length === 1 ? stockOptionKey(matches[0]) : "";
  });
  const [quantity, setQuantity] = useState("");
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState<StockPayment | "sin_indicar">("sin_indicar");
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [pending, startTransition] = useTransition();
  const sending = useRef(false);
  const request = useRef<{ key: string; id: string } | null>(null);

  const searchTerm = normalizeAdminSearch(search);
  const products = useMemo(() => {
    const groups = new Map<string, StockProduct>();
    for (const option of options) {
      const group = groups.get(option.producto_id) ?? {
        id: option.producto_id, name: option.producto, image: option.imagen, available: 0, options: [],
      };
      group.available += option.disponible;
      const searchText = normalizeAdminSearch([option.producto, option.variante, option.sku].filter(Boolean).join(" "));
      group.options.push({ option, searchText });
      groups.set(group.id, group);
    }
    return [...groups.values()].sort((a, b) => Number(b.available > 0) - Number(a.available > 0)
      || adminNameCollator.compare(a.name, b.name));
  }, [options]);
  const words = useMemo(() => searchTerm ? searchTerm.split(/\s+/) : [], [searchTerm]);
  const matches = paginateAdminRows(products.filter((product) => product.options.some(({ searchText }) => words.every((word) => searchText.includes(word)))), page, productsPerPage);
  const product = products.find((entry) => entry.id === productId);
  const matchingVariants = product?.options.filter(({ searchText }) => words.every((word) => searchText.includes(word))) ?? [];
  const variants = paginateAdminRows(matchingVariants, variantPage, productsPerPage);
  const selected = options.find((option) => stockOptionKey(option) === selectedKey);
  const units = Number(quantity);
  const validUnits = Number.isSafeInteger(units) && units >= 1 && units <= MAX_STOCK_ADJUSTMENT;
  const tooMany = Boolean(selected && units > selected.disponible);
  const canSave = available && validUnits && !tooMany && isStockAdjustmentDate(date, today);

  function selectOption(option: StockOption) {
    setSelectedKey(stockOptionKey(option));
    setNotice(undefined);
  }

  function applyDiscount() {
    if (!selected || !canSave || sending.current) return;
    const adjustment = {
      producto_id: selected.producto_id,
      variante_id: selected.variante_id,
      cantidad: units,
      fecha_salida: date,
      metodo_pago: method === "sin_indicar" ? null : method,
    };
    const key = JSON.stringify(adjustment);
    const id = request.current?.key === key ? request.current.id : crypto.randomUUID();
    request.current = { key, id };
    sending.current = true;
    setNotice(undefined);
    startTransition(async () => {
      try {
        const result = await discountStock({ ...adjustment, solicitud_id: id });
        if ("error" in result) {
          setNotice({ text: result.error, error: true });
          return;
        }
        setOptions((current) => current.map((option) => stockOptionKey(option) === selectedKey
          ? { ...option, ...result.stock } : option));
        setQuantity("");
        request.current = null;
        setNotice({ text: units === 1 ? "Se descontó 1 unidad." : `Se descontaron ${units} unidades.` });
      } catch {
        setNotice({ text: "No pudimos confirmar el ajuste. Inténtalo de nuevo con los mismos datos.", error: true });
      } finally {
        sending.current = false;
      }
    });
  }

  return (
    <Card>
      <CardContent className="pt-4">
        {!selected && !product ? (
          <div className="space-y-3">
            <label className="grid gap-1.5 text-sm font-medium text-dark-blue">
              Buscar producto
              <span className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                  placeholder="Nombre, color, tamaño o SKU" className="pl-9" />
              </span>
            </label>
            {!matches.total ? <p className="text-sm text-muted-foreground">{searchTerm ? "No encontramos productos." : "Aún no hay productos disponibles."}</p> : null}
            {matches.total ? (
              <div className="overflow-hidden rounded-lg border border-border">
                <ul className="divide-y divide-border">
                  {matches.items.map((item) => (
                    <li key={item.id}>
                      <button type="button" className={optionButton} onClick={() => {
                        if (item.options.length === 1) selectOption(item.options[0].option);
                        else { setProductId(item.id); setVariantPage(1); }
                      }}>
                        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-secondary/60" aria-hidden="true">
                          {item.image ? <OptimizedImage src={item.image} width={40} height={40} alt="" className="size-full object-contain" />
                            : <Package className="size-4 text-muted-foreground" />}
                        </span>
                        <span className="min-w-0 flex-1 wrap-anywhere">
                          <span className="block font-medium text-dark-blue">{item.name}</span>
                          <span className="block text-xs text-muted-foreground">
                            {item.options.length > 1 ? `${item.options.length} opciones` : item.options[0].option.sku}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{item.available} disp.</span>
                        <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
                {matches.pageCount > 1 ? <AdminPagination label="productos" {...matches} onPageChange={setPage} /> : null}
              </div>
            ) : null}
          </div>
        ) : !selected && product ? (
          <div className="space-y-3">
            <Button type="button" variant="ghost" size="sm" onClick={() => setProductId(undefined)}>
              <ArrowLeft aria-hidden="true" />Cambiar producto
            </Button>
            <div className="wrap-anywhere">
              <p className="font-semibold text-dark-blue">{product.name}</p>
              <p className="text-sm text-muted-foreground">Elige la opción que vas a descontar.</p>
            </div>
            <div className="overflow-hidden rounded-lg border border-border">
              <ul className="divide-y divide-border">
                {variants.items.map(({ option }) => (
                  <li key={stockOptionKey(option)}>
                    <button type="button" className={optionButton} onClick={() => selectOption(option)}>
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        <span className="block font-medium text-dark-blue">{option.variante ?? "Presentación base"}</span>
                        {option.sku ? <span className="block text-xs text-muted-foreground">{option.sku}</span> : null}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{option.disponible} disp.</span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              {variants.pageCount > 1 ? <AdminPagination label="opciones" {...variants} onPageChange={setVariantPage} /> : null}
            </div>
          </div>
        ) : selected ? (
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); applyDiscount(); }}>
            <div className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-secondary/60 p-3">
              <div className="min-w-0 wrap-anywhere">
                <p className="font-semibold text-dark-blue">{optionTitle(selected)}</p>
                {selected.sku ? <p className="text-xs text-muted-foreground">{selected.sku}</p> : null}
              </div>
              <Button type="button" variant="ghost" size="sm" disabled={pending}
                onClick={() => { setSelectedKey(""); setQuantity(""); setNotice(undefined); }}>
                {product ? "Cambiar opción" : "Cambiar producto"}
              </Button>
            </div>
            <div className="grid items-start gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-medium text-dark-blue">
                Unidades a descontar
                <Input type="number" min={1} step={1} max={Math.min(selected.disponible, MAX_STOCK_ADJUSTMENT)}
                  inputMode="numeric" className="w-full" value={quantity} disabled={pending || selected.disponible === 0}
                  aria-invalid={tooMany} onChange={(event) => { setQuantity(event.target.value); setNotice(undefined); }} />
              </label>
              <dl className="grid grid-cols-2 gap-2 rounded-lg bg-secondary/60 px-3 py-2 text-xs text-muted-foreground">
                <div><dt>Stock actual</dt><dd className="text-lg font-semibold tabular-nums text-dark-blue">{selected.stock}</dd></div>
                <div><dt>Quedan</dt><dd aria-live="polite" className="text-lg font-semibold tabular-nums text-dark-blue">{validUnits && !tooMany ? selected.stock - units : "—"}</dd></div>
              </dl>
            </div>
            {selected.disponible === 0 || tooMany ? (
              <p className="text-sm text-destructive" role="status">Unidades disponibles para descontar: {selected.disponible}.</p>
            ) : null}
            {!available ? <p className="text-sm text-muted-foreground" role="status">El descuento de unidades todavía no está habilitado.</p> : null}
            <details className="border-t border-border pt-3">
              <summary className="w-fit cursor-pointer text-sm font-medium text-dark-blue">Fecha y método de pago</summary>
              <div className="mt-2 grid items-start gap-3 sm:grid-cols-2">
                <DatePicker label="Fecha de salida" value={date} max={today} disabled={pending}
                  onChange={(value) => { setDate(value); setNotice(undefined); }} />
                <div className="grid gap-1.5 text-sm font-medium text-dark-blue">
                  <label htmlFor="discount-payment-method">Método de pago (opcional)</label>
                  <Select value={method} disabled={pending} onValueChange={(value) => {
                    setMethod(value as StockPayment | "sin_indicar");
                    setNotice(undefined);
                  }}>
                    <SelectTrigger id="discount-payment-method" className="h-10"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sin_indicar">Sin indicar</SelectItem>
                      {Object.entries(STOCK_PAYMENT_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </details>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button asChild variant="ghost" size="sm">
                <Link href={`/admin/productos/${selected.producto_id}/historial`}><History aria-hidden="true" />Ver historial</Link>
              </Button>
              <Button type="submit" disabled={!canSave || pending}>
                <Minus aria-hidden="true" />{pending ? "Descontando…" : "Confirmar descuento"}
              </Button>
            </div>
            {notice ? <p role={notice.error ? "alert" : "status"} className={notice.error ? "text-sm text-destructive" : "text-sm text-dark-blue"}>
              {notice.text}
            </p> : null}
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}
