import { useEffect, useState } from "react";
import { HABITACIONES, INC0, fecha } from "./datos";
import { Bd } from "./Ui";
import {
  Barra,
  Buscar,
  Campo,
  Detalle,
  Filtro,
  Formulario,
  Pie,
  Tabla,
  Ventana,
  ahora,
  coincide,
  momento,
} from "./servicios/Comun";

const ESTADOS = ["Reportado", "En reparación", "En revisión", "Finalizado"];
const LIMITE_FOTO = 5 * 1024 * 1024;
const AREAS = [
  "Recepción",
  "Spa",
  "Salón de eventos",
  "Restaurante",
  "Lavandería",
  "Bar",
];

// Prepara los incidentes de ejemplo para el primer uso.
export function incidentesIniciales() {
  return INC0.map((original, indice) => {
    const reporte = fecha(-indice - 2) + "T09:00";
    const estado = original.e === "Abierto" ? "Reportado" : original.e;
    return {
      ...original,
      e: estado,
      tipo: original.l.startsWith("Habitación") ? "Habitación" : "Área común",
      categoria: ["Climatización", "Agua", "Electricidad"][indice],
      departamento: "Mantenimiento",
      creado: reporte,
      reportante: "recepcion",
      responsable: indice ? "mantenimiento" : "",
      inicio: estado === "Reportado" ? "" : fecha(-indice - 2) + "T14:00",
      cierre: estado === "Finalizado" ? fecha(-1) + "T15:00" : "",
      fotos: [],
      historial: [
        { fecha: reporte, autor: "recepcion", texto: "Reporte de ejemplo" },
      ],
    };
  });
}

function Foto({ archivo }) {
  const [url, mostrar] = useState("");

  // Crea la vista previa de la foto y la libera al cerrar la ficha.
  useEffect(() => {
    const enlace = URL.createObjectURL(archivo);
    mostrar(enlace);
    return () => URL.revokeObjectURL(enlace);
  }, [archivo]);
  return (
    <figure>
      {url && <img src={url} alt={"Foto: " + archivo.name} />}
      <figcaption>{archivo.name}</figcaption>
    </figure>
  );
}

function Seguimiento({ incidente, cerrar, guardar }) {
  const [error, mostrarError] = useState("");
  const [revisando, cambiarRevision] = useState(false);

  function cancelar(evento) {
    if (revisando) {
      evento.preventDefault();
      return;
    }
    cerrar();
  }

  // Comprueba la evidencia antes de añadirla al historial.
  async function enviar(e) {
    e.preventDefault();
    if (revisando) return;

    const datos = new FormData(e.currentTarget);
    const texto = datos.get("observacion").trim();
    const fotos = datos.getAll("fotos").filter((archivo) => archivo.name);
    if (!texto) {
      mostrarError("Escriba una observación de seguimiento.");
      return;
    }

    mostrarError("");
    cambiarRevision(true);
    for (const archivo of fotos) {
      if (
        !["image/jpeg", "image/png"].includes(archivo.type) ||
        archivo.size > LIMITE_FOTO
      ) {
        mostrarError(
          archivo.name + ": adjunte una foto JPG o PNG de hasta 5 MB.",
        );
        cambiarRevision(false);
        return;
      }
      try {
        const imagen = await createImageBitmap(archivo);
        imagen.close();
      } catch {
        mostrarError("No se pudo leer la foto " + archivo.name + ".");
        cambiarRevision(false);
        return;
      }
    }

    const mensaje = guardar({ texto, fotos });
    if (mensaje) {
      mostrarError(mensaje);
      cambiarRevision(false);
    }
  }

  return (
    <Ventana
      titulo={"Registrar seguimiento · " + incidente.id}
      cerrar={cancelar}
    >
      <form onSubmit={enviar}>
        <div className="campos">
          <label className="ancho">
            Observación de seguimiento
            <textarea name="observacion" required rows="3" />
          </label>
          <label className="ancho">
            Fotos de avance (opcional, JPG o PNG de hasta 5 MB)
            <input
              name="fotos"
              type="file"
              accept="image/jpeg,image/png"
              multiple
            />
          </label>
        </div>
        <Pie
          accion="Guardar seguimiento"
          cerrar={cancelar}
          error={error}
          ocupado={revisando}
        />
      </form>
    </Ventana>
  );
}

