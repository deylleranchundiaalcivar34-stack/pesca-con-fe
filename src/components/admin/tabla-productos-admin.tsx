"use client";

import { useMemo, useState, useTransition } from "react";
import Image from "@/components/shared/imagen-optimizada";
import Link from "next/link";
import { Edit, Power, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteProductPermanently,
  toggleProductActive,
  type PermanentProductDeleteResult,
} from "@/app/admin/productos/acciones";
import type { AdminProductSummary as Product } from "@/types/producto";
import { categories } from "@/data/datos-negocio";
import { DeleteProductDialog } from "@/components/admin/dialogo-eliminar-producto";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency } from "@/lib/utilidades";
import { getProductPricingSummary } from "@/lib/precios-producto";
import { isLowStock } from "@/lib/operacion-admin";
import { getProductTotalStock } from "@/lib/opciones-producto";
import { getAdminProductList, PRODUCT_SORT_OPTIONS, type AdminProductSort } from "@/lib/listado-admin-productos";
import { paginateAdminRows } from "@/lib/paginacion-admin";
import { AdminPagination } from "@/components/admin/paginador-admin";

interface AdminProductTableProps {
  products: Product[];
  brandOptions: string[];
}

const PRODUCT_PAGE_SIZE = 8;

function AdminProductPrice({ product }: { product: Product }) {
  const pricing = getProductPricingSummary(product);

  if (!pricing.hasOffer) {
    return (
      <span className="font-bold text-dark-blue">
        {pricing.hasVariants ? "Desde " : ""}
        {formatCurrency(pricing.minimumEffectivePrice)}
      </span>
    );
  }

  return (
    <div className="space-y-0.5">
      <p className="text-xs text-muted-foreground line-through">
        {pricing.hasVariants ? "Normal desde " : ""}
        {formatCurrency(pricing.minimumRegularPrice)}
      </p>
      <p className="font-bold text-primary">
        {pricing.hasVariants ? "Desde " : ""}
        {formatCurrency(pricing.minimumEffectivePrice)}
      </p>
      {pricing.hasVariants ? (
        <Badge variant="premium">Hasta -{pricing.maximumDiscountPercentage}%</Badge>
      ) : null}
    </div>
  );
}

function ProductStockLink({ product }: { product: Product }) {
  const stock = getProductTotalStock(product);
  return (
    <Link href={`/admin/productos/${product.id}/historial`} className="inline-flex rounded-full focus-visible:outline-2 focus-visible:outline-ring"
      aria-label={`Historial de stock de ${product.name}, ${stock} unidades`} title="Ver historial de stock">
      <Badge variant={stock === 0 ? "destructive" : isLowStock(stock) ? "warning" : "success"}>
        {stock}
      </Badge>
    </Link>
  );
}

