// Fotos opcionales de src/imagenes (ver LEEME.txt).
const archivos = import.meta.glob("./imagenes/*.{jpg,jpeg,png,webp}", {
  eager: true,
  query: "?url",
  import: "default",
});
export function fotoDe(id) {
  const ruta = Object.keys(archivos).find(
    (r) =>
      r
        .split("/")
        .pop()
        .replace(/\.[^.]+$/, "") === id,
  );
  return ruta ? archivos[ruta] : null;
}
