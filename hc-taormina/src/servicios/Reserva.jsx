import { useState } from "react";
import { fecha, TARIFAS } from "../datos";
import { crc } from "../Ui";
import {
  Campo,
  Formulario,
  Ventana,
  Tabla,
  Filtro,
  codigo,
  mostrarFecha,
  correoValido,
  telefonoValido,
} from "./Comun";
import { FichaHuesped } from "./Huespedes";
// Comprueba la capacidad, el bloqueo y los cruces con otras reservas.
export function disponible(
  habitacion,
  res,
  entrada,
  salida,
  personas,
  ignorar,
) {
  if (
    !habitacion.habilitada ||
    habitacion.capacidad < personas ||
    (habitacion.estado === "Fuera de servicio" &&
      (!habitacion.hasta || entrada <= habitacion.hasta))
  )
    return false;
  return !res.some(
    (r) =>
      r.id !== ignorar &&
      r.numero === habitacion.numero &&
      ["Confirmada", "En estadía"].includes(r.e) &&
      r.a < salida &&
      entrada < r.s,
  );
}

export function Acompanantes({ personas, item }) {
  return (
    <fieldset className="ancho">
      <legend>Acompañantes identificados</legend>
      {personas
        .filter((p) => p.id !== item.titular)
        .map((p) => (
          <label key={p.id} className="opcion">
            <input
              type="checkbox"
              name="acompanante"
              value={p.id}
              defaultChecked={item.acompanantes?.includes(p.id)}
            />
            {p.nombre} · {p.id}
          </label>
        ))}
    </fieldset>
  );
}

function Fechas({ f, cambiar }) {
  function poner(k, v) {
    cambiar({ ...f, [k]: v, numero: "" });
  }
  return (
    <>
      <Campo
        titulo="Entrada"
        n="a"
        tipo="date"
        min={fecha()}
        value={f.a}
        onChange={(e) => poner("a", e.target.value)}
      />
      <Campo
        titulo="Salida"
        n="s"
        tipo="date"
        min={f.a}
        value={f.s}
        onChange={(e) => poner("s", e.target.value)}
      />
      <Campo
        titulo="Personas"
        n="personas"
        tipo="number"
        min={1}
        value={f.personas}
        onChange={(e) => poner("personas", e.target.value)}
      />
      <label>
        Tipo de habitación
        <Filtro
          valor={f.t}
          cambiar={(v) => poner("t", v)}
          todos="Todos los tipos"
          opciones={Object.keys(TARIFAS)}
        />
      </label>
    </>
  );
}
const inicio = () => ({ a: fecha(), s: fecha(1), personas: 1, t: "" });
function opciones(f, habitaciones, res) {
  if (
    f.a < fecha() ||
    f.s <= f.a ||
    !(f.personas > 0) ||
    !Number.isInteger(+f.personas)
  )
    return [];
  return habitaciones.filter(
    (h) =>
      (!f.t || h.tipo === f.t) &&
      disponible(h, res, f.a, f.s, +f.personas, f.id),
  );
}
export function Reserva({
  item,
  personas,
  guardarPersonas,
  guardar,
  habitaciones,
  res,
  cerrar,
  log,
}) {
  const [reserva, cambiar] = useState({
    ...inicio(),
    ...item,
    titular:
      item.titular ||
      personas.find((p) => p.correo === item.contacto?.correo)?.id ||
      "",
  });
  const [nuevo, abrir] = useState(false);
  const libres = opciones(reserva, habitaciones, res);
  const h = libres.find((h) => h.numero === reserva.numero);

  function enviar(d, form) {
    if (!h || !reserva.titular)
      return "Seleccione un huésped y habitación disponibles.";
    const acompanantes =
      +reserva.personas > 1 ? new FormData(form).getAll("acompanante") : [];
    if (acompanantes.length >= +reserva.personas)
      return "Hay más acompañantes que plazas reservadas.";
    const { solicitud, contacto, ...base } = reserva;
    guardar({
      ...base,
      ...d,
      acompanantes,
      personas: +reserva.personas,
      g: personas.find((p) => p.id === reserva.titular).nombre,
      t: h.tipo,
      precio: TARIFAS[h.tipo],
      e: "Confirmada",
      id: reserva.id || codigo("RES", res),
    });
  }
  return (
    <>
      <Formulario
        titulo={reserva.id ? "Editar " + reserva.id : "Nueva reserva"}
        cerrar={cerrar}
        accion="Guardar reserva"
        guardar={enviar}
      >
        {item.contacto && (
          <div className="resumen ancho">
            Solicitud de {item.contacto.nombre} · {item.contacto.correo}
          </div>
        )}
        <label className="ancho">
          Titular
          <select
            required
            value={reserva.titular}
            onChange={(e) => cambiar({ ...reserva, titular: e.target.value })}
          >
            <option value="">Seleccione huésped</option>
            {personas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} · {p.id}
              </option>
            ))}
          </select>
        </label>
        <div className="ancho">
          <button type="button" className="btn sm" onClick={() => abrir(true)}>
            Nuevo huésped
          </button>
        </div>
        <Fechas f={reserva} cambiar={cambiar} />
        <label className="ancho">
          Habitación disponible
          <select
            required
            value={h?.numero || ""}
            onChange={(e) => cambiar({ ...reserva, numero: e.target.value })}
          >
            <option value="">
              {libres.length
                ? "Seleccione habitación"
                : "Sin disponibilidad para estas fechas y capacidad"}
            </option>
            {libres.map((z) => (
              <option key={z.numero} value={z.numero}>
                {z.numero} · {z.tipo} · {z.capacidad} personas ·{" "}
                {crc(TARIFAS[z.tipo])} por noche
              </option>
            ))}
          </select>
        </label>
        <Campo
          titulo="Canal"
          n="canal"
          v={reserva.canal || "Recepción"}
          opciones={["Recepción", "Web", "Otro"]}
        />
        <Campo
          titulo="Tarifa"
          n="tarifa"
          v={reserva.tarifa || "Flexible"}
          opciones={["Flexible", "No reembolsable"]}
        />
        {h && (
          <div className="resumen ancho">
            {(Date.parse(reserva.s) - Date.parse(reserva.a)) / 86400000} noches
            ·{" "}
            {crc(
              (TARIFAS[h.tipo] *
                (Date.parse(reserva.s) - Date.parse(reserva.a))) /
                86400000,
            )}{" "}
            · Ingreso 3 PM, salida 12 PM
          </div>
        )}
        {reserva.personas > 1 && (
          <Acompanantes personas={personas} item={reserva} />
        )}
      </Formulario>
      {nuevo && (
        <FichaHuesped
          personas={personas}
          item={
            item.contacto
              ? {
                  nombre: item.contacto.nombre,
                  correo: item.contacto.correo,
                  telefono: item.contacto.telefono,
                }
              : {}
          }
          cerrar={() => abrir(false)}
          guardar={(p) => {
            guardarPersonas([...personas, p]);
            log(p.id, "Registrar huésped", p.nombre);
            cambiar({ ...reserva, titular: p.id });
            abrir(false);
          }}
        />
      )}
    </>
  );
}

