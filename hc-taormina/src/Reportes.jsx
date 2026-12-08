import { useEffect, useRef, useState } from "react";
import { fecha } from "./datos";
import { Tabla, mostrarFecha } from "./servicios/Comun";

const DIA = 86400000;
const TIEMPO_PDF = 120000;
const AVISO_LIMITE =
  "El reporte supera el límite de exportación: reduzca el período o los filtros.";
const AVISO_FALLO = "No se pudo generar el PDF. Intente nuevamente.";
const COLUMNAS = {
  Reparaciones: [
    "Código",
    "Fecha de reporte",
    "Ubicación",
    "Descripción",
    "Prioridad",
    "Estado",
    "Responsable",
    "Cierre",
  ],
  Reservas: [
    "Código",
    "Fecha de llegada",
    "Fecha de salida",
    "Habitación",
    "Estado",
    "Canal",
  ],
};

// Pide las dos fechas y comprueba que el período sea válido.
function validarPeriodo([desde, hasta]) {
  if (!desde || !hasta) return "Complete ambas fechas.";
  if (desde > hasta)
    return "La fecha inicial debe ser anterior o igual a la final.";
  if ((Date.parse(hasta) - Date.parse(desde)) / DIA + 1 > 366) {
    return "Seleccione como máximo 366 días.";
  }
  return "";
}

// Descarga en CSV las mismas filas que aparecen en la tabla.
function descargarCSV(tipo, rango, filas) {
  function celda(valor) {
    const texto = String(valor ?? "");
    const seguro = /^[\s]*[=+@-]|^[\t\r\n]/.test(texto) ? "'" + texto : texto;
    return '"' + seguro.replaceAll('"', '""') + '"';
  }
  const contenido = [COLUMNAS[tipo], ...filas]
    .map((fila) => fila.map(celda).join(","))
    .join("\r\n");
  const archivo = new Blob(["\uFEFF", contenido], {
    type: "text/csv;charset=utf-8",
  });
  descargarArchivo(archivo, tipo + "_" + rango.join("_") + ".csv");
}

