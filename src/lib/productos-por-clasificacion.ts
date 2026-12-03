import type { CatalogPathItem, Product } from "@/types/producto";
import { getLureEnvironments, getLureTechniques, type LureEnvironment, type LureTechnique } from "@/lib/clasificacion-senuelos";

function catalogPathStartsWith(
  productPath: CatalogPathItem[],
  selectedPath: CatalogPathItem[],
) {
  return selectedPath.every((selectedNode, index) => {
    const productNode = productPath[index];

    if (!productNode) return false;

    if (selectedNode.id && productNode.id) {
      return selectedNode.id === productNode.id;
    }

    return selectedNode.slug === productNode.slug;
  });
}

// La ruta guardada sigue siendo la clasificación principal. En Señuelos,
// las clasificaciones técnicas de primer nivel funcionan además como facetas.
export function productBelongsToCatalogLanding(
  product: Product,
  selectedPath: CatalogPathItem[],
) {
  if (!product.isActive) return false;

  if (selectedPath.length === 2 && selectedPath[0]?.slug === "senuelos") {
    const classification = selectedPath[1].slug;
    if (["para-rio", "para-mar"].includes(classification)) {
      return getLureEnvironments(product).includes(classification as LureEnvironment);
    }
    if (["spinning", "casting", "jigging", "trolling"].includes(classification)) {
      return getLureTechniques(product).includes(classification as LureTechnique);
    }
  }

  if (catalogPathStartsWith(product.catalogPath, selectedPath)) {
    return true;
  }

  return false;
}