export function Disponibilidad({
  habitaciones,
  res,
  mostrar,
  cerrar,
  cliente = false,
}) {
  const [filtros, cambiar] = useState(inicio);
  const libres = opciones(filtros, habitaciones, res);
  const lista = cliente
    ? libres.filter(
        (h, i) =>
          libres.findIndex(
            (z) => z.tipo === h.tipo && z.capacidad === h.capacidad,
          ) === i,
      )
    : libres;
  const campos = (
    <>
      <div className="campos">
        <Fechas f={filtros} cambiar={cambiar} />
      </div>
      <Tabla
        columnas={["Habitación", "Capacidad", "Por noche", "Acción"]}
        filas={lista.map((h) => [
          cliente ? h.tipo : h.numero + " · " + h.tipo,
          h.capacidad,
          crc(TARIFAS[h.tipo]),
          <button
            className="btn sm"
            onClick={() =>
              mostrar(cliente ? "Solicitar" : "Reserva", {
                ...filtros,
                t: h.tipo,
                numero: cliente ? "" : h.numero,
              })
            }
          >
            {cliente ? "Solicitar" : "Reservar"}
          </button>,
        ])}
        vacio="No hay habitaciones disponibles. Revise fechas, tipo y cantidad de personas."
      />
    </>
  );
  return cliente ? (
    <div className="portalHotel">{campos}</div>
  ) : (
    <Ventana titulo="Disponibilidad de habitaciones" cerrar={cerrar}>
      {campos}
    </Ventana>
  );
}

