"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import Image from "@/components/shared/imagen-optimizada";
import { ArrowDown, ArrowUp, ChevronDown, ImagePlus, LoaderCircle, Plus, Save, Search, Star, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type Control, type UseFormRegister } from "react-hook-form";
import { toast } from "sonner";
import {
  deleteProductImage,
  saveProduct,
  setMainImage,
  type ProductActionState,
} from "@/app/admin/productos/acciones";
import type { CatalogAttribute, CatalogNode, Product, ProductCategory, ProductVariant } from "@/types/producto";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { validateColorImageSelection } from "@/lib/imagenes-producto";
import {
  MAX_PRODUCT_IMAGES,
  MAX_PRODUCT_IMAGE_FILES,
  validateProductImageCount,
  validateProductImageFiles,
} from "@/lib/seguridad-imagenes";
import {
  DEFAULT_CURRICAN_BASE_OPTION_NAME,
  getAutomaticVariantSummary,
  isLureAccessoryPath,
  MAX_PRODUCT_BASE_OPTION_NAME_LENGTH,
  SIZE_VARIANT_ATTRIBUTE_KEY,
  SIZE_VARIANT_MODE_VALUE,
  VARIANT_MODE_ATTRIBUTE_KEY,
} from "@/lib/opciones-producto";
import { cn, formatCurrency, slugify } from "@/lib/utilidades";
import { getProductFormCatalog } from "@/lib/estructura-catalogo";
import { HOME_PRODUCT_LIMIT } from "@/lib/productos-portada";

const initialProductActionState: ProductActionState = {
  status: "idle",
  message: "",
};

const creationSections = [
  { section: "information", label: "Información", error: "Completa los datos marcados." },
  { section: "variants", label: "Opciones", error: "Revisa el precio, el stock o las opciones marcadas." },
  { section: "images", label: "Imágenes", error: "Agrega al menos una foto y revisa sus asignaciones de color si se indican." },
] as const;

type CreationSection = (typeof creationSections)[number]["section"];
type ProductSection = CreationSection | "history";
type CreationIssue = { section: CreationSection; fieldId: string; variantId?: string };
type ProductFormControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function isProductFormControl(element: Element): element is ProductFormControl {
  return element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement;
}

function invalidControlProps(invalid: boolean) {
  return invalid ? { "aria-invalid": true, style: { borderColor: "var(--destructive)" } } : {};
}

type ProductFormValues = {
  name: string;
  slug: string;
  sku: string;
  brand: string;
  catalogNodeId: string;
  price: number;
  offerPrice?: number;
  baseOptionName: string;
  stock: number;
  description: string;
  features: string;
  youtubeVideoId?: string;
  isActive: boolean;
  isFeatured: boolean;
};

function comparableDraftValue(value: ProductFormValues[keyof ProductFormValues]) {
  if (typeof value === "string") return value.trim() || undefined;
  // Un campo numérico vacío puede llegar como NaN después de registrarse.
  if (typeof value === "number" && !Number.isFinite(value)) return undefined;
  return value;
}

function draftAttributeKey(values: Record<string, string>) {
  return JSON.stringify(Object.keys(values).sort().flatMap((key) => {
    const value = values[key].trim();
    return value ? [[key, value]] : [];
  }));
}

type SelectedImagePreview = {
  id: string;
  file: File;
  url: string;
  alt: string;
  color: string;
  variantId: string;
};

type ProductVariantMode = "options" | "color" | "size";

interface ProductFormProps {
  mode: "create" | "edit";
  product?: Product;
  variants?: ProductVariant[];
  categories: ProductCategory[];
  catalogNodes: CatalogNode[];
  brands: string[];
  catalogAttributes: CatalogAttribute[];
  initialAttributes?: Record<string, string>;
  stockHistory?: React.ReactNode;
}

function findPathByNodeId(nodes: CatalogNode[], nodeId: string): string[] | null {
  for (const node of nodes) {
    if (node.id === nodeId) return [node.id];
    const childPath = findPathByNodeId(node.children, nodeId);
    if (childPath) return [node.id, ...childPath];
  }

  return null;
}

function findPathBySlugs(nodes: CatalogNode[], slugs: string[]): string[] {
  const path: string[] = [];
  let currentNodes = nodes;

  for (const slug of slugs.filter(Boolean)) {
    const match = currentNodes.find((node) => node.slug === slug);
    if (!match) break;
    path.push(match.id);
    currentNodes = match.children;
  }

  return path;
}

function getInitialCatalogPathIds(
  product: Product | undefined,
  nodes: CatalogNode[],
  categories: ProductCategory[],
) {
  const productNodeId = product?.catalogNodeId;
  if (productNodeId) {
    const path = findPathByNodeId(nodes, productNodeId);
    if (path) return path;
  }

  const productPathSlugs = product?.catalogPath.map((item) => item.slug) ?? [];
  const pathFromCatalog = findPathBySlugs(nodes, productPathSlugs);
  if (pathFromCatalog.length) return pathFromCatalog;

  const legacyPath = findPathBySlugs(nodes, [
    product?.categorySlug ?? categories[0]?.slug ?? "",
    product?.subcategorySlug ?? categories[0]?.subcategories[0]?.slug ?? "",
  ]);

  return legacyPath.length ? legacyPath : nodes[0] ? [nodes[0].id] : [];
}

function getCatalogPathByIds(nodes: CatalogNode[], ids: string[]) {
  const path: CatalogNode[] = [];
  let currentNodes = nodes;

  for (const id of ids) {
    const match = currentNodes.find((node) => node.id === id);
    if (!match) break;
    path.push(match);
    currentNodes = match.children;
  }

  return path;
}

function getOptionsForLevel(nodes: CatalogNode[], selectedPathIds: string[], level: number) {
  if (level === 0) return nodes;

  const parentPath = getCatalogPathByIds(nodes, selectedPathIds.slice(0, level));
  return parentPath.at(-1)?.children ?? [];
}

function getInitialVariantMode(variants: ProductVariant[]): ProductVariantMode {
  if (variants.some((variant) => Boolean(variant.attributes.color?.trim()))) {
    return "color";
  }
  if (
    variants.some(
      (variant) =>
        variant.attributes[VARIANT_MODE_ATTRIBUTE_KEY] === SIZE_VARIANT_MODE_VALUE,
    )
  ) {
    return "size";
  }
  return "options";
}

