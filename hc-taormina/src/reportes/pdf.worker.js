import { generarReportePdf, LIMITE_PDF_BYTES } from "./pdf";

self.onmessage = async ({ data }) => {
  try {
    const pdf = await generarReportePdf(data);
    if (pdf.byteLength > LIMITE_PDF_BYTES) {
      self.postMessage({ error: "limite" });
      return;
    }
    self.postMessage({ pdf }, [pdf.buffer]);
  } catch {
    self.postMessage({ error: "generacion" });
  }
};