// Muestra productos del panel admin con busqueda, filtros y acciones rapidas.
export function AdminProductTable({
  products,
  brandOptions,
}: AdminProductTableProps) {
  const [rows, setRows] = useState(products);
  const [pendingProductIds, setPendingProductIds] = useState<string[]>([]);
  const [, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [brand, setBrand] = useState("all");
  const [state, setState] = useState("all");
  const [stock, setStock] = useState("all");
  const [sort, setSort] = useState<AdminProductSort>("nombre-asc");
  const [page, setPage] = useState(1);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [deleteResult, setDeleteResult] = useState<PermanentProductDeleteResult | null>(null);

  const filtered = useMemo(() => getAdminProductList(rows, { search, category, brand, state, stock, sort }), [brand, category, rows, search, sort, state, stock]);
  const pagination = paginateAdminRows(filtered, page, PRODUCT_PAGE_SIZE);

  function changeFilter<T>(apply: (value: T) => void, value: T) {
    apply(value);
    setPage(1);
  }

  const setProductPending = (productId: string, pending: boolean) => {
    setPendingProductIds((current) =>
      pending
        ? [...new Set([...current, productId])]
        : current.filter((id) => id !== productId),
    );
  };

  const toggleActive = (product: Product) => {
    const nextActive = !product.isActive;
    const formData = new FormData();
    formData.set("id", product.id);
    formData.set("active", String(product.isActive));

    setProductPending(product.id, true);
    setRows((current) =>
      current.map((item) =>
        item.id === product.id ? { ...item, isActive: nextActive } : item,
      ),
    );

    startTransition(async () => {
      try {
        await toggleProductActive(formData);
      } catch {
        setRows((current) =>
          current.map((item) =>
            item.id === product.id ? { ...item, isActive: product.isActive } : item,
          ),
        );
        toast.error("No se pudo actualizar el estado del producto.");
      } finally {
        setProductPending(product.id, false);
      }
    });
  };

  const permanentlyDeleteProduct = (confirmation: string) => {
    const product = productToDelete;
    if (!product) return;

    const formData = new FormData();
    formData.set("id", product.id);
    formData.set("confirmation", confirmation);

    setDeleteResult(null);
    setProductPending(product.id, true);

    startTransition(async () => {
      try {
        const result = await deleteProductPermanently(formData);
        setDeleteResult(result);

        if (result.status === "error") {
          return;
        }

        setRows((current) => current.filter((item) => item.id !== product.id));
      } catch {
        setDeleteResult({
          status: "error", reason: "unknown",
          message: "No pudimos confirmar el resultado. Actualiza el listado antes de volver a intentar para comprobar si el producto sigue allí.",
        });
      } finally {
        setProductPending(product.id, false);
      }
    });
  };

  return (
    <div className="space-y-2.5">
      <div className="grid items-end gap-2.5 rounded-lg border border-border bg-white p-2.5 shadow-sm lg:grid-cols-[minmax(9rem,2fr)_minmax(0,5fr)] lg:[@media(max-height:760px)]:py-1.5 lg:[@media(min-height:800px)]:p-3">
        <div className="min-w-0">
          <Label htmlFor="product-search">Buscar</Label>
          <div className="relative mt-1.5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="product-search"
              value={search}
              onChange={(event) => changeFilter(setSearch, event.target.value)}
              placeholder="Buscar por nombre, SKU o marca"
              className="pl-9 md:h-9"
            />
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="min-w-0">
            <Label htmlFor="product-category">Categoría</Label>
            <Select value={category} onValueChange={(value) => changeFilter(setCategory, value)}>
              <SelectTrigger id="product-category" className="mt-1.5 md:h-9">
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {categories.map((item) => (
                  <SelectItem key={item.slug} value={item.slug}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="product-brand">Marca</Label>
            <Select value={brand} onValueChange={(value) => changeFilter(setBrand, value)}>
              <SelectTrigger id="product-brand" className="mt-1.5 md:h-9">
                <SelectValue placeholder="Marca" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {brandOptions.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="product-state">Estado</Label>
            <Select value={state} onValueChange={(value) => changeFilter(setState, value)}>
              <SelectTrigger id="product-state" className="mt-1.5 md:h-9">
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todo</SelectItem>
                <SelectItem value="active">Activos</SelectItem>
                <SelectItem value="inactive">Inactivos</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0">
            <Label htmlFor="product-stock">Stock</Label>
            <Select value={stock} onValueChange={(value) => changeFilter(setStock, value)}>
              <SelectTrigger id="product-stock" className="mt-1.5 md:h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todo</SelectItem>
                <SelectItem value="available">Disponible</SelectItem>
                <SelectItem value="low">Bajo stock</SelectItem>
                <SelectItem value="out">Agotado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <Label htmlFor="product-sort">Orden</Label>
            <Select value={sort} onValueChange={(value) => changeFilter(setSort, value as AdminProductSort)}>
              <SelectTrigger id="product-sort" className="mt-1.5 md:h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(PRODUCT_SORT_OPTIONS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {pagination.total ? (
        <div className="space-y-2.5 md:space-y-0 md:overflow-hidden md:rounded-lg md:border md:border-border md:bg-white md:shadow-sm">
          <div className="hidden md:block">
            <Table className="table-fixed [--product-row-height:clamp(3.125rem,calc((100svh_-_20rem)_/_8),5rem)] [--table-cell-padding-x:0.75rem] [--table-cell-padding-y:0.125rem] lg:[@media(max-height:760px)]:[--table-head-height:2rem] lg:[@media(min-height:800px)]:[--table-cell-padding-y:0.375rem]">
              <TableHeader>
                <TableRow>
                  <TableHead>Producto</TableHead>
                  <TableHead className="hidden w-28 min-[70rem]:table-cell xl:w-32">Marca</TableHead>
                  <TableHead className="hidden w-26 min-[70rem]:table-cell xl:w-28">Categoría</TableHead>
                  <TableHead className="w-29 xl:w-34">Precio</TableHead>
                  <TableHead className="w-16">Stock</TableHead>
                  <TableHead className="w-22">Estado</TableHead>
                  <TableHead className="w-32 text-right pointer-coarse:w-40">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagination.items.map((product) => (
                  <TableRow key={product.id} className="h-(--product-row-height)">
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="relative size-11 shrink-0 overflow-hidden rounded-md bg-secondary lg:[@media(min-height:800px)]:size-13">
                          <Image
                            src={product.mainImage}
                            alt={product.imageAlt}
                            fill
                            sizes="(min-width: 1024px) and (min-height: 800px) 52px, 44px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="line-clamp-2 font-semibold leading-4 wrap-anywhere text-dark-blue lg:[@media(min-height:800px)]:leading-snug" title={product.name}>{product.name}</p>
                          <div className="flex min-w-0 items-center gap-x-2 lg:[@media(min-height:800px)]:mt-0.5">
                            <span className="truncate text-xs leading-4 text-muted-foreground" title={product.sku}>
                              {product.sku}
                              <span className="min-[70rem]:hidden"> · {product.brand} · {product.category}</span>
                            </span>
                            {product.isFeatured ? <Badge variant="premium" className="shrink-0 py-0 leading-[0.875rem] whitespace-nowrap lg:[@media(min-height:800px)]:py-0.5 lg:[@media(min-height:800px)]:leading-4">En inicio</Badge> : null}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden wrap-anywhere min-[70rem]:table-cell">{product.brand}</TableCell>
                    <TableCell className="hidden wrap-anywhere min-[70rem]:table-cell">{product.category}</TableCell>
                    <TableCell><AdminProductPrice product={product} /></TableCell>
                    <TableCell>
                      <ProductStockLink product={product} />
                    </TableCell>
                    <TableCell>
                      <Badge variant={product.isActive ? "success" : "muted"}>
                        {product.isActive ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1 [&_a]:size-8 [&_button]:size-8 pointer-coarse:[&_a]:size-10 pointer-coarse:[&_button]:size-10">
                        <Button
                          asChild
                          size="icon"
                          variant="ghost"
                          aria-label={`Editar ${product.name}`}
                          title={`Editar ${product.name}`}
                        >
                          <Link href={`/admin/productos/${product.id}/editar`}>
                            <Edit aria-hidden="true" />
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={pendingProductIds.includes(product.id)}
                          onClick={() => toggleActive(product)}
                          aria-label={`${product.isActive ? "Desactivar" : "Activar"} ${product.name}`}
                          title={`${product.isActive ? "Desactivar" : "Activar"} ${product.name}`}
                        >
                          <Power aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant={product.isActive ? "ghost" : "destructive"}
                          disabled={pendingProductIds.includes(product.id) || product.isActive}
                          onClick={() => {
                            setDeleteResult(null);
                            setProductToDelete(product);
                          }}
                          aria-label={`Eliminar definitivamente ${product.name}`}
                          title={
                            product.isActive
                              ? `Desactiva ${product.name} antes de eliminarlo`
                              : `Eliminar definitivamente ${product.name}`
                          }
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <AdminPagination
            label="productos"
            {...pagination}
            onPageChange={setPage}
            className="rounded-lg border bg-white py-1 shadow-sm md:rounded-none md:border-x-0 md:border-b-0 md:shadow-none lg:[@media(min-height:800px)]:py-1.5"
          />

          <div className="grid gap-2.5 md:hidden">
            {pagination.items.map((product) => (
              <div key={product.id} className="rounded-lg border border-border bg-white p-3 shadow-sm">
                <div className="flex gap-3">
                  <div className="relative size-12 shrink-0 overflow-hidden rounded-md bg-secondary">
                    <Image
                      src={product.mainImage}
                      alt={product.imageAlt}
                      fill
                      sizes="48px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="line-clamp-2 font-semibold text-dark-blue">{product.name}</p>
                      {product.isFeatured ? <Badge variant="premium">En inicio</Badge> : null}
                    </div>
                    <p className="mt-0.5 text-xs wrap-anywhere text-muted-foreground">{product.sku}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{product.brand}</p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">Categoría</p>
                    <p className="font-medium">{product.category}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Precio</p>
                    <AdminProductPrice product={product} />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Stock</p>
                    <ProductStockLink product={product} />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Estado</p>
                    <Badge variant={product.isActive ? "success" : "muted"}>
                      {product.isActive ? "Activo" : "Inactivo"}
                    </Badge>
                  </div>
                </div>

                <div className="mt-2 flex justify-end gap-1">
                  <Button
                    asChild
                    size="icon"
                    variant="ghost"
                    aria-label={`Editar ${product.name}`}
                    title={`Editar ${product.name}`}
                  >
                    <Link href={`/admin/productos/${product.id}/editar`}>
                      <Edit aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={pendingProductIds.includes(product.id)}
                    onClick={() => toggleActive(product)}
                    aria-label={`${product.isActive ? "Desactivar" : "Activar"} ${product.name}`}
                    title={`${product.isActive ? "Desactivar" : "Activar"} ${product.name}`}
                  >
                    <Power aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant={product.isActive ? "ghost" : "destructive"}
                    disabled={pendingProductIds.includes(product.id) || product.isActive}
                    onClick={() => setProductToDelete(product)}
                    aria-label={`Eliminar definitivamente ${product.name}`}
                    title={
                      product.isActive
                        ? `Desactiva ${product.name} antes de eliminarlo`
                        : `Eliminar definitivamente ${product.name}`
                    }
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-border bg-white p-5 text-center text-sm text-muted-foreground">No hay productos que coincidan con los filtros.</p>
      )}

      {productToDelete ? (
        <DeleteProductDialog
          key={productToDelete.id}
          product={productToDelete}
          pending={pendingProductIds.includes(productToDelete.id)}
          result={deleteResult}
          onOpenChange={(open) => {
            if (!open) setProductToDelete(null);
          }}
          onConfirm={permanentlyDeleteProduct}
        />
      ) : null}
    </div>
  );
}
