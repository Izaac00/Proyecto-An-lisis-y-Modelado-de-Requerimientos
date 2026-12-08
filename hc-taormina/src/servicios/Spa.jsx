import { useState } from "react";
import { CITAS, HORARIO, TRATAMIENTOS, fecha } from "../datos";
import { Bd } from "../Ui";
import {
  useDatos,
  Barra,
  Buscar,
  Filtro,
  Tabla,
  Pie,
  Ventana,
  Cliente,
  codigo,
  coincide,
  normalizar,
  minutos,
  reloj,
  pasado,
  mostrarFecha,
  reemplazar,
} from "./Comun";

function hora12(hora) {
  const [h, m] = hora.split(":");
  return (Number(h) % 12 || 12) + ":" + m + (Number(h) < 12 ? " AM" : " PM");
}

function intervalo(hora, duracion) {
  return hora12(hora) + " – " + hora12(reloj(minutos(hora) + duracion));
}

import {
  Campo,
  Formulario,
  Detalle,
  Historial,
  Periodo,
  enPeriodo,
  momento,
  ahora,
  guardarItem,
  telefonoValido,
  correoValido,
} from "./Comun";

const activos = ["Confirmada", "Cliente presente", "En atención"];
const costo = (c) => c.moneda + " " + c.total.toLocaleString("es-CR");
function agenda(h, dia) {
  const turno = h.turnos?.find(
    (t) =>
      dia >= t.desde &&
      dia <= t.hasta &&
      +t.dia === new Date(dia + "T12:00").getDay(),
  );
  return turno || h;
}
// Busca el menor número de cupos libres durante toda la cita.
function plazas(h, dia, citas, inicio, fin) {
  const turno = agenda(h, dia);
  if (inicio < minutos(turno.inicio) || fin > minutos(turno.fin)) return 0;
  if (
    h.cierres?.some(
      (c) =>
        c.desde < dia + "T" + reloj(fin) && dia + "T" + reloj(inicio) < c.hasta,
    )
  )
    return 0;
  const puntos = [
    inicio,
    ...citas.map((x) => minutos(x.hora)).filter((t) => t > inicio && t < fin),
  ];
  return Math.min(
    ...puntos.map(
      (t) =>
        turno.cupos -
        citas.reduce((n, x) => {
          const a = minutos(x.hora);
          return n + (a <= t && t < a + x.minutos ? x.personas : 0);
        }, 0),
    ),
  );
}