// Formulario principal para crear o editar productos del catalogo.
export function ProductForm({
  mode,
  product,
  variants = [],
  categories,
  catalogNodes: sourceCatalogNodes,
  brands,
  catalogAttributes,
  initialAttributes,
  stockHistory,
}: ProductFormProps) {
  const isCreating = mode === "create";
  const router = useRouter();
  const catalogNodes = useMemo(() => getProductFormCatalog(sourceCatalogNodes), [sourceCatalogNodes]);
  const [actionState, formAction, isSaving] = useActionState(saveProduct, initialProductActionState);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const imageEditorRef = useRef<HTMLDivElement>(null);
  const formErrorRef = useRef<HTMLDivElement>(null);
  const selectedImagePreviewsRef = useRef<SelectedImagePreview[]>([]);
  const isSubmittingFormRef = useRef(false);
  const initialCatalogPathIds = isCreating ? [] : getInitialCatalogPathIds(product, catalogNodes, categories);
  const [initialCatalogPathKey] = useState(() => JSON.stringify(initialCatalogPathIds));
  const [initialVariantsKey] = useState(() => JSON.stringify(variants));
  const [initialVariantIds] = useState(() => variants.map((variant) => variant.id));
  const [stockBaseline] = useState(() => product ? JSON.stringify({
    stock: product.stock,
    variants: variants.map(({ id, stock, isActive }) => ({ id, stock, isActive })),
  }) : "");
  const [initialVariantMode] = useState(() => getInitialVariantMode(variants));
  const [initialAttributeValuesKey] = useState(() =>
    draftAttributeKey(initialAttributes ?? product?.attributes ?? {}),
  );
  const [selectedCatalogPathIds, setSelectedCatalogPathIds] = useState(initialCatalogPathIds);
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const [selectedImagePreviews, setSelectedImagePreviews] = useState<SelectedImagePreview[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [mainSelectedImageId, setMainSelectedImageId] = useState<string | null>(null);
  const [pendingExistingImageId, setPendingExistingImageId] = useState<string | null>(null);
  const [productVariants, setProductVariants] = useState<ProductVariant[]>(variants);
  const [section, setSection] = useState<ProductSection>("information");
  const [variantSearch, setVariantSearch] = useState("");
  const [expandedVariantId, setExpandedVariantId] = useState<string | null>(null);
  const [validationMessage, setValidationMessage] = useState("");
  const [creationIssues, setCreationIssues] = useState<CreationIssue[]>([]);
  const invalidFieldRef = useRef(false);
  const [existingImageVariants, setExistingImageVariants] = useState<Record<string, string>>({});
  const [variantMode, setVariantMode] = useState<ProductVariantMode>(initialVariantMode);
  const hasProductVariants = productVariants.length > 0;
  const [attributeValues, setAttributeValues] = useState<Record<string, string>>(
    initialAttributes ?? product?.attributes ?? {},
  );
  const [initialFormValues] = useState<Partial<ProductFormValues>>(() => ({
    name: product?.name ?? "",
    slug: product?.slug ?? "",
    sku: product?.sku ?? "",
    brand: product?.brand ?? brands[0] ?? "",
    catalogNodeId: initialCatalogPathIds.at(-1) ?? "",
    price: product?.price ?? (isCreating ? undefined : 0),
    offerPrice: variants.length ? undefined : product?.offerPrice,
    baseOptionName:
      product?.baseOptionName ?? DEFAULT_CURRICAN_BASE_OPTION_NAME,
    stock: product?.stock ?? (isCreating ? undefined : 0),
    description: product?.description ?? "",
    features: product?.features.join("\n") ?? "",
    youtubeVideoId: product?.youtubeVideoId ?? "",
    isActive: product?.isActive ?? true,
    isFeatured: product?.isFeatured ?? false,
  }));
  const {
    register,
    control,
    setValue,
    formState: { errors },
  } = useForm<ProductFormValues>({
    defaultValues: initialFormValues,
  });
  const hasEditedFields = useWatch({
    control,
    compute: (values) => (Object.keys(initialFormValues) as (keyof ProductFormValues)[]).some((key) =>
      key !== "slug" && key !== "catalogNodeId" &&
      comparableDraftValue(values[key]) !== comparableDraftValue(initialFormValues[key]),
    ),
  });

  const name = useWatch({ control, name: "name" });
  const sku = useWatch({ control, name: "sku" });
  const brand = useWatch({ control, name: "brand" });
  const price = useWatch({ control, name: "price" });
  const baseOptionName = useWatch({ control, name: "baseOptionName" });
  const stock = useWatch({ control, name: "stock" });
  const isActive = useWatch({ control, name: "isActive" });
  const isFeatured = useWatch({ control, name: "isFeatured" });
  const selectedCatalogPath = getCatalogPathByIds(catalogNodes, selectedCatalogPathIds);
  const selectedCatalogNodeId = selectedCatalogPathIds.at(-1) ?? "";
  const categorySlug = selectedCatalogPath[0]?.slug ?? product?.categorySlug ?? categories[0]?.slug ?? "";
  const isCurrican = selectedCatalogPath.some((node) => node.slug === "curricanes");
  const isLureAccessory = isLureAccessoryPath(selectedCatalogPath);
  const displayedBaseOptionName =
    baseOptionName?.trim() || DEFAULT_CURRICAN_BASE_OPTION_NAME;
  const usesColorVariants = variantMode === "color" && !isCurrican;
  const singleImagePerColor = usesColorVariants && categorySlug === "senuelos";
  const usesSizeVariants = variantMode === "size" && !isCurrican;
  const usesCalculatedVariants = usesColorVariants || usesSizeVariants;
  const variantQuery = variantSearch.trim().toLocaleLowerCase("es");
  const matchingVariantIds = new Set(productVariants.filter((variant) =>
    `${variant.name} ${variant.sku}`.toLocaleLowerCase("es").includes(variantQuery),
  ).map((variant) => variant.id));
  const curricanOptions = isCurrican && productVariants.length > 0;
  const imageCount = (product?.images.length ?? 0) + selectedImagePreviews.length;
  const subcategorySlug = selectedCatalogPath[1]?.slug ?? product?.subcategorySlug ?? "";
  const categoryAttributes = useMemo(
    () =>
      catalogAttributes.filter(
        (attribute) => attribute.catalogNodeId === selectedCatalogPath[0]?.id,
      ),
    [catalogAttributes, selectedCatalogPath],
  );
  const serializedAttributes = useMemo(
    () => {
      if (isLureAccessory) return "[]";

      return JSON.stringify(
        categoryAttributes.flatMap((attribute) => {
          const value = attributeValues[attribute.key]?.trim() ?? "";
          return value ? [{ attributeId: attribute.id, value }] : [];
        }),
      );
    },
    [attributeValues, categoryAttributes, isLureAccessory],
  );
  const automaticVariantSummary = useMemo(
    () => getAutomaticVariantSummary(productVariants),
    [productVariants],
  );
  const displayedPrice = usesCalculatedVariants
    ? (hasProductVariants ? automaticVariantSummary.price : Number.NaN)
    : price;
  const displayedStock = usesCalculatedVariants
    ? (hasProductVariants ? automaticVariantSummary.stock : Number.NaN)
    : stock;
  const invalidFields = new Set(creationIssues.map((issue) => issue.fieldId));
  const invalidFieldProps = (id: string) => invalidControlProps(invalidFields.has(id));
  const invalidVariants = new Set(creationIssues.map((issue) => issue.variantId));
  const pendingSections = new Set(creationIssues.map((issue) => issue.section));
  const hasUnsavedChanges =
    hasEditedFields ||
    Boolean(product?.images.some((image) =>
      (existingImageVariants[image.id] ?? image.variantId ?? "") !== (image.variantId ?? ""),
    )) ||
    JSON.stringify(selectedCatalogPathIds) !== initialCatalogPathKey ||
    JSON.stringify(productVariants) !== initialVariantsKey ||
    variantMode !== initialVariantMode ||
    draftAttributeKey(attributeValues) !== initialAttributeValuesKey ||
    selectedImagePreviews.length > 0;

  useEffect(() => {
    if (mode === "create") {
      setValue("slug", slugify(name), { shouldValidate: true });
    }
  }, [mode, name, setValue]);

  useEffect(() => {
    selectedImagePreviewsRef.current = selectedImagePreviews;
  }, [selectedImagePreviews]);

  useEffect(() => {
    const warningMessage =
      "Tienes cambios sin guardar. Si sales ahora, se perderán. Presiona Cancelar para volver y guardarlos, o Aceptar para salir.";

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges || isSubmittingFormRef.current) return;

      event.preventDefault();
      event.returnValue = "";
    };

    const handleDocumentClick = (event: MouseEvent) => {
      if (
        !hasUnsavedChanges ||
        isSubmittingFormRef.current ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (
        !anchor ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      ) {
        return;
      }

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;

      const destination = new URL(anchor.href, window.location.href);
      if (destination.href === window.location.href) return;

      event.preventDefault();
      if (!window.confirm(warningMessage)) return;

      isSubmittingFormRef.current = true;
      if (destination.origin === window.location.origin) {
        router.push(`${destination.pathname}${destination.search}${destination.hash}`);
        return;
      }

      window.location.assign(destination.href);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleDocumentClick, true);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [hasUnsavedChanges, router]);

  useEffect(() => {
    return () => {
      selectedImagePreviewsRef.current.forEach((image) => URL.revokeObjectURL(image.url));
    };
  }, []);

  const syncImageInputFiles = (images: SelectedImagePreview[]) => {
    if (!imageInputRef.current) return;

    const dataTransfer = new DataTransfer();
    images.forEach((image) => dataTransfer.items.add(image.file));
    imageInputRef.current.files = dataTransfer.files;
  };

  useEffect(() => {
    if (actionState.status !== "error") return;

    isSubmittingFormRef.current = false;
    formErrorRef.current?.focus({ preventScroll: true });
    formErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [actionState]);

  const updateSelectedImages = async (files: FileList | null) => {
    const imageFiles = Array.from(files ?? []);
    if (!imageFiles.length) return;

    const currentImages = selectedImagePreviewsRef.current;
    const nextFiles = [...currentImages.map((image) => image.file), ...imageFiles];

    try {
      await validateProductImageFiles(nextFiles);

      validateProductImageCount(product?.images.length ?? 0, nextFiles.length);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "No se pudieron validar las imágenes.";
      setImageError(message);
      syncImageInputFiles(currentImages);
      return;
    }

    const defaultColorVariant = usesColorVariants && productVariants.length === 1 ? productVariants[0] : undefined;
    const previews = imageFiles.map((file, index) => ({
      id: `${file.name}-${file.lastModified}-${Date.now()}-${index}`,
      file,
      url: URL.createObjectURL(file),
      alt: file.name.replace(/\.[^/.]+$/, ""),
      color: defaultColorVariant?.attributes.color ?? defaultColorVariant?.name ?? "",
      variantId: defaultColorVariant?.id ?? "",
    }));
    const nextImages = [...currentImages, ...previews];

    selectedImagePreviewsRef.current = nextImages;
    setSelectedImagePreviews(nextImages);
    syncImageInputFiles(nextImages);
    setImageError(null);
    clearCreationField("product-image-upload");

    if (!mainSelectedImageId && !product?.images.length && nextImages.length) {
      setMainSelectedImageId(nextImages[0].id);
    }
  };

  const removeSelectedImage = (id: string) => {
    clearCreationField(`new-image-color-${id}`);
    setSelectedImagePreviews((current) => {
      const imageToRemove = current.find((image) => image.id === id);
      const nextImages = current.filter((image) => image.id !== id);

      if (imageToRemove) URL.revokeObjectURL(imageToRemove.url);

      if (mainSelectedImageId === id) {
        setMainSelectedImageId(product?.images.length ? null : (nextImages[0]?.id ?? null));
      }

      selectedImagePreviewsRef.current = nextImages;
      syncImageInputFiles(nextImages);
      setImageError(null);
      return nextImages;
    });
  };

  const mainSelectedImageIndex = selectedImagePreviews.findIndex(
    (image) => image.id === mainSelectedImageId,
  );

  const runExistingImageAction = async (
    imageId: string,
    action: (productId: string, selectedImageId: string) => Promise<void>,
    successMessage: string,
  ) => {
    if (!product) return;

    setPendingExistingImageId(imageId);

    try {
      await action(product.id, imageId);
      router.refresh();
      toast.success(successMessage);
    } catch {
      toast.error("No pudimos actualizar la imagen. Intenta nuevamente.");
    } finally {
      setPendingExistingImageId(null);
    }
  };

  const saveExistingImageVariant = (imageId: string, variantId: string) => {
    setExistingImageVariants((current) => ({
      ...current,
      [imageId]: variantId === "__none" ? "" : variantId,
    }));
  };

  const changeVariantMode = (nextMode: ProductVariantMode) => {
    setVariantMode(nextMode);
    setCreationIssues((issues) => issues.filter((issue) =>
      issue.section !== "variants" && !issue.fieldId.startsWith("new-image-color-"),
    ));
    setProductVariants((current) =>
      current.map((item) => {
        const attributes = { ...item.attributes };
        let name = item.name;

        delete attributes.color;
        delete attributes[VARIANT_MODE_ATTRIBUTE_KEY];
        delete attributes[SIZE_VARIANT_ATTRIBUTE_KEY];

        if (nextMode === "color") {
          attributes.color = item.attributes.color?.trim() || item.name;
        }
        if (nextMode === "size") {
          const size =
            item.attributes[SIZE_VARIANT_ATTRIBUTE_KEY]?.trim() || item.name;
          attributes[SIZE_VARIANT_ATTRIBUTE_KEY] = size;
          attributes[VARIANT_MODE_ATTRIBUTE_KEY] = SIZE_VARIANT_MODE_VALUE;
          name = size;
        }

        return { ...item, name, attributes };
      }),
    );

    const defaultVariant = productVariants.length === 1 ? productVariants[0] : undefined;
    setSelectedImagePreviews((current) =>
      current.map((image) => ({
        ...image,
        color:
          nextMode === "color"
            ? image.color ||
              defaultVariant?.attributes.color ||
              defaultVariant?.name ||
              ""
            : "",
        variantId:
          nextMode === "color"
            ? image.variantId || defaultVariant?.id || ""
            : "",
      })),
    );
  };

  function clearCreationField(fieldId: string) {
    setCreationIssues((issues) => issues.some((issue) => issue.fieldId === fieldId)
      ? issues.filter((issue) => issue.fieldId !== fieldId)
      : issues);
  }

  const showValidationError = (target: CreationSection, message: string, field?: HTMLElement | null) => {
    setSection(target);
    setValidationMessage(message);
    const variantId = field?.closest<HTMLElement>("[data-variant-id]")?.dataset.variantId;
    if (variantId) {
      setVariantSearch("");
      setExpandedVariantId(variantId);
    }
    requestAnimationFrame(() => {
      const focusTarget = field ?? document.getElementById(`product-heading-${target}`);
      focusTarget?.focus({ preventScroll: true });
      focusTarget?.scrollIntoView({ block: "center" });
    });
  };

  const collectCreationIssues = (form: HTMLFormElement) => {
    const issues = new Map<string, CreationIssue>();
    for (const control of Array.from(form.elements).filter(isProductFormControl)) {
      if (!control.id || !control.willValidate) continue;
      if (control.validity.valid && (!control.required || control.value.trim())) continue;

      const target = control.closest<HTMLElement>("[data-product-section]")?.dataset.productSection;
      const step = creationSections.find((item) => item.section === target);
      if (!step) continue;

      issues.set(control.id, {
        section: step.section,
        fieldId: control.id,
        variantId: control.closest<HTMLElement>("[data-variant-id]")?.dataset.variantId,
      });
    }

    if (!slugify(name)) issues.set("name", { section: "information", fieldId: "name" });
    if (!brand) issues.set("brand", { section: "information", fieldId: "brand" });
    if (!selectedCatalogPath.length) issues.set("catalog-level-0", { section: "information", fieldId: "catalog-level-0" });
    if (usesCalculatedVariants && !hasProductVariants) {
      issues.set("add-product-variant", { section: "variants", fieldId: "add-product-variant" });
    }
    if (!imageCount) issues.set("product-image-upload", { section: "images", fieldId: "product-image-upload" });
    if (singleImagePerColor) {
      for (const image of selectedImagePreviews) {
        if (image.variantId) continue;
        const fieldId = `new-image-color-${image.id}`;
        issues.set(fieldId, { section: "images", fieldId });
      }
    }

    return [...issues.values()];
  };

  const pricingFields = (
    <>
      {isCurrican ? (
        <Field
          id="baseOptionName"
          label="Nombre de la primera opción o configuración base"
          error={errors.baseOptionName?.message}
          className="sm:col-span-2"
        >
          <Input
            id="baseOptionName"
            {...invalidFieldProps("baseOptionName")}
            {...register("baseOptionName", {
              validate: (value) =>
                value.trim().length > 0 ||
                "Completa el nombre de la opción base.",
            })}
            name="baseOptionName"
            maxLength={MAX_PRODUCT_BASE_OPTION_NAME_LENGTH}
            placeholder="Ejemplo: Señuelo con cabeza y dos faldas, sin aparejos"
            required
          />
          <p className="text-xs text-muted-foreground">
            Este texto será la primera opción que verá el cliente antes de
            las configuraciones con adicionales.
          </p>
        </Field>
      ) : null}
      <Field
        id="price"
        label={
          usesCalculatedVariants
            ? "Precio mínimo calculado"
            : isCurrican
              ? `Precio base de “${displayedBaseOptionName}”`
              : "Precio"
        }
        error={errors.price?.message}
      >
        <Input
          id="price"
          {...invalidFieldProps("price")}
          type="number"
          min="0"
          step="0.01"
          {...register("price", { valueAsNumber: true })}
          name="price"
          value={Number.isFinite(displayedPrice) ? displayedPrice : ""}
          readOnly={usesCalculatedVariants}
          disabled={usesCalculatedVariants}
          required
        />
        {usesCalculatedVariants ? (
          <p className="text-xs text-muted-foreground">
            Campo bloqueado: se toma automáticamente el menor precio de las{" "}
            {usesSizeVariants ? "medidas" : "variantes de color"} activas.
          </p>
        ) : null}
      </Field>
      <Field
        id="offerPrice"
        label={
          usesCalculatedVariants
            ? "Ofertas administradas por variante"
            : isCurrican
              ? `Oferta de “${displayedBaseOptionName}” (opcional)`
              : "Precio de oferta (opcional)"
        }
        error={errors.offerPrice?.message}
      >
        <Input
          id="offerPrice"
          {...invalidFieldProps("offerPrice")}
          type="number"
          min="0.01"
          max={price > 0.01 ? price - 0.01 : 0}
          step="0.01"
          disabled={
            usesCalculatedVariants ||
            (productVariants.length > 0 && !isCurrican)
          }
          {...register("offerPrice", {
            setValueAs: (value) => (value === "" ? undefined : Number(value)),
            validate: (value) =>
              value === undefined ||
              (Number.isFinite(value) && value > 0 && value < price) ||
              "Debe ser mayor que cero y menor que el precio normal.",
          })}
          name="offerPrice"
        />
        {usesCalculatedVariants ? (
          <p className="text-xs text-muted-foreground">
            Campo bloqueado: si corresponde, configura la oferta dentro de
            cada {usesSizeVariants ? "tamaño" : "color"}.
          </p>
        ) : curricanOptions ? (
          <p className="text-xs text-muted-foreground">
            La oferta se aplica al precio base. Los adicionales de cada configuración se suman sin descuento.
          </p>
        ) : productVariants.length ? (
          <p className="text-xs text-muted-foreground">
            Las ofertas se configuran individualmente en cada opción.
          </p>
        ) : null}
      </Field>
      <Field
        id="stock"
        label={
          usesCalculatedVariants
            ? "Stock total calculado"
            : isCurrican
              ? `Stock de “${displayedBaseOptionName}”`
              : "Stock"
        }
        error={errors.stock?.message}
      >
        <Input
          id="stock"
          {...invalidFieldProps("stock")}
          type="number"
          min="0"
          {...register("stock", { valueAsNumber: true })}
          name="stock"
          value={Number.isFinite(displayedStock) ? displayedStock : ""}
          readOnly={usesCalculatedVariants}
          disabled={usesCalculatedVariants}
          required
        />
        {usesCalculatedVariants ? (
          <p className="text-xs text-muted-foreground">
            Campo bloqueado: suma automáticamente el inventario de{" "}
            {usesSizeVariants ? "todos los tamaños" : "todos los colores"}{" "}
            activos.
          </p>
        ) : null}
      </Field>
    </>
  );

  const technicalFields = (
    <>
      {categoryAttributes.length && !isLureAccessory ? (
        <div className="sm:col-span-2 rounded-lg border border-primary/20 bg-primary/5 p-4">
          <div className="mb-4">
            <h3 className="font-semibold text-dark-blue">Especificaciones base para filtros</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {curricanOptions
                ? "Completa estos datos una sola vez: serán la ficha técnica y los filtros de todo el curricán."
                : usesColorVariants
                  ? "Completa estos datos una sola vez: técnica, medidas y ficha técnica se comparten entre todos los colores."
                : usesSizeVariants
                  ? "Completa estos datos una sola vez: la ficha técnica se comparte entre todos los tamaños. La medida vendible se configura abajo."
                : hasProductVariants
                ? "Este producto usa opciones. Sus especificaciones, selectores y filtros se toman de cada opción más abajo."
                : "Completa los datos técnicos del modelo general para los filtros de esta categoría."}
            </p>
          </div>
          <fieldset
            disabled={
              hasProductVariants &&
              !isCurrican &&
              !usesCalculatedVariants
            }
            className="grid gap-4 disabled:cursor-not-allowed disabled:opacity-50 sm:grid-cols-2"
          >
            {categoryAttributes.map((attribute) => {
              const inputId = `attribute-${attribute.id}`;
              const value = attributeValues[attribute.key] ?? "";
              const dataListId = attribute.options.length
                ? `attribute-options-${attribute.id}`
                : undefined;

              return (
                <Field
                  key={attribute.id}
                  id={inputId}
                  label={`${attribute.label}${attribute.unit ? ` (${attribute.unit})` : ""}`}
                >
                  <Input
                    id={inputId}
                    {...invalidFieldProps(inputId)}
                    type={attribute.type === "numero" ? "number" : "text"}
                    value={value}
                    list={dataListId}
                    required={
                      attribute.isRequired &&
                      (!hasProductVariants ||
                        isCurrican ||
                        usesCalculatedVariants)
                    }
                    onChange={(event) =>
                      setAttributeValues((current) => ({
                        ...current,
                        [attribute.key]: event.target.value,
                      }))
                    }
                  />
                  {dataListId ? (
                    <datalist id={dataListId}>
                      {attribute.options.map((option) => (
                        <option key={option} value={option} />
                      ))}
                    </datalist>
                  ) : null}
                </Field>
              );
            })}
          </fieldset>
        </div>
      ) : null}
    </>
  );

  return (
    <form
      autoComplete="off"
      noValidate={isCreating}
      onChangeCapture={(event) => {
        if (!invalidFields.size || !(event.target instanceof Element) || !isProductFormControl(event.target)) return;
        const field = event.target;
        if (field.validity.valid && (!field.required || field.value.trim()) && (field.id !== "name" || slugify(field.value))) {
          clearCreationField(field.id);
        }
      }}
      onInvalidCapture={(event) => {
        event.preventDefault();
        if (invalidFieldRef.current) return;
        invalidFieldRef.current = true;
        window.setTimeout(() => { invalidFieldRef.current = false; }, 0);
        const field = event.target as ProductFormControl;
        const panel = field.closest<HTMLElement>("[data-product-section]");
        const target = (panel?.dataset.productSection ?? "information") as CreationSection;
        showValidationError(target, field.validationMessage || "Revisa el campo indicado antes de guardar.", field);
      }}
      onSubmit={(event) => {
        // El envío manual evita que un rechazo de validación reinicie los
        // campos no controlados. El estado y los archivos permanecen intactos.
        event.preventDefault();
        setValidationMessage("");
        if (isSubmittingFormRef.current || isSaving) return;
        if (isCreating) {
          const issues = collectCreationIssues(event.currentTarget);
          setCreationIssues(issues);
          if (issues.length) return;
        }
        try {
          validateProductImageCount(product?.images.length ?? 0, selectedImagePreviews.length);
          if (singleImagePerColor) {
            const saved = (product?.images ?? []).map((image) => {
              const variantId = existingImageVariants[image.id] ?? image.variantId;
              const variant = productVariants.find((item) => item.id === variantId);
              return { id: image.id, variantId, color: variantId ? variant?.attributes.color || variant?.name || image.color : undefined };
            });
            validateColorImageSelection(saved, selectedImagePreviews);
            for (const image of saved) {
              if (image.variantId && existingImageVariants[image.id] !== undefined) {
                validateColorImageSelection(saved.filter((other) => other.id !== image.id), [image]);
              }
            }
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "Revisa las fotos y los colores seleccionados.";
          setImageError(message);
          if (isCreating) {
            setCreationIssues([{ section: "images", fieldId: "product-image-upload" }]);
          } else {
            setSection("images");
            toast.error(message);
            requestAnimationFrame(() => imageEditorRef.current?.scrollIntoView({ block: "start" }));
          }
          return;
        }
        const formData = new FormData(event.currentTarget);
        isSubmittingFormRef.current = true;
        startTransition(() => formAction(formData));
      }}
      aria-busy={isSaving}
      className="w-full min-w-0 space-y-4"
    >
      <div className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-2 shadow-sm",
        isCreating ? "bg-white" : "sticky top-16 z-20 bg-white/95 backdrop-blur lg:top-3",
      )}>
        {isCreating ? <>
          <ProductCreationNavigation section={section} onSelect={setSection} pending={isSaving} pendingSections={pendingSections} />
          <ProductSubmitButton mode={actionState.productId ? "edit" : "create"} pending={isSaving} />
        </> : <>
        <div className="flex min-w-0 flex-wrap gap-1" role="tablist" aria-label="Secciones del producto">
          {[
            ["information", "Información"],
            ["variants", `${usesColorVariants ? "Colores" : usesSizeVariants ? "Tamaños" : "Opciones"} (${productVariants.length})`],
            ["images", `Imágenes (${imageCount})`],
            ...(stockHistory ? [["history", "Historial de stock"]] : []),
          ].map(([value, label], index, tabs) => (
            <Button key={value} id={`product-tab-${value}`} type="button" role="tab"
              aria-selected={section === value} aria-controls={`product-panel-${value}`}
              tabIndex={section === value ? 0 : -1} size="sm"
              variant={section === value ? "secondary" : "ghost"}
              onClick={() => setSection(value as ProductSection)}
              onKeyDown={(event) => {
                if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
                event.preventDefault();
                const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
                  : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
                setSection(tabs[next][0] as ProductSection);
                document.getElementById(`product-tab-${tabs[next][0]}`)?.focus();
              }}>
              {label}
            </Button>
          ))}
        </div>
        <ProductSubmitButton mode="edit" pending={isSaving} />
        </>}
      </div>
      {validationMessage ? <p role="alert" className="rounded-lg border border-destructive/30 bg-white p-3 text-sm text-destructive">{validationMessage}</p> : null}
      {isCreating && pendingSections.size ? (
        <ul role="alert" className="flex flex-wrap gap-x-5 gap-y-1.5 rounded-lg border border-destructive/30 bg-white px-3 py-2 text-sm text-destructive">
          {creationSections.filter((item) => pendingSections.has(item.section)).map((item) => (
            <li key={item.section}>
              <strong>{item.label}</strong>{" · "}{item.section === "images" && !imageCount ? "Agrega al menos una foto." : item.error}
            </li>
          ))}
        </ul>
      ) : null}
      <input type="hidden" name="productId" value={product?.id ?? actionState.productId ?? ""} />
      <input type="hidden" name="slug" value={product?.slug ?? slugify(name)} />
      <input type="hidden" name="brand" value={brand} />
      <input type="hidden" name="categorySlug" value={categorySlug} />
      <input type="hidden" name="subcategorySlug" value={subcategorySlug} />
      <input type="hidden" name="curricanConfiguration" value={isCurrican ? "true" : ""} />
      <input
        type="hidden"
        name="variantMode"
        value={isCurrican ? "options" : variantMode}
      />
      <input type="hidden" name="catalogNodeId" value={selectedCatalogNodeId} />
      <input type="hidden" name="isActive" value={isActive ? "on" : ""} />
      <input type="hidden" name="isFeatured" value={isFeatured ? "on" : ""} />
      <input
        type="hidden"
        name="mainImageIndex"
        value={mainSelectedImageIndex >= 0 ? String(mainSelectedImageIndex) : ""}
      />
      <input type="hidden" name="variants" value={JSON.stringify(productVariants)} />
      <input type="hidden" name="stockBaseline" value={stockBaseline} />
      <input type="hidden" name="removedVariantIds" value={JSON.stringify(initialVariantIds.filter((id) => !productVariants.some((variant) => variant.id === id)))} />
      <input type="hidden" name="attributes" value={serializedAttributes} />
      <input type="hidden" name="newImageColors" value={usesColorVariants ? JSON.stringify(selectedImagePreviews.map((image) => image.color)) : ""} />
      <input type="hidden" name="newImageVariantIds" value={usesColorVariants ? JSON.stringify(selectedImagePreviews.map((image) => image.variantId)) : ""} />
      <input type="hidden" name="existingImageVariants" value={JSON.stringify(
        (product?.images ?? []).flatMap((image) => {
          const variantId = existingImageVariants[image.id];
          return variantId !== undefined && variantId !== (image.variantId ?? "")
            ? [{ imageId: image.id, variantId }]
            : [];
        }),
      )} />

      {actionState.status === "error" ? (
        <div
          ref={formErrorRef}
          role="alert"
          aria-live="assertive"
          tabIndex={-1}
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive outline-none xl:col-span-2"
        >
          <div className="flex items-start gap-3">
            <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {actionState.productId && !product
                  ? "El producto se creó, pero falta completar el guardado"
                  : "No se completó el guardado"}
              </p>
              <p className="mt-1 leading-6">{actionState.message}</p>
              <p className="mt-2">Tus datos e imágenes seleccionadas se conservan. Corrige el campo indicado y vuelve a guardar.</p>
              {actionState.productId && !product ? (
                <p className="mt-2">Corrige el error y vuelve a guardar. Se completará este mismo producto sin crear otro.</p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <div className="min-w-0 space-y-4">
        <Card hidden={section !== "information"} data-product-section="information" id="product-panel-information" role={isCreating ? "region" : "tabpanel"} aria-labelledby={isCreating ? "product-heading-information" : "product-tab-information"}>
          <CardHeader>
            <CardTitle id="product-heading-information" tabIndex={isCreating ? -1 : undefined} className="outline-none">Información del producto</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field id="name" label="Nombre" error={errors.name?.message}>
              <Input id="name" {...register("name")} name="name" required {...invalidFieldProps("name")} />
            </Field>
            <Field id="slug" label="Slug automático" error={errors.slug?.message}>
              <Input id="slug" value={product?.slug ?? slugify(name)} readOnly disabled />
            </Field>
            <Field
              id="sku"
              label={
                usesCalculatedVariants ? "SKU del producto o familia" : "SKU"
              }
              error={errors.sku?.message}
            >
              <Input id="sku" {...register("sku")} name="sku" required {...invalidFieldProps("sku")} />
            </Field>
            <Field id="brand" label="Marca" error={errors.brand?.message}>
              <Select
                value={brand}
                onValueChange={(value) => {
                  setValue("brand", value, { shouldDirty: true, shouldValidate: true });
                  clearCreationField("brand");
                }}
              >
                <SelectTrigger id="brand" {...invalidFieldProps("brand")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {brands.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <fieldset className="min-w-0 sm:col-span-2">
              <legend className="mb-2 text-sm font-semibold text-dark-blue">Ubicación en el catálogo</legend>
              <CatalogPathSelector
                nodes={catalogNodes}
                selectedPathIds={selectedCatalogPathIds}
                invalidCategory={invalidFields.has("catalog-level-0")}
                onChange={(pathIds) => {
                  setSelectedCatalogPathIds(pathIds);
                  setCreationIssues((issues) => issues.filter((issue) =>
                    issue.fieldId !== "catalog-level-0" && !issue.fieldId.startsWith("attribute-"),
                  ));
                  setValue("catalogNodeId", pathIds.at(-1) ?? "", {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                }}
              />
            </fieldset>
            {!isCreating ? pricingFields : null}
            <Field id="youtubeVideoId" label="Link o ID de YouTube" error={errors.youtubeVideoId?.message}>
              <Input
                id="youtubeVideoId"
                placeholder="Ejemplo: aqz-KE-bpKQ"
                {...register("youtubeVideoId")}
                name="youtubeVideoId"
              />
            </Field>
            <Field id="description" label="Descripción comercial" error={errors.description?.message} className="sm:col-span-2">
              <div className="space-y-2">
                <ProductTextArea name="description" control={control} register={register} required invalid={invalidFields.has("description")} />
                <p className="text-xs text-muted-foreground">
                  Usa este espacio para el texto oficial de la marca, beneficios y contenido editorial del producto.
                </p>
              </div>
            </Field>
            {!isCreating ? technicalFields : null}
            <Field
              id="features"
              label={
                hasProductVariants
                  ? "Construcción y materiales (una por línea)"
                  : "Características (una por línea)"
              }
              error={errors.features?.message}
              className="sm:col-span-2"
            >
              <div className="space-y-2">
                <ProductTextArea name="features" control={control} register={register} />
                <p className="text-xs text-muted-foreground">
                  {hasProductVariants
                    ? "Ejemplo: blank de grafito, mango de EVA, portacarrete o acabado del producto. No repitas medidas de una opción."
                    : "Agrega información útil del modelo: componentes, referencia, materiales o detalles técnicos que no estén en los filtros."}
                </p>
              </div>
            </Field>
          </CardContent>
        </Card>

        <Card hidden={section !== "variants"} data-product-section="variants" id="product-panel-variants" role={isCreating ? "region" : "tabpanel"} aria-labelledby={isCreating ? "product-heading-variants" : "product-tab-variants"}>
          <CardHeader className="flex flex-wrap flex-row items-start justify-between gap-3">
            <div>
              <CardTitle id="product-heading-variants" tabIndex={isCreating ? -1 : undefined} className="outline-none">
                {isCurrican
                  ? "Configuraciones adicionales"
                  : usesColorVariants
                    ? "Colores disponibles"
                    : usesSizeVariants
                      ? "Tamaños disponibles"
                    : "Opciones del producto"}
              </CardTitle>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {isCurrican
                  ? "El señuelo sin aparejo se configura arriba como precio base. Aquí agrega solamente armados o extras, como uno o dos anzuelos o faldas adicionales."
                  : usesColorVariants
                    ? "Cada color tiene identidad propia: SKU, precio, oferta, stock e imágenes. Todos se muestran dentro de este mismo producto."
                    : usesSizeVariants
                      ? "Cada tamaño tiene su propio SKU, precio, oferta y stock. Las imágenes y la ficha comercial pertenecen al producto por color."
                    : isCreating
                      ? "Configura el precio y el stock. Agrega variantes solo si el producto las tiene."
                      : "Úsalas cuando el mismo producto se venda en diferentes medidas, capacidades o configuraciones."}
              </p>
            </div>
            <Button
              id="add-product-variant"
              {...invalidFieldProps("add-product-variant")}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const newVariantId = crypto.randomUUID();
                setExpandedVariantId(newVariantId);
                setVariantSearch("");
                clearCreationField("add-product-variant");
                if (!productVariants.length && !isCurrican) setValue("offerPrice", undefined);
                setProductVariants((current) => [
                  ...current,
                  {
                    id: newVariantId,
                    productId: product?.id ?? "",
                    name: "",
                    description: "",
                    attributes: usesColorVariants
                      ? { color: "" }
                      : usesSizeVariants
                        ? {
                            [SIZE_VARIANT_ATTRIBUTE_KEY]: "",
                            [VARIANT_MODE_ATTRIBUTE_KEY]: SIZE_VARIANT_MODE_VALUE,
                          }
                        : {},
                    sku: "",
                    price: price ?? product?.price ?? (isCreating ? Number.NaN : 0),
                    additionalPrice: 0,
                    offerPrice: undefined,
                    stock: isCreating ? Number.NaN : 0,
                    isActive: true,
                    sortOrder: current.length + 1,
                  },
                ]);
                requestAnimationFrame(() => {
                  const field = document.getElementById(`variant-editor-${newVariantId}`)?.querySelector("input");
                  field?.focus({ preventScroll: true });
                  field?.scrollIntoView({ block: "nearest" });
                });
              }}
            >
              <Plus aria-hidden="true" />
              {isCurrican
                ? "Agregar configuración"
                : usesColorVariants
                  ? "Agregar color"
                  : usesSizeVariants
                    ? "Agregar tamaño"
                    : "Agregar opción"}
            </Button>
          </CardHeader>
          <CardContent>
            {!isCurrican ? (
              <div className="mb-4 grid gap-2.5 md:grid-cols-2" role="group" aria-label="Tipo de variante">
                <div
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-lg border p-3",
                    usesColorVariants
                      ? "border-primary/30 bg-primary/5"
                      : "border-border bg-white",
                  )}
                >
                  <div>
                    <Label
                      htmlFor="color-variants"
                      className="font-bold text-dark-blue"
                    >
                      Variantes por color
                    </Label>
                    <p
                      id="color-variants-help"
                      className="mt-1 text-xs leading-relaxed text-muted-foreground"
                    >
                      {usesSizeVariants
                        ? "Desactiva las variantes por tamaño para habilitar color."
                        : "Cada color puede tener su propio SKU, stock y fotos."}
                    </p>
                  </div>
                  <Switch
                    id="color-variants"
                    checked={usesColorVariants}
                    disabled={usesSizeVariants}
                    onCheckedChange={(checked) =>
                      changeVariantMode(checked ? "color" : "options")
                    }
                    aria-describedby="color-variants-help"
                  />
                </div>

                <div
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-lg border p-3",
                    usesSizeVariants
                      ? "border-primary/30 bg-primary/5"
                      : "border-border bg-white",
                  )}
                >
                  <div>
                    <Label
                      htmlFor="size-variants"
                      className="font-bold text-dark-blue"
                    >
                      Variantes por tamaño
                    </Label>
                    <p
                      id="size-variants-help"
                      className="mt-1 text-xs leading-relaxed text-muted-foreground"
                    >
                      {usesColorVariants
                        ? "Desactiva las variantes por color para habilitar tamaño."
                        : "Cada medida, como 9 o 12 pulgadas, tiene su propio stock."}
                    </p>
                  </div>
                  <Switch
                    id="size-variants"
                    checked={usesSizeVariants}
                    disabled={usesColorVariants}
                    onCheckedChange={(checked) =>
                      changeVariantMode(checked ? "size" : "options")
                    }
                    aria-describedby="size-variants-help"
                  />
                </div>
              </div>
            ) : null}
            {isCreating ? (
              <div className="mb-4 grid gap-4 rounded-lg border border-border bg-secondary/20 p-3 sm:grid-cols-2">
                <h4 className="font-semibold text-dark-blue sm:col-span-2">Precio, stock y especificaciones</h4>
                {pricingFields}
                {technicalFields}
              </div>
            ) : null}
            {productVariants.length ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative w-full sm:max-w-sm">
                    <Search className="absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
                    <Input type="search" className="pl-9" aria-label="Buscar color, tamaño o SKU" placeholder="Buscar por nombre o SKU…" value={variantSearch} onChange={(event) => setVariantSearch(event.target.value)} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {variantQuery ? `${matchingVariantIds.size} de ${productVariants.length}` : productVariants.length} opciones
                  </p>
                </div>
                {!matchingVariantIds.size ? <p className="px-2 py-3 text-sm text-muted-foreground" role="status">No hay opciones que coincidan con la búsqueda.</p> : null}
              <div className="grid gap-2">
                {productVariants.map((variant, index) => (
                  <div key={variant.id} data-variant-id={variant.id} hidden={!matchingVariantIds.has(variant.id)}
                    {...invalidControlProps(invalidVariants.has(variant.id))}
                    className="rounded-lg border border-border bg-secondary/20 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={expandedVariantId === variant.id} aria-controls={`variant-editor-${variant.id}`} onClick={() => setExpandedVariantId(expandedVariantId === variant.id ? null : variant.id)}>
                        <ChevronDown className={cn("size-4 shrink-0 text-primary transition-transform", expandedVariantId === variant.id && "rotate-180")} aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-dark-blue">{variant.name || `${usesColorVariants ? "Color" : usesSizeVariants ? "Tamaño" : "Opción"} ${index + 1}`}</span>
                          <span className="block truncate text-xs text-muted-foreground">{variant.sku || "Sin SKU"} · {variant.isActive ? "Activo" : "Inactivo"}</span>
                        </span>
                        <span className={cn("shrink-0 text-sm font-semibold", variant.stock === 0 ? "text-destructive" : "text-dark-blue")}>
                          {Number.isFinite(variant.stock) ? <>{variant.stock} <span className="text-xs font-normal">uds.</span></> : "—"}
                        </span>
                      </button>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          disabled={index === 0}
                          aria-label={`Subir opción ${index + 1}`}
                          onClick={() =>
                            setProductVariants((current) => {
                              const next = [...current];
                              [next[index - 1], next[index]] = [next[index], next[index - 1]];
                              return next.map((item, itemIndex) => ({ ...item, sortOrder: itemIndex + 1 }));
                            })
                          }
                        >
                          <ArrowUp aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          disabled={index === productVariants.length - 1}
                          aria-label={`Bajar opción ${index + 1}`}
                          onClick={() =>
                            setProductVariants((current) => {
                              const next = [...current];
                              [next[index], next[index + 1]] = [next[index + 1], next[index]];
                              return next.map((item, itemIndex) => ({ ...item, sortOrder: itemIndex + 1 }));
                            })
                          }
                        >
                          <ArrowDown aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive"
                          aria-label={`Quitar opción ${index + 1}`}
                          onClick={() =>
                            {
                              if (invalidVariants.has(variant.id)) {
                                setCreationIssues((issues) => issues.filter((issue) => issue.variantId !== variant.id));
                              }
                              setProductVariants((current) =>
                                current
                                  .filter((item) => item.id !== variant.id)
                                  .map((item, itemIndex) => ({ ...item, sortOrder: itemIndex + 1 })),
                              );
                              setSelectedImagePreviews((current) =>
                                current.map((image) =>
                                  image.variantId === variant.id
                                    ? { ...image, variantId: "", color: "" }
                                    : image,
                                ),
                              );
                            }
                          }
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    </div>

                    <div id={`variant-editor-${variant.id}`} hidden={expandedVariantId !== variant.id}>
                    {isCurrican ? (
                      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                        <Field id={`variant-name-${variant.id}`} label="Configuración de venta">
                          <Input
                            id={`variant-name-${variant.id}`}
                            {...invalidFieldProps(`variant-name-${variant.id}`)}
                            value={variant.name}
                            placeholder="Ejemplo: Aparejo con 2 anzuelos Mustad 10/0"
                            required={isCreating}
                            onChange={(event) =>
                              setProductVariants((current) =>
                                current.map((item) =>
                                  item.id === variant.id ? { ...item, name: event.target.value } : item,
                                ),
                              )
                            }
                          />
                        </Field>
                        <Field id={`variant-additional-price-${variant.id}`} label="Valor adicional">
                          <Input
                            id={`variant-additional-price-${variant.id}`}
                            {...invalidFieldProps(`variant-additional-price-${variant.id}`)}
                            type="number"
                            min="0"
                            step="0.01"
                            value={variant.additionalPrice ?? Math.max(0, variant.price - (price ?? product?.price ?? 0))}
                            onChange={(event) =>
                              setProductVariants((current) =>
                                current.map((item) =>
                                  item.id === variant.id
                                    ? { ...item, additionalPrice: Math.max(0, Number(event.target.value) || 0) }
                                    : item,
                                ),
                              )
                            }
                          />
                          <p className="text-xs text-muted-foreground">
                            Se suma al precio base del señuelo.
                          </p>
                        </Field>
                        <Field id={`variant-stock-${variant.id}`} label="Stock">
                          <Input
                            id={`variant-stock-${variant.id}`}
                            {...invalidFieldProps(`variant-stock-${variant.id}`)}
                            type="number"
                            min="0"
                            step="1"
                            value={Number.isFinite(variant.stock) ? variant.stock : ""}
                            required={isCreating}
                            onChange={(event) =>
                              setProductVariants((current) =>
                                current.map((item) =>
                                  item.id === variant.id ? { ...item, stock: event.target.valueAsNumber } : item,
                                ),
                              )
                            }
                          />
                        </Field>
                      </div>
                    ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 md:grid-cols-6">
                      <Field
                        id={`variant-name-${variant.id}`}
                        className="md:col-span-3"
                        label={
                          usesColorVariants
                            ? "Nombre del color"
                            : usesSizeVariants
                              ? "Tamaño o medida"
                              : "Nombre de la opción"
                        }
                      >
                        <Input
                          id={`variant-name-${variant.id}`}
                          {...invalidFieldProps(`variant-name-${variant.id}`)}
                          value={variant.name}
                          placeholder={
                            usesColorVariants
                              ? "Ejemplo: Negro / Rojo"
                              : usesSizeVariants
                                ? "Ejemplo: 9 pulgadas"
                                : "Ejemplo: 7 pies · Medium Heavy · 15-30 lb"
                          }
                          required={isCreating || (usesCalculatedVariants && variant.isActive)}
                          onChange={(event) =>
                            setProductVariants((current) =>
                              current.map((item) =>
                                item.id === variant.id
                                  ? {
                                      ...item,
                                      name: event.target.value,
                                      attributes: usesColorVariants
                                        ? { ...item.attributes, color: event.target.value }
                                        : usesSizeVariants
                                          ? {
                                              ...item.attributes,
                                              [SIZE_VARIANT_ATTRIBUTE_KEY]:
                                                event.target.value,
                                              [VARIANT_MODE_ATTRIBUTE_KEY]:
                                                SIZE_VARIANT_MODE_VALUE,
                                            }
                                          : item.attributes,
                                    }
                                  : item,
                              ),
                            )
                          }
                        />
                      </Field>
                      <Field
                        id={`variant-sku-${variant.id}`}
                        className="md:col-span-3"
                        label={
                          usesColorVariants
                            ? "SKU del color"
                            : usesSizeVariants
                              ? "SKU del tamaño"
                              : "SKU opcional"
                        }
                      >
                        <Input
                          id={`variant-sku-${variant.id}`}
                          {...invalidFieldProps(`variant-sku-${variant.id}`)}
                          value={variant.sku}
                          required={usesCalculatedVariants && (isCreating || variant.isActive)}
                          placeholder={
                            usesColorVariants
                              ? "Ejemplo: TOTO42S-ACC3008"
                              : usesSizeVariants ? "Ejemplo: FAL-NAR-09" : undefined
                          }
                          onChange={(event) =>
                            setProductVariants((current) =>
                              current.map((item) =>
                                item.id === variant.id ? { ...item, sku: event.target.value } : item,
                              ),
                            )
                          }
                        />
                        {usesColorVariants ? (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Usa un SKU único que combine el modelo y el código del color.
                          </p>
                        ) : null}
                      </Field>
                      <Field id={`variant-price-${variant.id}`} label="Precio" className="md:col-span-2">
                        <Input
                          id={`variant-price-${variant.id}`}
                          {...invalidFieldProps(`variant-price-${variant.id}`)}
                          type="number"
                          min="0"
                          step="0.01"
                          value={Number.isFinite(variant.price) ? variant.price : ""}
                          required={isCreating || (usesCalculatedVariants && variant.isActive)}
                          onChange={(event) =>
                            setProductVariants((current) =>
                              current.map((item) =>
                                item.id === variant.id ? { ...item, price: event.target.valueAsNumber } : item,
                              ),
                            )
                          }
                        />
                      </Field>
                      <Field id={`variant-offer-price-${variant.id}`} label="Precio de oferta (opcional)" className="md:col-span-2">
                        <Input
                          id={`variant-offer-price-${variant.id}`}
                          type="number"
                          min="0.01"
                          max={variant.price > 0.01 ? variant.price - 0.01 : 0}
                          step="0.01"
                          value={variant.offerPrice ?? ""}
                          {...invalidControlProps(
                            invalidFields.has(`variant-offer-price-${variant.id}`) ||
                            (variant.offerPrice !== undefined &&
                             (variant.offerPrice <= 0 || variant.offerPrice >= variant.price)),
                          )}
                          onChange={(event) =>
                            setProductVariants((current) =>
                              current.map((item) =>
                                item.id === variant.id
                                  ? {
                                      ...item,
                                      offerPrice: event.target.value
                                        ? Number(event.target.value)
                                        : undefined,
                                    }
                                  : item,
                              ),
                            )
                          }
                        />
                        {variant.offerPrice !== undefined &&
                        (variant.offerPrice <= 0 || variant.offerPrice >= variant.price) ? (
                          <p className="text-xs text-destructive">
                            Debe ser mayor que cero y menor que el precio normal.
                          </p>
                        ) : null}
                      </Field>
                      <Field id={`variant-stock-${variant.id}`} label="Stock" className="md:col-span-2">
                        <Input
                          id={`variant-stock-${variant.id}`}
                          {...invalidFieldProps(`variant-stock-${variant.id}`)}
                          type="number"
                          min="0"
                          step="1"
                          value={Number.isFinite(variant.stock) ? variant.stock : ""}
                          required={isCreating || (usesCalculatedVariants && variant.isActive)}
                          onChange={(event) =>
                            setProductVariants((current) =>
                              current.map((item) =>
                                item.id === variant.id ? { ...item, stock: event.target.valueAsNumber } : item,
                              ),
                            )
                          }
                        />
                      </Field>
                      {categoryAttributes.length && !usesCalculatedVariants ? (
                        <div className="col-span-full rounded-md border border-primary/20 bg-white p-3">
                          <p className="text-sm font-bold text-dark-blue">Especificaciones del modelo u opción</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Estos valores alimentan los selectores, filtros y la tabla comparativa pública cuando corresponda.
                          </p>
                          <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            {categoryAttributes.map((attribute) => {
                              const inputId = `variant-attribute-${variant.id}-${attribute.id}`;
                              const dataListId = attribute.options.length
                                ? `variant-attribute-options-${variant.id}-${attribute.id}`
                                : undefined;

                              return (
                                <Field
                                  key={attribute.id}
                                  id={inputId}
                                  label={`${attribute.label}${attribute.unit ? ` (${attribute.unit})` : ""}`}
                                >
                                  <Input
                                    id={inputId}
                                    {...invalidFieldProps(inputId)}
                                    type={attribute.type === "numero" ? "number" : "text"}
                                    list={dataListId}
                                    value={variant.attributes[attribute.key] ?? ""}
                                    required={attribute.isRequired && variant.isActive}
                                    onChange={(event) =>
                                      setProductVariants((current) =>
                                        current.map((item) =>
                                          item.id === variant.id
                                            ? {
                                                ...item,
                                                attributes: {
                                                  ...item.attributes,
                                                  [attribute.key]: event.target.value,
                                                },
                                              }
                                            : item,
                                        ),
                                      )
                                    }
                                  />
                                  {dataListId ? (
                                    <datalist id={dataListId}>
                                      {attribute.options.map((option) => (
                                        <option key={option} value={option} />
                                      ))}
                                    </datalist>
                                  ) : null}
                                </Field>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>
                    )}

                    <label className="mt-3 flex items-center justify-between gap-3 rounded-md border border-border bg-white px-3 py-2">
                      <span>
                        <span className="block text-sm font-bold text-dark-blue">
                          {usesSizeVariants
                            ? "Tamaño activo"
                            : usesColorVariants
                              ? "Color activo"
                              : "Opción activa"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {singleImagePerColor ? "Al apagarlo, el color y su foto se ocultan en la tienda y siguen guardados." : "Disponible para mostrar y vender."}
                        </span>
                      </span>
                      <Switch
                        checked={variant.isActive}
                        onCheckedChange={(checked) =>
                          setProductVariants((current) =>
                            current.map((item) =>
                              item.id === variant.id ? { ...item, isActive: checked } : item,
                            ),
                          )
                        }
                      />
                    </label>
                    </div>
                  </div>
                ))}
              </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                {usesCalculatedVariants
                  ? `Agrega un ${usesSizeVariants ? "tamaño" : "color"} con su precio y stock.`
                  : "Este producto usa actualmente el precio y stock generales. Agrega una opción solo si tiene variaciones."}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <aside className="grid min-w-0 gap-4">
        <Card hidden={section !== "images"} data-product-section="images" id="product-panel-images" role={isCreating ? "region" : "tabpanel"} aria-labelledby={isCreating ? "product-heading-images" : "product-tab-images"}>
          <CardHeader>
            <CardTitle id="product-heading-images" tabIndex={isCreating ? -1 : undefined} className="outline-none">Imágenes</CardTitle>
          </CardHeader>
          <CardContent>
            <div ref={imageEditorRef} className="@container scroll-mt-24 space-y-3">
              <div className="rounded-lg border border-border bg-secondary px-3 py-2 text-sm">
                <p className="font-semibold text-dark-blue" aria-live="polite">
                  {imageCount} de {MAX_PRODUCT_IMAGES} fotos
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {product?.images.length ?? 0} guardadas · {selectedImagePreviews.length} nuevas sin guardar · {Math.max(0, MAX_PRODUCT_IMAGES - (product?.images.length ?? 0) - selectedImagePreviews.length)} espacios disponibles
                </p>
              </div>
              <label
                id="product-image-upload"
                htmlFor="images"
                {...invalidFieldProps("product-image-upload")}
                onDragEnter={(event) => {
                  event.preventDefault();
                  setIsDraggingImages(true);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDraggingImages(true);
                }}
                onDragLeave={(event) => {
                  event.preventDefault();
                  setIsDraggingImages(false);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setIsDraggingImages(false);
                  void updateSelectedImages(event.dataTransfer.files);
                }}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border bg-secondary px-3 py-4 text-center transition-colors hover:border-primary hover:bg-white",
                  isDraggingImages && "border-primary bg-white ring-2 ring-primary/20",
                )}
              >
                <ImagePlus className="size-6 text-primary" aria-hidden="true" />
                <span className="mt-1.5 font-semibold text-dark-blue">Subir imágenes</span>
                <span className="mt-1 text-xs text-muted-foreground">
                  JPEG, PNG, WebP o AVIF. Hasta {MAX_PRODUCT_IMAGE_FILES} fotos nuevas por guardado, 4 MB por foto y 5 MB entre todas las nuevas.
                </span>
              </label>
              <Input
                ref={imageInputRef}
                id="images"
                name="images"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="sr-only"
                onChange={(event) => void updateSelectedImages(event.target.files)}
              />
              <p className="text-xs leading-5 text-muted-foreground">
                {singleImagePerColor ? "Cada color admite una foto. Las fotos de colores inactivos también aparecen aquí para que puedas administrarlas. " : "El máximo cuenta fotos, no colores. "}
                Marcar una foto como principal no añade otra. Para subir más de {MAX_PRODUCT_IMAGE_FILES}, guarda y continúa con otro lote.
              </p>
              {imageError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{imageError}</span>
                </div>
              ) : null}
              {usesColorVariants && product?.images.length ? (
                <p className="text-xs text-muted-foreground">La relación con el color se aplica al guardar el producto.</p>
              ) : null}
              {selectedImagePreviews.length || product?.images.length ? (
                <ul aria-label="Fotos del producto" className="grid items-start gap-2.5 @min-[27rem]:grid-cols-2 @min-[44rem]:grid-cols-3">
                  {selectedImagePreviews.map((image, index) => (
                    <ProductImageThumbnail
                      key={image.id}
                      image={image}
                      isMain={image.id === mainSelectedImageId}
                      newPhotoNumber={index + 1}
                      onSetMain={() => setMainSelectedImageId(image.id)}
                      onRemove={() => removeSelectedImage(image.id)}
                    >
                      {usesColorVariants ? (
                        <Field id={`new-image-color-${image.id}`} label="Color al que pertenece">
                          <Select
                            value={image.variantId}
                            onValueChange={(variantId) => {
                              clearCreationField(`new-image-color-${image.id}`);
                              clearCreationField("product-image-upload");
                              setImageError(null);
                              const selectedVariant = productVariants.find(
                                (variant) => variant.id === variantId,
                              );
                              setSelectedImagePreviews((current) =>
                                current.map((item) =>
                                  item.id === image.id
                                    ? {
                                        ...item,
                                        variantId,
                                        color:
                                          selectedVariant?.attributes.color ??
                                          selectedVariant?.name ??
                                          "",
                                      }
                                    : item,
                                ),
                              );
                            }}
                          >
                            <SelectTrigger id={`new-image-color-${image.id}`} {...invalidFieldProps(`new-image-color-${image.id}`)} className="h-9">
                              <SelectValue placeholder="Selecciona un color" />
                            </SelectTrigger>
                            <SelectContent>
                              {productVariants.map((variant) => (
                                <SelectItem key={variant.id} value={variant.id}>
                                  {variant.attributes.color || variant.name || "Color sin nombre"}
                                  {singleImagePerColor && product?.images.some((saved) => saved.variantId === variant.id) ? " · Ya tiene foto" : ""}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </Field>
                      ) : null}
                    </ProductImageThumbnail>
                  ))}
                  {product?.images.map((image) => (
                    <ProductImageThumbnail
                      key={image.id}
                      image={image}
                      isMain={Boolean(image.isMain)}
                      disabled={pendingExistingImageId !== null}
                      onSetMain={() => void runExistingImageAction(
                        image.id,
                        setMainImage,
                        "Imagen principal actualizada.",
                      )}
                      onRemove={() => void runExistingImageAction(
                        image.id,
                        deleteProductImage,
                        "Imagen quitada.",
                      )}
                    >
                      {usesColorVariants ? (
                        <Field id={`existing-image-color-${image.id}`} label="Color al que pertenece">
                          <Select
                            value={(existingImageVariants[image.id] ?? image.variantId) || "__none"}
                            disabled={pendingExistingImageId !== null}
                            onValueChange={(variantId) =>
                              saveExistingImageVariant(image.id, variantId)
                            }
                          >
                            <SelectTrigger id={`existing-image-color-${image.id}`} className="h-9">
                              <SelectValue placeholder="Selecciona un color" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none">Sin color relacionado</SelectItem>
                              {productVariants.map((variant) => (
                                <SelectItem key={variant.id} value={variant.id}>
                                  {variant.attributes.color || variant.name || "Color sin nombre"}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </Field>
                      ) : null}
                      {image.variantId && productVariants.some((variant) => variant.id === image.variantId && !variant.isActive) ? (
                        <p className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
                          Foto oculta en tienda. Activa el color {image.color || productVariants.find((variant) => variant.id === image.variantId)?.name} y guarda para mostrarla.
                        </p>
                      ) : null}
                    </ProductImageThumbnail>
                  ))}
                </ul>
              ) : null}
            </div>
          </CardContent>
        </Card>
        <Card hidden={section !== (isCreating ? "images" : "information")}>
          <CardHeader>
            <CardTitle>{isCreating ? "Resumen y estado" : "Estado"}</CardTitle>
          </CardHeader>
          <CardContent>
            {isCreating ? (
              <dl className="mb-3 grid gap-x-6 gap-y-2 rounded-lg border border-border bg-secondary/30 px-3 py-2.5 text-sm sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Producto</dt>
                  <dd className="wrap-anywhere font-semibold text-dark-blue">{name.trim() || "Nombre pendiente"}</dd>
                  {sku.trim() ? <dd className="wrap-anywhere text-xs text-muted-foreground">SKU {sku}</dd> : null}
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Categoría</dt>
                  <dd className="text-dark-blue">{selectedCatalogPath.map((node) => node.name).join(" / ") || "Por seleccionar"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{usesCalculatedVariants ? "Precio desde" : "Precio base"}</dt>
                  <dd className="text-dark-blue">{Number.isFinite(displayedPrice) ? formatCurrency(displayedPrice) : "Por definir"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Opciones e imágenes</dt>
                  <dd className="text-dark-blue">
                    {productVariants.length} {productVariants.length === 1 ? "opción" : "opciones"} · {imageCount} {imageCount === 1 ? "foto" : "fotos"}
                  </dd>
                </div>
              </dl>
            ) : null}
            <div className="flex items-center justify-between rounded-lg border border-border p-4">
              <div>
                <Label htmlFor="isActive">Producto activo</Label>
                <p className="mt-1 text-sm text-muted-foreground">
                  Controla si aparece en el catalogo.
                </p>
              </div>
              <Switch
                id="isActive"
                checked={isActive}
                onCheckedChange={(checked) =>
                  setValue("isActive", checked, { shouldDirty: true })
                }
              />
            </div>
            <div className="mt-4 flex items-center justify-between rounded-lg border border-border p-4">
              <div>
                <Label htmlFor="isFeatured">Producto destacado</Label>
                <p className="mt-1 text-sm text-muted-foreground">
                  Tiene prioridad en los {HOME_PRODUCT_LIMIT} espacios de la página de inicio.
                </p>
              </div>
              <Switch
                id="isFeatured"
                checked={isFeatured}
                onCheckedChange={(checked) =>
                  setValue("isFeatured", checked, { shouldDirty: true })
                }
              />
            </div>
          </CardContent>
        </Card>
      </aside>
      {!isCreating && stockHistory ? <div hidden={section !== "history"} id="product-panel-history" role="tabpanel" aria-labelledby="product-tab-history">{stockHistory}</div> : null}
    </form>
  );
}

function ProductCreationNavigation({ section, onSelect, pending, pendingSections }: {
  section: ProductSection;
  onSelect: (section: CreationSection) => void;
  pending: boolean;
  pendingSections: ReadonlySet<CreationSection>;
}) {
  return (
    <nav aria-label="Secciones para crear el producto" className="w-full min-w-0 sm:w-auto sm:flex-1">
      <ol className="grid grid-cols-3 gap-1 sm:gap-2">
        {creationSections.map((item, index) => {
          const isCurrent = section === item.section;
          const hasPending = pendingSections.has(item.section);
          return (
            <li key={item.section} className="min-w-0">
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                aria-current={isCurrent ? "step" : undefined}
                aria-controls={`product-panel-${item.section}`}
                onClick={() => onSelect(item.section)}
                className={cn(
                  "h-auto min-h-10 w-full flex-col gap-1 p-1.5 text-xs sm:flex-row sm:justify-start sm:gap-2 sm:px-3 sm:text-sm",
                  isCurrent ? "bg-secondary text-dark-blue" : "text-muted-foreground",
                  hasPending && "text-destructive hover:text-destructive",
                )}
              >
                <span aria-hidden="true" className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full sm:size-6",
                  hasPending ? "bg-destructive/10 text-destructive" : isCurrent ? "bg-primary text-white" : "bg-muted text-dark-blue",
                )}>
                  {index + 1}
                </span>
                {item.label}
                {hasPending ? <span className="sr-only">con datos pendientes</span> : null}
              </Button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function ProductImageThumbnail({
  image,
  isMain,
  newPhotoNumber,
  disabled = false,
  onSetMain,
  onRemove,
  children,
}: {
  image: { url: string; alt: string };
  isMain: boolean;
  newPhotoNumber?: number;
  disabled?: boolean;
  onSetMain: () => void;
  onRemove: () => void;
  children?: React.ReactNode;
}) {
  const isNew = newPhotoNumber !== undefined;
  const photoName = image.alt || "Foto del producto";
  const status = isMain ? (isNew ? "Principal al guardar" : "Principal") : isNew ? "Nueva" : "";

  return (
    <li className={cn("min-w-0 space-y-2 rounded-lg border bg-white p-2", isMain ? "border-primary/50" : "border-border")}>
      <div className="relative flex h-24 items-center justify-center overflow-hidden rounded-md bg-secondary/50">
        <Image
          src={image.url}
          alt={image.alt}
          width={160}
          height={96}
          className="h-full max-w-full object-contain"
          unoptimized={isNew}
        />
        {status ? (
          <span className={cn(
            "absolute left-1.5 top-1.5 max-w-[calc(100%-0.75rem)] rounded px-1.5 py-0.5 text-xs font-semibold text-dark-blue",
            isMain ? "bg-gold" : "border border-border bg-white",
          )}>
            {status}
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 items-center justify-between gap-1.5">
        <p className="min-w-0 truncate text-xs text-muted-foreground" title={photoName}>
          {isNew ? `${newPhotoNumber}. ` : ""}{photoName}
        </p>
        <div className="flex shrink-0 gap-1">
          <Button
            type="button"
            size="icon"
            className="size-8 pointer-coarse:size-10"
            variant={isMain ? "premium" : "ghost"}
            title={isMain ? "Foto principal" : "Hacer principal"}
            aria-label={`Marcar ${photoName} como foto principal`}
            aria-pressed={isMain}
            disabled={disabled || isMain}
            onClick={onSetMain}
          >
            <Star aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-8 text-destructive pointer-coarse:size-10"
            title="Quitar foto"
            aria-label={`Quitar ${photoName}`}
            disabled={disabled}
            onClick={onRemove}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>
      {children}
    </li>
  );
}

function CatalogPathSelector({
  nodes,
  selectedPathIds,
  invalidCategory,
  onChange,
}: {
  nodes: CatalogNode[];
  selectedPathIds: string[];
  invalidCategory: boolean;
  onChange: (pathIds: string[]) => void;
}) {
  const selectedPath = getCatalogPathByIds(nodes, selectedPathIds);
  const levels = [...selectedPath, null].flatMap((node, levelIndex) => {
    const options = getOptionsForLevel(nodes, selectedPathIds, levelIndex);
    return options.length ? [{ label: node?.level ?? options[0].level, options }] : [];
  });
  const possibleSublevel = selectedPath.length === 1
    ? levels[1]?.options.find((node) => node.children.length)?.children[0]
    : undefined;
  if (possibleSublevel) levels.push({ label: possibleSublevel.level, options: [] });

  return (
    <div className="@container">
      <div className={cn(
        "grid gap-3 @min-[27rem]:grid-cols-2",
        levels.length >= 3 && "@min-[38rem]:grid-cols-3",
        levels.length >= 4 && "@min-[58rem]:grid-cols-4",
      )}>
        {levels.map(({ label, options }, levelIndex) => (
          <div key={levelIndex} className="min-w-0">
            <Label htmlFor={`catalog-level-${levelIndex}`}>{label}</Label>
            <Select
              value={selectedPathIds[levelIndex] ?? ""}
              disabled={!options.length}
              onValueChange={(value) => onChange([...selectedPathIds.slice(0, levelIndex), value])}
            >
              <SelectTrigger id={`catalog-level-${levelIndex}`} {...invalidControlProps(levelIndex === 0 && invalidCategory)} className="mt-1.5 h-10">
                <SelectValue placeholder={options.length ? "Selecciona" : "Elige una clasificación"} />
              </SelectTrigger>
              <SelectContent>
                {options.map((option) => (
                  <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProductTextArea({ name, control, register, required, invalid }: {
  name: "description" | "features";
  control: Control<ProductFormValues>;
  register: UseFormRegister<ProductFormValues>;
  required?: boolean;
  invalid?: boolean;
}) {
  const value = useWatch({ control, name });

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)]">
      {/* La copia invisible da altura al campo, incluida una última línea vacía. */}
      <div aria-hidden="true" className="invisible col-start-1 row-start-1 min-w-0 whitespace-pre-wrap wrap-break-word border border-transparent px-3 py-2 text-sm">
        {value}{"\u200B"}
      </div>
      <Textarea
        id={name}
        {...register(name)}
        required={required}
        {...invalidControlProps(Boolean(invalid))}
        className="col-start-1 row-start-1 min-w-0 resize-none overflow-hidden"
      />
    </div>
  );
}

function ProductSubmitButton({ mode, pending }: { mode: ProductFormProps["mode"]; pending: boolean }) {
  const idleLabel = mode === "create" ? "Crear producto" : "Guardar cambios";
  const pendingLabel = mode === "create" ? "Creando producto..." : "Guardando cambios...";

  return (
    <Button
      type="submit"
      className="ml-auto shrink-0"
      size="sm"
      disabled={pending}
      aria-live="polite"
    >
      {pending ? (
        <LoaderCircle className="animate-spin" aria-hidden="true" />
      ) : (
        <Save aria-hidden="true" />
      )}
      {pending ? pendingLabel : idleLabel}
    </Button>
  );
}

function Field({
  id,
  label,
  error,
  children,
  className,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <div className="mt-2">{children}</div>
      {error ? (
        <p className="mt-1 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
