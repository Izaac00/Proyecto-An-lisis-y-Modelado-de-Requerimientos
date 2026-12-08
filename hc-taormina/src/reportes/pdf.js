import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const LIMITE_PDF_BYTES = 25 * 1024 * 1024;
const ANCHO = 842;
const ALTO = 595;
const MARGEN = 36;
const FIN_TABLA = 42;
const TAMANO_TEXTO = 9;
const INTERLINEADO = 12;
const RELLENO = 6;
const TINTA = rgb(0.16, 0.14, 0.11);
const ARENA = rgb(0.91, 0.85, 0.74);
const LINEA = rgb(0.78, 0.72, 0.63);
const ANCHOS = {
  Reparaciones: [75, 96, 94, 181, 62, 86, 98, 78],
  Reservas: [112, 135, 135, 106, 132, 150],
};

// Divide el texto para que la descripción quede dentro de su columna.
function envolver(texto, ancho, fuente, tamano) {
  const lineas = [];
  let linea = "";
  for (const palabra of texto.split(/\s+/u)) {
    const candidata = linea ? linea + " " + palabra : palabra;
    if (fuente.widthOfTextAtSize(candidata, tamano) <= ancho) {
      linea = candidata;
      continue;
    }
    if (linea) lineas.push(linea);
    linea = "";

    // Una palabra muy larga también debe caber dentro de la celda.
    for (const letra of palabra) {
      if (fuente.widthOfTextAtSize(linea + letra, tamano) > ancho) {
        lineas.push(linea);
        linea = letra;
      } else {
        linea += letra;
      }
    }
  }
  lineas.push(linea);
  return lineas;
}

export async function generarReportePdf({
  tipo,
  periodo,
  filtros,
  columnas,
  filas,
}) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("H&C Taormina - " + tipo);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const disponibles = new Set(normal.getCharacterSet());
  const anchos = ANCHOS[tipo];
  let pagina;
  let y;
  let inicioTabla;

  // Mantiene los acentos del español y muestra un signo si un carácter no está en la fuente.
  function textoPdf(valor) {
    return Array.from(String(valor ?? "").normalize("NFC"), (letra) => {
      if (/\s/u.test(letra)) return " ";
      return disponibles.has(letra.codePointAt(0)) ? letra : "?";
    }).join("");
  }

  function dibujarFila(celdas, fuente, fondo, cantidadLineas) {
    const altura = cantidadLineas * INTERLINEADO + RELLENO * 2;
    pagina.drawRectangle({
      x: MARGEN,
      y: y - altura,
      width: ANCHO - MARGEN * 2,
      height: altura,
      color: fondo,
      borderColor: LINEA,
      borderWidth: 0.5,
    });
    let x = MARGEN;
    celdas.forEach((lineas, columna) => {
      lineas.forEach((linea, indice) => {
        pagina.drawText(linea, {
          x: x + RELLENO,
          y: y - RELLENO - TAMANO_TEXTO - indice * INTERLINEADO,
          size: TAMANO_TEXTO,
          font: fuente,
          color: TINTA,
        });
      });
      x += anchos[columna];
    });
    y -= altura;
  }

  function nuevaPagina() {
    pagina = pdf.addPage([ANCHO, ALTO]);
    pagina.drawText("H&C TAORMINA", {
      x: MARGEN,
      y: ALTO - 42,
      size: 11,
      color: TINTA,
      font: negrita,
    });
    pagina.drawText("Reporte de " + tipo.toLowerCase(), {
      x: MARGEN,
      y: ALTO - 69,
      size: 23,
      color: TINTA,
      font: negrita,
    });
    pagina.drawText(
      "Período: " + periodo.join(" al ") + "   |   Registros: " + filas.length,
      {
        x: MARGEN,
        y: ALTO - 89,
        size: 10,
        color: TINTA,
        font: normal,
      },
    );
    const detalles = envolver(
      textoPdf(filtros.join("   |   ")),
      ANCHO - MARGEN * 2,
      normal,
      10,
    );
    detalles.forEach((detalle, indice) => {
      pagina.drawText(detalle, {
        x: MARGEN,
        y: ALTO - 105 - indice * INTERLINEADO,
        size: 10,
        color: TINTA,
        font: normal,
      });
    });
    y = ALTO - 113 - detalles.length * INTERLINEADO;
    const encabezado = columnas.map((titulo, indice) =>
      envolver(
        textoPdf(titulo),
        anchos[indice] - RELLENO * 2,
        negrita,
        TAMANO_TEXTO,
      ),
    );
    dibujarFila(
      encabezado,
      negrita,
      ARENA,
      Math.max(...encabezado.map((c) => c.length)),
    );
    inicioTabla = y;
  }

  nuevaPagina();
  filas.forEach((fila, indice) => {
    const celdas = fila.map((valor, columna) =>
      envolver(
        textoPdf(valor),
        anchos[columna] - RELLENO * 2,
        normal,
        TAMANO_TEXTO,
      ),
    );
    const totalLineas = Math.max(...celdas.map((celda) => celda.length));
    const alta = totalLineas * INTERLINEADO + RELLENO * 2;
    if (y !== inicioTabla && y - alta < FIN_TABLA) nuevaPagina();

    // Si una sola fila ocupa más de una página, continúa debajo del siguiente encabezado.
    for (let inicio = 0; inicio < totalLineas; ) {
      const caben = Math.floor((y - FIN_TABLA - RELLENO * 2) / INTERLINEADO);
      if (caben < 1) {
        nuevaPagina();
        continue;
      }
      const cantidad = Math.min(caben, totalLineas - inicio);
      const fragmento = celdas.map((celda) =>
        celda.slice(inicio, inicio + cantidad),
      );
      const fondo = indice % 2 ? rgb(0.98, 0.96, 0.93) : rgb(1, 1, 1);
      dibujarFila(fragmento, normal, fondo, cantidad);
      inicio += cantidad;
    }
  });

  const paginas = pdf.getPages();
  paginas.forEach((hoja, indice) => {
    const numero = "Página " + (indice + 1) + " de " + paginas.length;
    hoja.drawText(numero, {
      x: ANCHO - MARGEN - normal.widthOfTextAtSize(numero, 9),
      y: 22,
      size: 9,
      font: normal,
      color: TINTA,
    });
  });

  return pdf.save();
}