export default function Spa({ sesion, admin, res, log, personas }) {
  const [citas, guardar] = useDatos(sesion, "spa", CITAS);
  const [horario, definir] = useDatos(sesion, "horario", HORARIO);
  const [servicios, actualizar] = useDatos(sesion, "servicios", TRATAMIENTOS);
  const [busqueda, buscar] = useState("");
  const [estado, filtrar] = useState("");
  const [rango, periodo] = useState(["", ""]);
  const [modal, abrir] = useState("");
  const [citaSeleccionada, elegir] = useState({});
  const [aviso, informar] = useState("");

  function mostrar(v, item = {}) {
    abrir(v);
    elegir(item);
  }

  function cerrar() {
    abrir("");
  }
  const lista = citas.filter(
    (c) =>
      (!estado || c.estado === estado) &&
      enPeriodo(rango, c.dia) &&
      coincide(busqueda, c.nombre, c.id, ...c.servicios),
  );
  const oferta = servicios.filter((s) => s.activo);

  function nueva(cliente) {
    mostrar("Cita", {
      cliente,
      canal: cliente ? "Web" : "Presencial",
      dia: rango[0] || fecha(1),
      personas: 1,
      nombre: "",
      hora: "",
      servicios: oferta.length ? [oferta[0].nombre] : [],
      estado: "Confirmada",
    });
  }

  // Guarda la cita y deja el cambio en la bitácora.
  function registrar(c, accion) {
    const registro = { ...c, id: c.id || codigo("SPA", citas), cliente: false };
    guardar(
      guardarItem(citas, registro).sort((a, b) =>
        (b.dia + b.hora).localeCompare(a.dia + a.hora),
      ),
    );
    const resumen =
      mostrarFecha(c.dia) +
      " · " +
      intervalo(c.hora, c.minutos) +
      " · " +
      c.personas +
      " pers. · " +
      costo(c);
    const cambio = accion || (c.id ? "Cita reprogramada" : "Cita confirmada");
    log(
      registro.id,
      cambio,
      resumen + (c.motivo ? " · " + c.motivo : ""),
      c.cliente ? "Web" : undefined,
    );
    informar(registro.id + " · " + cambio + " · " + resumen);
    cerrar();
    buscar("");
    filtrar("");
    periodo(["", ""]);
  }

  function transicion(d) {
    if (modal === "Cancelar") {
      if (!d.verificada) {
        registrar(
          {
            ...citaSeleccionada,
            revision: true,
            motivo: d.motivo || "Plazo por verificar",
          },
          "Solicitud en revisión, cupo conservado",
        );
        return;
      }
      registrar(
        {
          ...citaSeleccionada,
          estado: "Cancelada",
          revision: false,
          motivo: d.motivo,
          cancelada: ahora(),
        },
        "Cita cancelada",
      );
      return;
    }
    const campo =
      modal === "Llegada"
        ? "llegada"
        : modal === "Iniciar"
          ? "inicioReal"
          : "finReal";
    if (
      d.real > ahora() ||
      d.real.slice(0, 10) !== citaSeleccionada.dia ||
      d.real <
        (citaSeleccionada.inicioReal ||
          citaSeleccionada.llegada ||
          citaSeleccionada.dia) ||
      d.real === citaSeleccionada.inicioReal
    )
      return "Revise el día y el orden de las horas reales.";
    const siguiente = {
      Llegada: "Cliente presente",
      Iniciar: "En atención",
      Finalizar: "Finalizada",
    }[modal];
    registrar(
      { ...citaSeleccionada, [campo]: d.real, estado: siguiente },
      siguiente,
    );
  }

  function acciones(c, web = false) {
    const futura = c.estado === "Confirmada" && !pasado(c.dia, c.hora);
    return (
      <div className="acciones">
        {futura && (
          <button
            className="btn sm"
            onClick={() => mostrar("Cita", { ...c, cliente: web })}
          >
            Editar
          </button>
        )}
        {futura && (admin || web) && (
          <button
            className="btn sm cancelar"
            onClick={() => mostrar("Cancelar", { ...c, cliente: web })}
          >
            Cancelar
          </button>
        )}
        {!web && c.dia === fecha() && activos.includes(c.estado) && (
          <button
            className="btn sm"
            onClick={() =>
              mostrar(
                ["Llegada", "Iniciar", "Finalizar"][activos.indexOf(c.estado)],
                c,
              )
            }
          >
            {
              ["Confirmar llegada", "Iniciar", "Finalizar"][
                activos.indexOf(c.estado)
              ]
            }
          </button>
        )}
      </div>
    );
  }
  return (
    <section className="card">
      <Barra
        titulo="Citas de spa"
        cantidad={lista.length}
        nuevo="Nueva cita"
        abrir={() => nueva(false)}
      >
        <Buscar
          texto="Cliente, código o tratamiento"
          valor={busqueda}
          cambiar={buscar}
        />
        <Filtro
          valor={estado}
          cambiar={filtrar}
          todos="Todos los estados"
          opciones={[...activos, "Finalizada", "Cancelada"]}
        />
        <Periodo valor={rango} cambiar={periodo} />
      </Barra>
      <div className="botonera">
        <button className="btn sm" onClick={() => nueva(true)}>
          Vista del cliente
        </button>
        <button className="btn sm" onClick={() => mostrar("Acceso")}>
          Mis citas
        </button>
        {admin && (
          <button className="btn sm" onClick={() => mostrar("Config")}>
            Servicios y horario
          </button>
        )}
      </div>
      {aviso && (
        <p className="msg" role="status">
          {aviso}
        </p>
      )}
      <Tabla
        columnas={[
          "Cita",
          "Cliente",
          "Tratamiento",
          "Fecha y hora",
          "Estado",
          "Acciones",
        ]}
        filas={lista.map((c) => [
          <button className="codigo" onClick={() => mostrar("Detalle", c)}>
            {c.id}
          </button>,
          <>
            {c.nombre}
            <span className="detalle">
              {c.personas} pers. · {c.canal}
            </span>
          </>,
          <>
            {c.servicios.join(" + ")}
            <span className="detalle">
              {c.minutos} min · {costo(c)}
            </span>
          </>,
          <>
            {mostrarFecha(c.dia)}
            <span className="detalle turnoSpa">
              {intervalo(c.hora, c.minutos)}
            </span>
          </>,
          <>
            <Bd t={c.estado} />
            {c.revision && <span className="detalle">Revisar cancelación</span>}
          </>,
          acciones(c),
        ])}
      />
      <p className="note">
        Horario habitual de {hora12(horario.inicio)} a {hora12(horario.fin)} ·{" "}
        {horario.cupos} puestos compartidos
      </p>
      {modal === "Cita" && (
        <Cita
          actual={citaSeleccionada}
          servicios={oferta}
          {...{ citas, horario, registrar, cerrar, res, personas }}
        />
      )}
      {modal === "Acceso" && (
        <Formulario
          titulo="Mis citas de spa"
          cerrar={cerrar}
          accion="Consultar"
          guardar={(d) => {
            const c = citas.find(
              (c) =>
                c.id === d.codigo.toUpperCase() &&
                c.correo.toLowerCase() === d.correo.toLowerCase(),
            );
            if (!c) return "Verifique el código y el correo asociado.";
            mostrar("Detalle", { ...c, cliente: true });
          }}
        >
          <Campo titulo="Código de cita" n="codigo" />
          <Campo titulo="Correo electrónico" n="correo" tipo="email" />
          <p className="note ancho">
            Verificación simulada con los datos de la cita.
          </p>
        </Formulario>
      )}
      {modal === "Detalle" && (
        <Detalle
          cerrar={cerrar}
          titulo={citaSeleccionada.id + " · " + citaSeleccionada.estado}
          datos={{
            Cliente: citaSeleccionada.nombre,
            Contacto:
              citaSeleccionada.correo + " · " + citaSeleccionada.telefono,
            Tratamientos: citaSeleccionada.servicios.join(", "),
            Fecha: mostrarFecha(citaSeleccionada.dia),
            Horario: intervalo(citaSeleccionada.hora, citaSeleccionada.minutos),
            Personas: citaSeleccionada.personas,
            Importe: costo(citaSeleccionada),
            Reserva: citaSeleccionada.referencia,
            Llegada: momento(citaSeleccionada.llegada),
            Inicio: momento(citaSeleccionada.inicioReal),
            Fin: momento(citaSeleccionada.finReal),
            Motivo: citaSeleccionada.motivo,
          }}
        >
          {citaSeleccionada.cliente ? (
            acciones(citaSeleccionada, true)
          ) : (
            <Historial sesion={sesion} id={citaSeleccionada.id} />
          )}
        </Detalle>
      )}
      {["Cancelar", "Llegada", "Iniciar", "Finalizar"].includes(modal) && (
        <Formulario
          titulo={modal + " · " + citaSeleccionada.id}
          cerrar={cerrar}
          accion="Confirmar"
          guardar={transicion}
        >
          <div className="resumen ancho">
            {citaSeleccionada.nombre} · {mostrarFecha(citaSeleccionada.dia)} ·{" "}
            {intervalo(citaSeleccionada.hora, citaSeleccionada.minutos)}
          </div>
          {modal === "Cancelar" ? (
            <>
              <Campo
                titulo="Motivo de cancelación o revisión"
                n="motivo"
                ancho
              />
              <label className="opcion ancho">
                <input type="checkbox" name="verificada" />
                Plazo y condiciones de cancelación verificados
              </label>
              <p className="note ancho">
                Sin verificación, la solicitud queda en revisión y conserva las
                plazas.
              </p>
            </>
          ) : (
            <Campo
              titulo="Fecha y hora real"
              n="real"
              tipo="datetime-local"
              v={ahora()}
              ancho
            />
          )}
        </Formulario>
      )}
      {modal === "Config" && (
        <Configuracion
          {...{ horario, servicios, cerrar, citas, log, definir, actualizar }}
        />
      )}
    </section>
  );
}