function Reportar({ cerrar, guardar, habitaciones }) {
  const [tipo, elegirTipo] = useState("Habitación");
  const [error, avisar] = useState("");

  // Revisa la descripción y las fotos antes de guardar el daño.
  function enviar(e) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    const descripcion = datos.get("descripcion").trim();
    if (!descripcion) {
      avisar("Describa el daño antes de guardar.");
      return;
    }
    const fotos = datos.getAll("fotos").filter((f) => f.name);
    if (fotos.some((f) => !["image/png", "image/jpeg"].includes(f.type))) {
      avisar("Use fotografías JPG o PNG.");
      return;
    }
    guardar({
      l: datos.get("ubicacion"),
      d: descripcion,
      p: datos.get("prioridad"),
      tipo,
      categoria: datos.get("categoria"),
      departamento: datos.get("departamento"),
      fotos,
    });
  }

  return (
    <Ventana titulo="Reportar daño" cerrar={cerrar}>
      <form onSubmit={enviar}>
        <div className="campos">
          <label>
            Tipo de ubicación
            <select value={tipo} onChange={(e) => elegirTipo(e.target.value)}>
              <option>Habitación</option>
              <option>Área común</option>
            </select>
          </label>
          <Campo
            key={tipo}
            titulo="Ubicación"
            n="ubicacion"
            opciones={
              tipo === "Habitación"
                ? habitaciones.map((h) => "Habitación " + h.numero)
                : AREAS
            }
          />
          <Campo
            titulo="Categoría"
            n="categoria"
            opciones={[
              "Electricidad",
              "Agua",
              "Climatización",
              "Mobiliario",
              "Otro",
            ]}
          />
          <Campo
            titulo="Departamento de atención"
            n="departamento"
            opciones={["Mantenimiento"]}
            v="Mantenimiento"
          />
          <Campo
            titulo="Prioridad"
            n="prioridad"
            opciones={["Baja", "Media", "Alta"]}
            v="Media"
          />
          <label className="ancho">
            Descripción del daño
            <textarea name="descripcion" required rows="3" />
          </label>
          <label className="ancho">
            Fotos del daño (opcional)
            <input
              name="fotos"
              type="file"
              accept="image/jpeg,image/png"
              multiple
            />
          </label>
        </div>
        <Pie accion="Registrar daño" cerrar={cerrar} error={error} />
      </form>
    </Ventana>
  );
}

