import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { generarReportePdf } from "../src/reportes/pdf.js";

test("genera un PDF legible cuando los registros ocupan varias páginas", async () => {
  const filas = Array.from({ length: 45 }, (_, indice) => [
    "INC-" + (indice + 1),
    "08/12/2026",
    "Habitación 102",
    "Se revisó la conexión eléctrica y se cambió la lámpara del baño.",
    "Alta",
    "Finalizado",
    "Mantenimiento",
    "08/12/2026",
  ]);
  const bytes = await generarReportePdf({
    tipo: "Reparaciones",
    periodo: ["01/12/2026", "08/12/2026"],
    filtros: ["Prioridad: Alta"],
    columnas: [
      "Código",
      "Fecha",
      "Ubicación",
      "Descripción",
      "Prioridad",
      "Estado",
      "Responsable",
      "Cierre",
    ],
    filas,
  });

  const documento = await PDFDocument.load(bytes);
  assert.equal(documento.getTitle(), "H&C Taormina - Reparaciones");
  assert.ok(documento.getPageCount() > 1);
});