function descargarArchivo(archivo, nombre) {
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function detenerPDF(tarea) {
  if (!tarea.current) return;
  clearTimeout(tarea.current.temporizador);
  tarea.current.worker.terminate();
  tarea.current = null;
}

export default function Reportes({ incidentes, res, puede }) {
  const [tipo, elegir] = useState("Reparaciones");
  const [rango, cambiarRango] = useState([fecha(-6), fecha()]);
  const [estado, cambiarEstado] = useState("");
  const [prioridad, cambiarPrioridad] = useState("");
  const [responsable, cambiarResponsable] = useState("");
  const [generado, generar] = useState(false);
  const [mensaje, avisar] = useState(null);
  const [exportando, cambiarExportacion] = useState(false);
  const tareaPDF = useRef(null);

  useEffect(() => () => detenerPDF(tareaPDF), []);

  const reparaciones = tipo === "Reparaciones";
  const origen = reparaciones ? incidentes : res;
  const estados = [...new Set(origen.map((item) => item.e))];
  const responsables = [
    ...new Set(incidentes.map((i) => i.responsable).filter(Boolean)),
  ];
  const error =
    validarPeriodo(rango) ||
    (reparaciones && rango[1] > fecha()
      ? "La fecha no puede superar hoy."
      : "");

  // Si cambian los filtros, se pide generar el reporte de nuevo.
  function actualizar(setter, valor) {
    setter(valor);
    generar(false);
    detenerPDF(tareaPDF);
    cambiarExportacion(false);
    avisar(null);
  }

  function consultar(e) {
    e.preventDefault();
    generar(!error);
    detenerPDF(tareaPDF);
    cambiarExportacion(false);
    avisar(error ? { texto: error, alerta: true } : null);
  }

  // Elige las filas del reporte según las fechas y los filtros.
  const filas = generado
    ? origen
        .filter((i) => {
          const dia = reparaciones ? i.creado.slice(0, 10) : i.a;
          return (
            dia >= rango[0] &&
            dia <= rango[1] &&
            (!estado || i.e === estado) &&
            (!reparaciones ||
              ((!prioridad || i.p === prioridad) &&
                (!responsable || i.responsable === responsable)))
          );
        })
        .map((i) =>
          reparaciones
            ? [
                i.id,
                mostrarFecha(i.creado.slice(0, 10)),
                i.l,
                i.d,
                i.p,
                i.e,
                i.responsable || "Sin asignar",
                i.cierre ? mostrarFecha(i.cierre.slice(0, 10)) : "Pendiente",
              ]
            : [
                i.id,
                mostrarFecha(i.a),
                mostrarFecha(i.s),
                i.numero,
                i.e,
                i.canal,
              ],
        )
    : [];

  function exportarPDF() {
    if (!puede("reportes", "exportar") || tareaPDF.current) return;
    if (!filas.length) {
      avisar({ texto: "No hay datos para exportar.", alerta: true });
      return;
    }

    const filtros = ["Estado: " + (estado || "Todos")];
    if (reparaciones) {
      filtros.push("Prioridad: " + (prioridad || "Todas"));
      filtros.push("Responsable: " + (responsable || "Todos"));
    }

    try {
      // Genera el archivo aparte para que se pueda seguir usando la pantalla.
      const worker = new Worker(
        new URL("./reportes/pdf.worker.js", import.meta.url),
        { type: "module" },
      );
      function finalizar(texto, alerta) {
        if (tareaPDF.current?.worker !== worker) return;
        detenerPDF(tareaPDF);
        cambiarExportacion(false);
        avisar({ texto, alerta });
      }

      const temporizador = setTimeout(
        () => finalizar(AVISO_LIMITE, true),
        TIEMPO_PDF,
      );
      tareaPDF.current = { worker, temporizador };
      cambiarExportacion(true);
      avisar(null);
      worker.onerror = () => finalizar(AVISO_FALLO, true);
      worker.onmessage = ({ data }) => {
        if (tareaPDF.current?.worker !== worker) return;
        if (data.error || !data.pdf) {
          finalizar(data.error === "limite" ? AVISO_LIMITE : AVISO_FALLO, true);
          return;
        }

        try {
          descargarArchivo(
            new Blob([data.pdf], { type: "application/pdf" }),
            tipo + "_" + rango.join("_") + ".pdf",
          );
          finalizar("PDF preparado · " + filas.length + " filas.", false);
        } catch {
          finalizar(AVISO_FALLO, true);
        }
      };
      worker.postMessage({
        tipo,
        periodo: rango.map(mostrarFecha),
        filtros,
        columnas: COLUMNAS[tipo],
        filas,
      });
    } catch {
      detenerPDF(tareaPDF);
      cambiarExportacion(false);
      avisar({ texto: AVISO_FALLO, alerta: true });
    }
  }

  return (
    <div className="hotel">
      <section className="card">
        <h2>Reportes operativos</h2>
        <form onSubmit={consultar}>
          <div className="fila filtros filtros-reportes">
            <label>
              Reporte
              <select
                value={tipo}
                onChange={(e) => {
                  actualizar(elegir, e.target.value);
                  cambiarEstado("");
                }}
              >
                {Object.keys(COLUMNAS).map((nombre) => (
                  <option key={nombre}>{nombre}</option>
                ))}
              </select>
            </label>
            <label>
              Desde
              <input
                type="date"
                value={rango[0]}
                onChange={(e) =>
                  actualizar(cambiarRango, [e.target.value, rango[1]])
                }
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                value={rango[1]}
                onChange={(e) =>
                  actualizar(cambiarRango, [rango[0], e.target.value])
                }
              />
            </label>
            <label>
              Estado
              <select
                value={estado}
                onChange={(e) => actualizar(cambiarEstado, e.target.value)}
              >
                <option value="">Todos</option>
                {estados.map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </select>
            </label>
            {reparaciones && (
              <>
                <label>
                  Prioridad
                  <select
                    value={prioridad}
                    onChange={(e) =>
                      actualizar(cambiarPrioridad, e.target.value)
                    }
                  >
                    <option value="">Todas</option>
                    {["Alta", "Media", "Baja"].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Responsable
                  <select
                    value={responsable}
                    onChange={(e) =>
                      actualizar(cambiarResponsable, e.target.value)
                    }
                  >
                    <option value="">Todos</option>
                    {responsables.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
          <p className="note">
            El período corresponde a la fecha de{" "}
            {reparaciones ? "reporte del daño" : "llegada de la reserva"}.
          </p>
          <div className="botonera">
            <button className="btn" type="submit">
              Generar reporte
            </button>
            {puede("reportes", "exportar") && (
              <>
                <button
                  className="btn sm"
                  type="button"
                  disabled={!filas.length}
                  onClick={() => {
                    descargarCSV(tipo, rango, filas);
                    avisar({
                      texto: "CSV preparado · " + filas.length + " filas.",
                      alerta: false,
                    });
                  }}
                >
                  Exportar CSV
                </button>
                <button
                  className="btn sm"
                  type="button"
                  disabled={!generado || exportando}
                  onClick={exportarPDF}
                >
                  {exportando ? "Generando PDF…" : "Exportar a PDF"}
                </button>
              </>
            )}
          </div>
        </form>
        {mensaje && (
          <p role={mensaje.alerta ? "alert" : "status"}>{mensaje.texto}</p>
        )}
        {generado && (
          <>
            <h3>
              {tipo} · {filas.length} registros
            </h3>
            <Tabla
              columnas={COLUMNAS[tipo]}
              filas={filas}
              vacio="No se encontraron datos para los filtros seleccionados."
            />
          </>
        )}
      </section>
    </div>
  );
}