function Cita({
  actual,
  citas,
  servicios,
  horario,
  registrar,
  cerrar,
  res,
  personas,
}) {
  const [cita, cambiar] = useState({
    ...actual,
    servicios: actual.servicios.filter((n) =>
      servicios.some((s) => s.nombre === n),
    ),
  });
  const [error, indicar] = useState("");
  const seleccion = servicios.filter((s) => cita.servicios.includes(s.nombre));
  const total =
    seleccion.reduce((n, s) => n + s.precio, 0) * Number(cita.personas);
  const duracion = seleccion.reduce((s, t) => s + t.minutos, 0);
  const ocupadas = citas.filter(
    (x) =>
      x.id !== actual.id && x.dia === cita.dia && activos.includes(x.estado),
  );
  const turno = agenda(horario, cita.dia);
  const apertura = minutos(turno.inicio);
  const cierre = minutos(turno.fin);
  const libres = (t, d) => plazas(horario, cita.dia, ocupadas, t, t + d);

  // Comprueba si hay cupo para completar todos los tratamientos.
  function estadoInicio(t) {
    if (
      !cita.dia ||
      !duracion ||
      !(+cita.personas > 0) ||
      t < apertura ||
      t >= cierre ||
      pasado(cita.dia, reloj(t)) ||
      libres(t, 1) < +cita.personas
    )
      return "bloqueado";
    return libres(t, duracion) < +cita.personas ? "insuficiente" : "libre";
  }
  const horas = [];
  const inicio = cita.hora ? minutos(cita.hora) : -1;
  const seleccionValida =
    inicio >= apertura && estadoInicio(inicio) === "libre";
  for (let t = apertura; duracion && cita.dia && t < cierre; t += 15) {
    const estado = estadoInicio(t);
    const dentro = seleccionValida && t > inicio && t < inicio + duracion;
    horas.push({ hora: reloj(t), estado, dentro });
  }

  function enviar(e) {
    e.preventDefault();
    if (!cita.nombre.trim()) return indicar("Indique el nombre del cliente.");
    if (!duracion) return indicar("Seleccione al menos un tratamiento.");
    if (!cita.hora || estadoInicio(inicio) !== "libre")
      return indicar(
        "Seleccione un inicio con tiempo disponible para toda la cita.",
      );
    if (cita.id && pasado(actual.dia, actual.hora))
      return indicar("La hora original ya pasó.");
    if (
      !telefonoValido(cita.telefono || "") ||
      !correoValido(cita.correo || "")
    )
      return indicar(
        "Verifique el correo y teléfono. Use 8888-8888 o +50688888888.",
      );
    if (seleccion.some((s) => s.moneda !== seleccion[0].moneda))
      return indicar(
        "Reserve por separado los tratamientos con moneda diferente.",
      );
    registrar({
      ...cita,
      nombre: cita.nombre.trim(),
      minutos: duracion,
      servicios: seleccion.map((s) => s.nombre),
      total,
      moneda: seleccion[0].moneda,
      personas: +cita.personas,
    });
  }
  return (
    <Ventana
      titulo={
        cita.cliente
          ? "Reservá tu cita de spa"
          : cita.id
            ? "Editar " + cita.id
            : "Nueva cita de spa"
      }
      cerrar={cerrar}
    >
      <form onSubmit={enviar}>
        <div className="campos">
          {cita.cliente ? (
            <label>
              Nombre completo
              <input
                required
                maxLength={80}
                value={cita.nombre}
                onChange={(e) => cambiar({ ...cita, nombre: e.target.value })}
              />
            </label>
          ) : (
            <Cliente
              nombre={cita.nombre}
              cambiar={(nombre) => {
                const p = personas.find((p) => p.nombre === nombre);
                cambiar({
                  ...cita,
                  nombre,
                  correo: p?.correo || "",
                  telefono: p?.telefono || "",
                });
              }}
            />
          )}
          <label>
            Fecha
            <input
              required
              type="date"
              min={fecha()}
              value={cita.dia}
              onChange={(e) =>
                cambiar({ ...cita, dia: e.target.value, hora: "" })
              }
            />
          </label>
          <label>
            Correo electrónico
            <input
              required
              type="email"
              value={cita.correo || ""}
              onChange={(e) => cambiar({ ...cita, correo: e.target.value })}
            />
          </label>
          <label>
            Teléfono
            <input
              required
              type="tel"
              placeholder="8888-8888"
              value={cita.telefono || ""}
              onChange={(e) => cambiar({ ...cita, telefono: e.target.value })}
            />
          </label>
          <label>
            Personas
            <input
              type="number"
              min="1"
              required
              value={cita.personas}
              onChange={(e) =>
                cambiar({ ...cita, personas: e.target.value, hora: "" })
              }
            />
          </label>
          {!cita.cliente && (
            <>
              <label>
                Canal
                <select
                  value={cita.canal}
                  onChange={(e) => cambiar({ ...cita, canal: e.target.value })}
                >
                  <option>Presencial</option>
                  <option>Teléfono</option>
                  <option>Web</option>
                </select>
              </label>
              <label className="ancho">
                Reserva asociada
                <select
                  value={cita.referencia || ""}
                  onChange={(e) =>
                    cambiar({ ...cita, referencia: e.target.value })
                  }
                >
                  <option value="">Sin hospedaje</option>
                  {res
                    .filter((z) => ["Confirmada", "En estadía"].includes(z.e))
                    .map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.id} · {z.g}
                      </option>
                    ))}
                </select>
              </label>
            </>
          )}
        </div>
        <fieldset>
          <legend>Tratamientos</legend>
          {servicios.map((s) => (
            <label className="opcion" key={s.nombre}>
              <input
                type="checkbox"
                checked={cita.servicios.includes(s.nombre)}
                onChange={(e) =>
                  cambiar({
                    ...cita,
                    hora: "",
                    servicios: e.target.checked
                      ? [...cita.servicios, s.nombre]
                      : cita.servicios.filter((n) => n !== s.nombre),
                  })
                }
              />
              <span title={s.descripcion}>
                {s.nombre} · {s.minutos} min · {s.moneda}{" "}
                {s.precio.toLocaleString("es-CR")}
              </span>
            </label>
          ))}
        </fieldset>
        <strong>Hora de inicio</strong>
        {!duracion ? (
          <p className="note">
            Seleccione un tratamiento para consultar horarios.
          </p>
        ) : !horas.some((h) => h.estado === "libre") ? (
          <p className="note">
            Sin horarios disponibles. Pruebe otra fecha o servicio.
          </p>
        ) : (
          <>
            <div className="leyendaSpa">
              <span>Inicio disponible</span>
              <span className="inicioSpa">Inicio elegido</span>
              <span className="tramoSpa">Durante la cita</span>
              <span className="sinCupo">No disponible</span>
              <span className="insuficiente">
                Tiempo insuficiente para iniciar
              </span>
            </div>
            <div className="horas">
              {horas.map((h) => {
                if (h.dentro && h.estado !== "libre") {
                  return (
                    <span
                      key={h.hora}
                      className="tramoSpa"
                      title="Incluido en la cita elegida"
                    >
                      {hora12(h.hora)}
                    </span>
                  );
                }
                const motivo =
                  h.estado === "insuficiente"
                    ? "No caben los " + duracion + " minutos desde esta hora"
                    : "Hora no disponible";
                return (
                  <button
                    type="button"
                    className={"btn sm " + (h.dentro ? "tramoSpa" : h.estado)}
                    key={h.hora}
                    disabled={h.estado !== "libre"}
                    aria-pressed={seleccionValida && h.hora === cita.hora}
                    title={
                      h.estado === "libre"
                        ? intervalo(h.hora, duracion) +
                          " · " +
                          libres(minutos(h.hora), duracion) +
                          " plazas libres"
                        : motivo
                    }
                    onClick={() => {
                      cambiar({ ...cita, hora: h.hora });
                      indicar("");
                    }}
                  >
                    {hora12(h.hora)}
                  </button>
                );
              })}
            </div>
          </>
        )}
        <div className="resumen" aria-live="polite">
          {seleccionValida && (
            <strong className="turnoSpa">
              {intervalo(cita.hora, duracion)} ·{" "}
            </strong>
          )}
          {duracion} min
          <span className="detalle">
            {seleccion[0]?.moneda} {total.toLocaleString("es-CR")} en total{" "}
            {seleccionValida &&
              " · " + libres(inicio, duracion) + " plazas disponibles"}{" "}
            · Sin hospedaje obligatorio.
          </span>
        </div>
        <Pie
          cerrar={cerrar}
          accion={cita.id ? "Guardar cambios" : "Reservar cita"}
          error={error}
        />
      </form>
    </Ventana>
  );
}