export default function Mantenimiento({
  incidentes,
  guardarIncidentes,
  habitaciones = HABITACIONES,
  cuenta,
  cuentas,
  permisosDe,
  puede,
}) {
  const [busqueda, buscar] = useState("");
  const [estado, filtrar] = useState("");
  const [dialogo, abrir] = useState(null);
  const [aviso, avisar] = useState("");

  const actual = incidentes.find((i) => i.id === dialogo?.id);
  const tecnicos = cuentas.filter((c) =>
    permisosDe(c, "mantenimiento", "reparar"),
  );
  const permitido = (accion) => puede("mantenimiento", accion);
  const puedeSeguir = (incidente) =>
    incidente.e !== "Finalizado" &&
    (permitido("revisar") ||
      (permitido("reparar") && incidente.responsable === cuenta.u));
  const cerrar = () => abrir(null);
  const lista = incidentes.filter(
    (i) =>
      (!estado || i.e === estado) &&
      coincide(busqueda, i.id, i.l, i.d, i.responsable),
  );

  // Crea el incidente con su primer registro en el historial.
  function registrar(datos) {
    if (!permitido("crear")) return;
    const numero =
      Math.max(0, ...incidentes.map((i) => Number(i.id.split("-")[1]) || 0)) +
      1;
    const id = "INC-" + String(numero).padStart(6, "0");
    const creado = ahora();

    guardarIncidentes([
      {
        ...datos,
        id,
        e: "Reportado",
        creado,
        reportante: cuenta.u,
        responsable: "",
        cierre: "",
        historial: [
          { fecha: creado, autor: cuenta.u, texto: "Daño reportado" },
        ],
      },
      ...incidentes,
    ]);

    buscar("");
    filtrar("");
    cerrar();
    avisar("Incidente registrado · " + id);
  }

  function registrarSeguimiento({ texto, fotos }) {
    if (!actual || !puedeSeguir(actual)) {
      return "La atención ya está cerrada o no tiene permiso para agregar seguimiento.";
    }
    const entrada = {
      texto,
      fotos,
      fecha: ahora(),
      autor: cuenta.u,
      etapa: actual.e,
      ciclo: actual.ciclo ?? 1,
    };
    guardarIncidentes((listaActual) =>
      listaActual.map((incidente) =>
        incidente === actual
          ? { ...incidente, historial: [...incidente.historial, entrada] }
          : incidente,
      ),
    );
    abrir({ id: actual.id, paso: "Detalle" });
    avisar(actual.id + " · Observación guardada.");
  }

  // Comprueba que el usuario pueda dar el siguiente paso.
  function avanzar(datos) {
    if (!actual) return "Este incidente ya no está disponible.";
    const paso = dialogo.paso;
    const tecnicoAsignado =
      permitido("reparar") && actual.responsable === cuenta.u;
    const instante = ahora();
    let cambios;
    let texto;
    let ciclo = actual.ciclo ?? 1;

    switch (paso) {
      case "Asignar técnico":
        if (
          actual.e !== "Reportado" ||
          !permitido("asignar") ||
          !tecnicos.some((t) => t.u === datos.tecnico)
        ) {
          return "Revise la asignación.";
        }
        cambios = { responsable: datos.tecnico };
        texto = "Asignado a " + datos.tecnico;
        break;

      case "Iniciar reparación":
        if (actual.e !== "Reportado" || !tecnicoAsignado) {
          return "Solo el técnico asignado puede iniciar la reparación.";
        }
        cambios = { e: "En reparación", inicio: instante };
        texto = "Reparación iniciada";
        break;

      case "Enviar a revisión":
        if (actual.e !== "En reparación" || !tecnicoAsignado) {
          return "Revise el responsable y el estado.";
        }
        cambios = { e: "En revisión" };
        texto = "Trabajo: " + datos.trabajo + ". Prueba: " + datos.prueba;
        break;

      case "Verificar reparación":
        if (actual.e !== "En revisión" || !permitido("revisar")) {
          return "La reparación requiere un encargado autorizado.";
        }
        cambios =
          datos.decision === "Aprobar"
            ? { e: "Finalizado", cierre: instante }
            : { e: "En reparación" };
        texto = datos.decision + " · " + datos.resultado;
        break;

      case "Reabrir incidente":
        if (!permitido("reabrir") || actual.e !== "Finalizado") {
          return "Solo se puede reabrir un incidente finalizado con el permiso correspondiente.";
        }
        if (!datos.motivo.trim()) return "Escriba el motivo de reapertura.";

        // Guarda los datos del ciclo cerrado antes de iniciar uno nuevo.
        cambios = {
          ciclo: ciclo + 1,
          ciclos: [
            ...(actual.ciclos ?? []),
            {
              numero: ciclo,
              responsable: actual.responsable,
              inicio: actual.inicio,
              cierre: actual.cierre,
            },
          ],
          e: "Reportado",
          responsable: "",
          inicio: "",
          cierre: "",
        };
        ciclo = cambios.ciclo;
        texto = "Reapertura: " + datos.motivo;
        break;

      default:
        return "Acción desconocida.";
    }

    guardarIncidentes((listaActual) =>
      listaActual.map((i) =>
        i !== actual
          ? i
          : {
              ...i,
              ...cambios,
              historial: [
                ...i.historial,
                {
                  fecha: instante,
                  autor: cuenta.u,
                  etapa: cambios.e || i.e,
                  ciclo,
                  texto,
                },
              ],
            },
      ),
    );

    if (paso === "Reabrir incidente") {
      filtrar("");
      abrir({ id: actual.id, paso: "Detalle" });
    } else {
      cerrar();
    }
    avisar(actual.id + " · " + texto);
  }

  // Muestra solo los pasos disponibles para este usuario.
  function acciones(i) {
    const pasos = [];
    if (i.e === "Reportado" && permitido("asignar"))
      pasos.push("Asignar técnico");
    if (i.responsable === cuenta.u && permitido("reparar")) {
      if (i.e === "Reportado") pasos.push("Iniciar reparación");
      if (i.e === "En reparación") pasos.push("Enviar a revisión");
    }
    if (i.e === "En revisión" && permitido("revisar"))
      pasos.push("Verificar reparación");
    if (puedeSeguir(i)) pasos.push("Registrar seguimiento");
    if (i.e === "Finalizado" && permitido("reabrir"))
      pasos.push("Reabrir incidente");
    return (
      <div className="acciones">
        {pasos.map((paso) => (
          <button
            key={paso}
            className="btn sm"
            onClick={() => abrir({ id: i.id, paso })}
          >
            {paso}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="hotel">
      <section className="card">
        <Barra
          titulo="Incidentes"
          cantidad={lista.length}
          nuevo={permitido("crear") && "Reportar daño"}
          abrir={() => abrir({ paso: "Nuevo" })}
        >
          <Buscar
            texto="Buscar por código, ubicación, daño o técnico"
            valor={busqueda}
            cambiar={buscar}
          />
          <Filtro
            todos="Todos los estados"
            opciones={ESTADOS}
            valor={estado}
            cambiar={filtrar}
          />
        </Barra>
        {aviso && (
          <p className="msg" role="status">
            {aviso}
          </p>
        )}
        <Tabla
          columnas={[
            "Incidente",
            "Ubicación y daño",
            "Prioridad",
            "Responsable",
            "Estado",
            "Acciones",
          ]}
          filas={lista.map((i) => [
            <button
              className="codigo"
              onClick={() => abrir({ id: i.id, paso: "Detalle" })}
            >
              {i.id}
            </button>,
            <>
              {i.l}
              <span className="detalle">{i.d}</span>
            </>,
            i.p,
            i.responsable || "Sin asignar",
            <Bd t={i.e} />,
            acciones(i),
          ])}
        />
        {dialogo?.paso === "Nuevo" && (
          <Reportar
            habitaciones={habitaciones}
            cerrar={cerrar}
            guardar={registrar}
          />
        )}
        {actual &&
          (dialogo.paso === "Detalle" ? (
            <Detalle
              titulo={actual.id}
              cerrar={cerrar}
              datos={{
                Ubicación: actual.l,
                Descripción: actual.d,
                Categoría: actual.categoria,
                Prioridad: actual.p,
                Estado: actual.e,
                "Ciclo actual": actual.ciclo ?? 1,
                Reportante: actual.reportante,
                Responsable: actual.responsable || "Sin asignar",
                Departamento: actual.departamento,
                Reportado: momento(actual.creado),
                Inicio: actual.inicio && momento(actual.inicio),
                Cierre: actual.cierre && momento(actual.cierre),
              }}
            >
              {actual.ciclos?.length > 0 && (
                <>
                  <h3>Ciclos anteriores</h3>
                  <Tabla
                    columnas={["Ciclo", "Responsable", "Inicio", "Cierre"]}
                    filas={actual.ciclos.map((ciclo) => [
                      ciclo.numero,
                      ciclo.responsable || "Sin asignar",
                      momento(ciclo.inicio),
                      momento(ciclo.cierre),
                    ])}
                  />
                </>
              )}
              <h3>Historial</h3>
              <ol>
                {actual.historial.map((h, i) => (
                  <li key={i}>
                    Ciclo {h.ciclo ?? 1} · {momento(h.fecha)} · {h.autor}
                    {h.etapa && " · " + h.etapa} · {h.texto}
                    {h.fotos?.map((foto, indice) => (
                      <Foto key={indice} archivo={foto} />
                    ))}
                  </li>
                ))}
              </ol>
              <h3>Fotos del reporte inicial</h3>
              {actual.fotos.length ? (
                actual.fotos.map((f, i) => <Foto key={i} archivo={f} />)
              ) : (
                <p>Sin evidencia fotográfica.</p>
              )}
            </Detalle>
          ) : dialogo.paso === "Registrar seguimiento" ? (
            <Seguimiento
              incidente={actual}
              cerrar={cerrar}
              guardar={registrarSeguimiento}
            />
          ) : (
            <Formulario
              titulo={dialogo.paso + " · " + actual.id}
              accion="Confirmar"
              cerrar={cerrar}
              guardar={avanzar}
            >
              {dialogo.paso === "Asignar técnico" && (
                <Campo
                  titulo="Técnico responsable"
                  n="tecnico"
                  v={actual.responsable}
                  opciones={tecnicos.map((t) => ({ id: t.u, nombre: t.n }))}
                  ancho
                />
              )}
              {dialogo.paso === "Iniciar reparación" && (
                <p className="ancho">
                  Registrar inicio de la reparación en {actual.l}.
                </p>
              )}
              {dialogo.paso === "Enviar a revisión" && (
                <>
                  <Campo titulo="Trabajo realizado" n="trabajo" ancho />
                  <Campo titulo="Prueba de la solución" n="prueba" ancho />
                </>
              )}
              {dialogo.paso === "Verificar reparación" && (
                <>
                  <Campo
                    titulo="Decisión"
                    n="decision"
                    opciones={["Aprobar", "Devolver"]}
                  />
                  <Campo
                    titulo="Resultado de la verificación"
                    n="resultado"
                    ancho
                  />
                </>
              )}
              {dialogo.paso === "Reabrir incidente" && (
                <>
                  <p className="ancho">
                    Reabra el incidente si volvió a ocurrir el mismo daño. Si es
                    otro problema, registre un daño nuevo.
                  </p>
                  <Campo
                    titulo="Motivo de reapertura"
                    n="motivo"
                    maxLength={500}
                    ancho
                  />
                </>
              )}
            </Formulario>
          ))}
      </section>
    </div>
  );
}