// El huésped consulta o envía su solicitud desde esta vista.
export function Portal({
  habitaciones,
  res,
  personas,
  solicitudes,
  guardarSol,
  log,
  listo,
}) {
  const [reservaConsultada, ver] = useState(null);
  const [gestion, solicitar] = useState("");
  const [aviso, avisar] = useState("");
  const cerrar = () => {
    solicitar("");
    avisar("");
  };

  function enviar(d) {
    if (gestion === "Consultar") {
      const z = res.find(
        (z) =>
          z.id === d.codigo.toUpperCase() &&
          personas.some(
            (p) =>
              p.id === z.titular &&
              p.correo.toLowerCase() === d.correo.toLowerCase(),
          ),
      );
      if (!z) return "Código o correo incorrecto.";
      if (z.e !== "Confirmada" || z.a < fecha()) {
        ver(z);
        solicitar("Cerrada");
        return;
      }
      ver({
        ...z,
        nombre: z.g,
        ...Object.fromEntries(
          ["correo", "telefono"].map((k) => [
            k,
            personas.find((p) => p.id === z.titular)[k],
          ]),
        ),
      });
      solicitar("Gestionar");
      return;
    }
    if (
      gestion === "Solicitar" &&
      (!telefonoValido(d.telefono) || !correoValido(d.correo))
    )
      return "Revise correo y teléfono.";
    if (
      gestion === "Gestionar" &&
      (reservaConsultada.e !== "Confirmada" || reservaConsultada.a < fecha())
    )
      return "Esta reserva ya no admite cambios.";
    const tipo = d.gestion || "Alojamiento";
    const datos = { ...reservaConsultada, ...d };
    if (datos.a < fecha() || datos.s <= datos.a)
      return "Revise las fechas de alojamiento.";
    if (tipo === "Alojamiento" && !opciones(datos, habitaciones, res).length)
      return "Ya no hay disponibilidad.";
    if (
      solicitudes.some(
        (s) =>
          s.estado === "Pendiente" &&
          (reservaConsultada.id
            ? s.reserva === reservaConsultada.id
            : s.correo === d.correo &&
              s.a === datos.a &&
              s.s === datos.s &&
              s.t === datos.t),
      )
    )
      return "Ya existe una solicitud pendiente.";
    const id = codigo("WEB", solicitudes);
    guardarSol([
      {
        ...datos,
        id,
        reserva: reservaConsultada.id,
        tipo,
        estado: "Pendiente",
      },
      ...solicitudes,
    ]);
    log(id, "Solicitud web", tipo, "Web");
    cerrar();
    listo(id + " · Pendiente de confirmación. La solicitud no bloquea noches.");
    avisar("");
  }
  return (
    <section className="card">
      <div className="fila encabezado">
        <h2>Buscar alojamiento</h2>
        <button className="btn sm" onClick={() => solicitar("Consultar")}>
          Mi reserva
        </button>
      </div>
      <Disponibilidad
        cliente
        {...{ habitaciones, res }}
        mostrar={(v, item) => {
          ver(item);
          solicitar(v);
        }}
      />
      <p className="note">
        Tarifa flexible en colones. Ingreso 3 PM y salida 12 PM. Recepción
        confirma las solicitudes. Verificación y correo simulados.
      </p>
      {gestion === "Cerrada" && (
        <Ventana
          titulo={"Mi reserva · " + reservaConsultada.id}
          cerrar={cerrar}
        >
          <p>
            {reservaConsultada.t} · {mostrarFecha(reservaConsultada.a)} –{" "}
            {mostrarFecha(reservaConsultada.s)} · {reservaConsultada.e}
          </p>
          <p>Esta reserva ya no admite cambios.</p>
        </Ventana>
      )}
      {gestion && gestion !== "Cerrada" && (
        <Formulario
          key={gestion}
          titulo={
            gestion === "Consultar"
              ? "Consultar mi reserva"
              : gestion === "Solicitar"
                ? "Solicitar alojamiento"
                : "Mi reserva · " + reservaConsultada.id
          }
          guardar={enviar}
          cerrar={cerrar}
          accion={gestion === "Consultar" ? "Consultar" : "Enviar solicitud"}
        >
          {gestion === "Consultar" ? (
            <>
              <Campo titulo="Código de reserva" n="codigo" />
              <Campo titulo="Correo" tipo="email" n="correo" />
            </>
          ) : (
            <>
              <div className="ancho resumen">
                {reservaConsultada.t} · {mostrarFecha(reservaConsultada.a)} –{" "}
                {mostrarFecha(reservaConsultada.s)} ·{" "}
                {reservaConsultada.personas} personas ·{" "}
                {reservaConsultada.e || "Flexible"} ·{" "}
                {crc(TARIFAS[reservaConsultada.t])} por noche
              </div>
              {gestion === "Solicitar" ? (
                <>
                  <Campo titulo="Nombre completo" n="nombre" />
                  <Campo titulo="Correo" n="correo" tipo="email" />
                  <Campo titulo="Teléfono" n="telefono" />
                </>
              ) : reservaConsultada.e === "Confirmada" &&
                reservaConsultada.a >= fecha() ? (
                <>
                  <Campo
                    titulo="Gestión"
                    n="gestion"
                    opciones={["Cambio", "Cancelación"]}
                    v="Cambio"
                    onChange={(e) => avisar(e.target.value)}
                  />
                  <Campo titulo="Motivo" n="motivo" />
                  {aviso !== "Cancelación" && (
                    <>
                      <Campo
                        titulo="Nueva entrada"
                        n="a"
                        tipo="date"
                        min={fecha()}
                        v={reservaConsultada.a}
                      />
                      <Campo
                        titulo="Nueva salida"
                        n="s"
                        tipo="date"
                        v={reservaConsultada.s}
                      />
                    </>
                  )}
                </>
              ) : (
                <p className="ancho note">La reserva ya no admite cambios.</p>
              )}
            </>
          )}
        </Formulario>
      )}
    </section>
  );
}