function HoraConfig({ etiqueta, nombre, valor }) {
  const opciones = Array.from({ length: 96 }, (_, i) => reloj(i * 15));
  if (!opciones.includes(valor)) opciones.push(valor);
  return (
    <label>
      {etiqueta}
      <select name={nombre} defaultValue={valor}>
        {opciones.sort().map((h) => (
          <option key={h} value={h}>
            {hora12(h)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Configuracion({
  horario,
  servicios,
  cerrar,
  citas,
  log,
  definir,
  actualizar,
}) {
  const [vista, ir] = useState("Tratamientos");
  const [tratamientoSeleccionado, editar] = useState(null);
  const [mensaje, avisar] = useState("");
  const turnos = horario.turnos || [];
  const cierres = horario.cierres || [];
  const dias = [
    "Domingo",
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
  ];

  function servicio(d) {
    if (
      servicios.some(
        (s) =>
          s.id !== tratamientoSeleccionado.id &&
          normalizar(s.nombre) === normalizar(d.nombre),
      )
    )
      return "Nombre de tratamiento repetido.";
    const item = {
      ...d,
      id: tratamientoSeleccionado.id || codigo("SER", servicios),
      activo: !!d.activo,
      minutos: +d.minutos,
      precio: +d.precio,
    };
    if (
      item.activo &&
      item.minutos > minutos(horario.fin) - minutos(horario.inicio)
    )
      return "El tratamiento no cabe en el horario habitual.";
    actualizar(guardarItem(servicios, item));
    log(
      item.id,
      "Tratamiento",
      item.nombre + " · " + (item.activo ? "Activo" : "Inactivo"),
    );
    editar(null);
  }

  function aplicar(h) {
    const vigentes = citas.filter(
      (c) => activos.includes(c.estado) && c.dia >= fecha(),
    );
    const afectadas = vigentes.filter(
      (c) =>
        plazas(
          h,
          c.dia,
          vigentes.filter((z) => z.id !== c.id && z.dia === c.dia),
          minutos(c.hora),
          minutos(c.hora) + c.minutos,
        ) < c.personas,
    );
    if (afectadas.length)
      return (
        "Reprograme primero " +
        afectadas
          .map(
            (c) =>
              c.id + " · " + hora12(c.hora) + " · " + c.personas + " pers.",
          )
          .join(", ")
      );
    definir(h);
    log("SPA", "Actualizar agenda", vista + " · " + h.cupos + " puestos");
    avisar("Agenda actualizada.");
    editar(null);
  }

  function horarioNuevo(d) {
    if (
      d.desde &&
      d.desde >= d.hasta &&
      (d.desde !== d.hasta || vista === "Cierres")
    )
      return "Revise el período.";
    if (vista === "Cierres")
      return aplicar({ ...horario, cierres: [...cierres, d] });
    if (d.inicio >= d.fin) return "La apertura debe ser anterior al cierre.";
    d.cupos = +d.cupos;
    if (vista === "Horario habitual") return aplicar({ ...horario, ...d });
    if (
      turnos.some(
        (t) => t.dia === d.dia && t.desde <= d.hasta && d.desde <= t.hasta,
      )
    )
      return "Ya hay un horario para ese día y período.";
    return aplicar({ ...horario, turnos: [...turnos, d] });
  }
  return (
    <Ventana titulo="Servicios y horario del spa" cerrar={cerrar}>
      <div className="botonera">
        {["Tratamientos", "Horario habitual", "Turnos", "Cierres"].map((v) => (
          <button
            className={"btn " + (vista === v ? "" : "sm")}
            key={v}
            onClick={() => {
              ir(v);
              avisar("");
            }}
          >
            {v}
          </button>
        ))}
      </div>
      {mensaje && (
        <p className="note" role="status">
          {mensaje}
        </p>
      )}
      {vista === "Tratamientos" ? (
        <Tabla
          columnas={["Servicio", "Duración", "Precio", "Estado", "Acción"]}
          filas={servicios.map((s) => [
            s.nombre,
            s.minutos + " min",
            s.moneda + " " + s.precio,
            s.activo ? "Activo" : "Inactivo",
            <button className="btn sm" onClick={() => editar(s)}>
              Editar
            </button>,
          ])}
        />
      ) : vista === "Horario habitual" ? (
        <p>
          {hora12(horario.inicio)} – {hora12(horario.fin)} · {horario.cupos}{" "}
          puestos compartidos entre tratamientos.
        </p>
      ) : (
        <Tabla
          columnas={["Período", "Detalle", "Acción"]}
          filas={(vista === "Turnos" ? turnos : cierres).map((t, i) => [
            t.desde.replace("T", " ") + " – " + t.hasta.replace("T", " "),
            t.motivo ||
              dias[t.dia] +
                " · " +
                hora12(t.inicio) +
                " – " +
                hora12(t.fin) +
                " · " +
                t.cupos +
                " plazas",
            <button
              className="btn sm"
              onClick={() => {
                const k = vista === "Turnos" ? "turnos" : "cierres";
                const aviso = aplicar({
                  ...horario,
                  [k]: horario[k].filter((_, j) => i !== j),
                });
                if (aviso) avisar(aviso);
              }}
            >
              Quitar
            </button>,
          ])}
          vacio="Sin excepciones al horario habitual."
        />
      )}
      <div className="botonera">
        <button className="btn" onClick={() => editar({})}>
          {
            {
              Tratamientos: "Nuevo tratamiento",
              "Horario habitual": "Editar horario",
              Turnos: "Nuevo turno",
              Cierres: "Nuevo cierre",
            }[vista]
          }
        </button>
      </div>
      {tratamientoSeleccionado && (
        <Formulario
          titulo={vista}
          cerrar={() => editar(null)}
          guardar={vista === "Tratamientos" ? servicio : horarioNuevo}
        >
          {vista === "Tratamientos" ? (
            <>
              <Campo
                titulo="Tratamiento"
                n="nombre"
                v={tratamientoSeleccionado.nombre}
              />
              <Campo
                titulo="Minutos"
                n="minutos"
                tipo="number"
                min="1"
                v={tratamientoSeleccionado.minutos}
              />
              <Campo
                titulo="Descripción"
                n="descripcion"
                v={tratamientoSeleccionado.descripcion}
                ancho
              />
              <Campo
                titulo="Precio por persona"
                tipo="number"
                min="0"
                step="0.01"
                n="precio"
                v={tratamientoSeleccionado.precio}
              />
              <Campo
                titulo="Moneda"
                n="moneda"
                opciones={["CRC", "USD"]}
                v={tratamientoSeleccionado.moneda || "CRC"}
              />
              <label className="opcion">
                <input
                  type="checkbox"
                  name="activo"
                  defaultChecked={tratamientoSeleccionado.activo !== false}
                />
                Activo
              </label>
            </>
          ) : vista === "Cierres" ? (
            <>
              <Campo titulo="Desde" n="desde" tipo="datetime-local" />
              <Campo titulo="Hasta" n="hasta" tipo="datetime-local" />
              <Campo titulo="Motivo" n="motivo" ancho />
            </>
          ) : (
            <>
              <HoraConfig
                etiqueta="Apertura"
                nombre="inicio"
                valor={horario.inicio}
              />
              <HoraConfig etiqueta="Cierre" nombre="fin" valor={horario.fin} />
              <Campo
                titulo="Puestos compartidos"
                tipo="number"
                n="cupos"
                min="1"
                max="2"
                v={horario.cupos}
              />
              {vista === "Turnos" && (
                <>
                  <Campo
                    titulo="Día"
                    n="dia"
                    opciones={dias.map((nombre, i) => ({
                      id: String(i),
                      nombre,
                    }))}
                  />
                  <Campo titulo="Vigente desde" n="desde" tipo="date" />
                  <Campo titulo="Hasta" n="hasta" tipo="date" />
                </>
              )}
            </>
          )}
        </Formulario>
      )}
    </Ventana>
  );
}
