import { describe, expect, it } from "vitest";
import { canOptimizeCloudinaryImage, cloudinaryImageLoader } from "./optimizacion-imagenes";

const original = "https://res.cloudinary.com/tienda/image/upload/v123/pesca-con-fe/productos/senuelo.jpg";

describe("entrega de fotos optimizadas", () => {
  it("pide una miniatura real conservando el archivo, la versión y el formato automático", () => {
    const result = cloudinaryImageLoader({ src: original, width: 96 });
    expect(result).toBe("https://res.cloudinary.com/tienda/image/upload/c_limit,w_96/q_auto/f_auto/v123/pesca-con-fe/productos/senuelo.jpg");
  });
  it("aplica el tamaño después de las transformaciones existentes sin perderlas", () => {
    expect(cloudinaryImageLoader({src:original.replace("upload/", "upload/c_crop,w_1200/"),width:640,quality:80}))
      .toContain("/c_crop,w_1200/c_limit,w_640/q_80/f_auto/v123/");
  });
  it("no amplía archivos pequeños y limita los tamaños pedidos", () => {
    expect(cloudinaryImageLoader({src:original,width:99999})).toContain("c_limit,w_3840");
    expect(cloudinaryImageLoader({src:original,width:1})).toContain("c_limit,w_16");
  });
  it("conserva los parámetros de una URL pública", () => {
    expect(cloudinaryImageLoader({src:original+"?origen=catalogo",width:640})).toContain("?origen=catalogo");
  });
  it("deja intactas las imágenes locales y de otros proveedores", () => {
    for (const src of ["/images/logo.png","https://otra-tienda.com/foto.jpg","https://res.cloudinary.com.ejemplo.com/tienda/image/upload/foto.jpg"]) {
      expect(canOptimizeCloudinaryImage(src)).toBe(false);
      expect(cloudinaryImageLoader({src,width:640})).toBe(src);
    }
  });
  it("no modifica una URL firmada ni recursos que no son imágenes públicas", () => {
    for (const src of [original.replace("upload/", "upload/s--firma--/"),original+"?__cld_token__=token",original.replace("/image/", "/video/")]) {
      expect(canOptimizeCloudinaryImage(src)).toBe(false);
      expect(cloudinaryImageLoader({src,width:640})).toBe(src);
    }
  });
});
