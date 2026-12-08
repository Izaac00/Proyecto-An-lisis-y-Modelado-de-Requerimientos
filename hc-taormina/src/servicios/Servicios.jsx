import { useState } from "react";
import { serviciosBase } from "./Catalogos";
import {
  INV,
  EVENTOS,
  ESPACIOS,
  VIAJES,
  CITAS,
  VEHICULOS,
  fecha,
} from "../datos";
import { Bd } from "../Ui";
import {
  Periodo,
  enPeriodo,
  leer,
  Formulario as Accion,
  Campo,
  Detalle,
  Historial,
  ahora,
  momento,
  correoValido,
  useDatos,
  Barra,
  Buscar,
  Tabla,
  Filtro,
  Pie,
  Ventana,
  Cliente,
  codigo,
  coincide,
  normalizar,
  mostrarFecha,
  pasado,
  reemplazar,
} from "./Comun";

export default function Servicios({
  vista,
  sesion,
  admin,
  res,
  personas,
  log,
}) {
  const evento = vista === "Eventos";
  const [registros, guardar] = useDatos(
    sesion,
    vista,
    evento ? EVENTOS : VIAJES,
  );
  const [busqueda, buscar] = useState("");
  const [estado, filtrar] = useState("");
  const [actual, editar] = useState(null);
  const [aviso, informar] = useState("");
  const [rango, periodo] = useState(["", ""]);
  const [paso, accion] = useState("");
  const [item, ver] = useState(null);
  const lista = registros.filter(
    (x) =>
      enPeriodo(rango, x.dia) &&
      (!estado || estado === x.estado) &&
      coincide(
        busqueda,
        x.nombre,
        x.id,
        x.evento,
        x.origen,
        x.destino,
        x.espacios,
      ),
  );

  function nuevo() {
    editar({
      nombre: "",
      dia: fecha(1),
      hora: "",
      estado: evento ? "Programado" : "Pendiente",
      espacios: [],
    });
  }

  function registrar(item) {
    const datos = item.id
      ? reemplazar(registros, item)
      : [
          ...registros,
          { ...item, id: codigo(evento ? "EVT" : "TRA", registros) },
        ];
    log(
      item.id || datos.at(-1).id,
      item.id ? "Cambio de servicio" : "Registro de servicio",
      item.nombre + " · " + item.dia + " " + item.hora,
    );
    periodo(["", ""]);
    guardar(
      datos.sort((a, b) => (a.dia + a.hora).localeCompare(b.dia + b.hora)),
    );
    informar(
      "Registro guardado para " +
        item.nombre +
        " · " +
        mostrarFecha(item.dia) +
        " a las " +
        item.hora +
        ".",
    );
    editar(null);
    buscar("");
    filtrar("");
  }

  function gestionar(operacion, registro) {
    accion(operacion);
    ver(registro);
  }

  function cerrar() {
    accion("");
    ver(null);
  }

  // Cambia el estado del evento o del traslado según el paso elegido.
  function confirmar(datos) {
    let estado;
    if (paso === "Confirmar") {
      const vehiculo = VEHICULOS.find((v) => v.nombre === datos.vehiculo);
      if (vehiculo.plazas < item.personas)
        return "El vehículo no tiene suficientes plazas.";
      if (datos.fin <= item.hora)
        return "El fin previsto debe ser posterior a la salida.";
      if (
        registros.some(
          (z) =>
            z.id !== item.id &&
            z.vehiculo === datos.vehiculo &&
            ["Confirmado", "En curso"].includes(z.estado) &&
            z.dia === item.dia &&
            z.hora < datos.fin &&
            item.hora < z.fin,
        )
      )
        return "Vehículo ocupado en ese horario.";
      estado = "Confirmado";
    } else if (paso === "Cancelar") estado = "Cancelado";
    else {
      if (
        datos.real > ahora() ||
        datos.real.slice(0, 10) < item.dia ||
        (paso === "Finalizar" && datos.real <= item.inicioReal)
      )
        return "Revise el orden de las horas reales.";
      if (
        evento &&
        paso === "Finalizar" &&
        +datos.asistentes >
          ESPACIOS.filter((s) => item.espacios.includes(s.nombre)).reduce(
            (n, s) => n + s.capacidad,
            0,
          )
      )
        return "Los asistentes superan la capacidad.";
      datos[paso === "Iniciar" ? "inicioReal" : "finReal"] = datos.real;
      estado = paso === "Iniciar" ? "En curso" : "Finalizado";
    }
    guardar(reemplazar(registros, { ...item, ...datos, estado }));
    log(item.id, estado, datos.motivo || datos.vehiculo || momento(datos.real));
    informar(item.id + " · " + estado);
    cerrar();
    filtrar("");
  }
  return (
    <section className="card">
      <Barra
        titulo={evento ? "Eventos" : "Solicitudes de transporte"}
        cantidad={lista.length}
        nuevo={evento ? "Nuevo evento" : "Nueva solicitud"}
        abrir={nuevo}
      >
        <Buscar
          texto={
            evento
              ? "Buscar por evento, cliente o espacio"
              : "Buscar por huésped, origen o destino"
          }
          valor={busqueda}
          cambiar={buscar}
        />
        <Filtro
          valor={estado}
          cambiar={filtrar}
          todos="Todos los estados"
          opciones={
            evento
              ? ["Programado", "En curso", "Finalizado", "Cancelado"]
              : [
                  "Pendiente",
                  "Confirmado",
                  "En curso",
                  "Finalizado",
                  "Cancelado",
                ]
          }
        />
        <Periodo valor={rango} cambiar={periodo} />
      </Barra>
      {aviso && (
        <p className="msg" role="status">
          {aviso}
        </p>
      )}
      <Tabla
        columnas={[
          evento ? "Evento" : "Solicitud",
          evento ? "Responsable" : "Huésped o servicio",
          "Fecha y hora",
          evento ? "Espacios" : "Trayecto",
          "Personas",
          "Estado",
          "Acciones",
        ]}
        filas={lista.map((x) => [
          <>
            <button className="codigo" onClick={() => gestionar("Detalle", x)}>
              {x.id}
            </button>
            <span className="detalle">{x.evento}</span>
          </>,
          x.nombre,
          <>
            {mostrarFecha(x.dia)}
            <span className="detalle">
              {x.hora}
              {evento && " – " + x.fin}
            </span>
          </>,
          evento ? (
            <>
              {x.espacios.join(", ")}
              <span className="detalle">{x.extras}</span>
            </>
          ) : (
            <>
              {x.origen} → {x.destino}
            </>
          ),
          x.personas,
          <Bd t={x.estado} />,
          <div className="acciones">
            {["Programado", "Pendiente", "Confirmado"].includes(x.estado) && (
              <>
                {!pasado(x.dia, x.hora) && (
                  <button className="btn sm" onClick={() => editar(x)}>
                    Editar
                  </button>
                )}
                {x.estado === "Pendiente" ? (
                  <button
                    className="btn sm"
                    onClick={() => gestionar("Confirmar", x)}
                  >
                    Confirmar
                  </button>
                ) : (
                  pasado(x.dia, x.hora) && (
                    <button
                      className="btn sm"
                      onClick={() => gestionar("Iniciar", x)}
                    >
                      Iniciar
                    </button>
                  )
                )}
                {admin && !pasado(x.dia, x.hora) && (
                  <button
                    className="btn sm cancelar"
                    onClick={() => gestionar("Cancelar", x)}
                  >
                    Cancelar
                  </button>
                )}
              </>
            )}
            {x.estado === "En curso" && (
              <button
                className="btn sm"
                onClick={() => gestionar("Finalizar", x)}
              >
                Finalizar
              </button>
            )}
            {["Finalizado", "Cancelado"].includes(x.estado) && (
              <button
                className="btn sm"
                onClick={() => gestionar("Detalle", x)}
              >
                Detalle
              </button>
            )}
          </div>,
        ])}
      />
      {actual && (
        <Formulario
          {...{ actual, evento, registros, registrar, personas, sesion, res }}
          cerrar={() => editar(null)}
        />
      )}
      {paso === "Detalle" && (
        <Detalle
          titulo={item.id + " · " + item.estado}
          cerrar={cerrar}
          datos={{
            Cliente: item.nombre,
            Correo: item.correo,
            Referencia: item.referencia,
            Vehículo: item.vehiculo,
            Inicio: momento(item.inicioReal),
            Fin: momento(item.finReal),
            Asistentes: item.asistentes,
            Recursos: item.extras,
            Utilizados: item.utilizados,
            Motivo: item.motivo,
          }}
        >
          <Historial sesion={sesion} id={item.id} />
        </Detalle>
      )}
      {paso && paso !== "Detalle" && (
        <Accion
          titulo={paso + " · " + item.id}
          cerrar={cerrar}
          guardar={confirmar}
          accion={paso}
        >
          <div className="resumen ancho">
            {item.nombre} ·{" "}
            {evento
              ? item.espacios.join(", ") +
                " · " +
                (item.extras || "Sin recursos")
              : item.origen + " → " + item.destino}{" "}
            · {item.personas} personas
          </div>
          {paso === "Confirmar" ? (
            <>
              <Campo
                titulo="Vehículo"
                n="vehiculo"
                opciones={VEHICULOS.map((v) => ({
                  id: v.nombre,
                  nombre: v.nombre + " · " + v.plazas + " plazas",
                }))}
              />
              <Campo titulo="Fin previsto" n="fin" tipo="time" />
            </>
          ) : paso === "Cancelar" ? (
            <Campo titulo="Motivo" n="motivo" ancho />
          ) : (
            <>
              <Campo
                titulo="Fecha y hora real"
                n="real"
                tipo="datetime-local"
                v={ahora()}
                ancho
              />
              {evento && paso === "Finalizar" && (
                <>
                  <Campo
                    titulo="Asistentes reales"
                    n="asistentes"
                    tipo="number"
                    min="0"
                  />
                  <Campo
                    titulo="Recursos utilizados"
                    n="utilizados"
                    opcional
                    v={item.extras}
                  />
                </>
              )}
            </>
          )}
        </Accion>
      )}
    </section>
  );
}

function Formulario({
  actual,
  evento,
  registros,
  registrar,
  cerrar,
  personas,
  res,
  sesion,
}) {
  const [nombre, cambiar] = useState(actual.nombre);
  const [error, indicar] = useState("");
  const [espacios, seleccionar] = useState(actual.espacios);
  const inventario = leer(sesion, "inventario", {});
  const opciones = [
    ...res
      .filter((z) => ["Confirmada", "En estadía"].includes(z.e))
      .map((z) => ({ id: z.id, nombre: z.g })),
    ...(!evento
      ? [
          ...personas,
          ...leer(sesion, "spa", CITAS),
          ...leer(sesion, "Eventos", EVENTOS),
        ].filter((z) => !["Cancelado", "Cancelada"].includes(z.estado))
      : []),
  ];
  const recursos = [
    ...(inventario.productos || INV)
      .filter((z) => z.activo)
      .map((z) => ({ id: z.c, nombre: z.a })),
    ...(inventario.servicios || serviciosBase).filter((z) => z.activo),
  ];
  const capacidad = ESPACIOS.filter((s) => espacios.includes(s.nombre)).reduce(
    (n, s) => n + s.capacidad,
    0,
  );

  // Revisa los horarios y los recursos antes de guardar.
  function enviar(e) {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.target));
    for (const campo in datos) datos[campo] = datos[campo].trim();
    if (
      (evento && !nombre.trim()) ||
      (evento ? !datos.evento : !datos.origen || !datos.destino)
    )
      return indicar("Complete los datos requeridos.");
    if (pasado(datos.dia, datos.hora))
      return indicar("Seleccione una fecha y una hora futuras.");
    if (evento) {
      if (!correoValido(datos.correo))
        return indicar("Verifique el correo electrónico.");
      if (
        inventario.alquileres?.some(
          (z) =>
            z.estado !== "Cancelado" &&
            espacios.includes(z.recurso) &&
            z.inicio < datos.dia + "T" + datos.fin &&
            datos.dia + "T" + datos.hora < z.fin,
        )
      )
        return indicar("Uno de los espacios está alquilado.");
      if (datos.fin <= datos.hora)
        return indicar("La hora de fin debe ser posterior al inicio.");
      if (!espacios.length || Number(datos.personas) > capacidad)
        return indicar("Seleccione espacios con capacidad suficiente.");
      const cruce = registros.some(
        (x) =>
          x.id !== actual.id &&
          x.estado !== "Cancelado" &&
          x.dia === datos.dia &&
          x.hora < datos.fin &&
          datos.hora < x.fin &&
          x.espacios.some((s) => espacios.includes(s)),
      );
      if (cruce)
        return indicar("Uno de los espacios ya está reservado en ese horario.");
    } else if (normalizar(datos.origen) === normalizar(datos.destino))
      return indicar("El origen y el destino deben ser distintos.");
    const extras = recursos
      .filter((z) => +datos[z.id] > 0)
      .map((z) => z.nombre + " × " + datos[z.id])
      .join(", ");
    registrar({
      ...actual,
      ...datos,
      estado: evento ? "Programado" : "Pendiente",
      vehiculo: "",
      nombre: evento
        ? nombre.trim()
        : opciones.find((z) => z.id === datos.referencia).nombre,
      espacios,
      extras: [extras, datos.nota].filter(Boolean).join(" · "),
    });
  }
  return (
    <Ventana
      titulo={
        actual.id
          ? "Editar " + actual.id
          : evento
            ? "Nuevo evento"
            : "Nueva solicitud de transporte"
      }
      cerrar={cerrar}
    >
      <form onSubmit={enviar}>
        <div className="campos">
          {evento && (
            <>
              <Cliente
                nombre={nombre}
                cambiar={cambiar}
                etiqueta="Responsable"
              />
              <Campo
                titulo="Correo electrónico"
                n="correo"
                tipo="email"
                v={actual.correo}
              />
            </>
          )}
          <Campo
            titulo={
              evento ? "Reserva asociada (opcional)" : "Huésped o servicio"
            }
            n="referencia"
            opciones={opciones.map((z) => ({
              id: z.id,
              nombre: z.id + " · " + z.nombre,
            }))}
            opcional={evento}
            v={actual.referencia}
          />
          <label>
            Personas
            <input
              type="number"
              name="personas"
              required
              min="1"
              defaultValue={actual.personas || 1}
            />
          </label>
          <label>
            Fecha
            <input
              name="dia"
              type="date"
              min={fecha()}
              required
              defaultValue={actual.dia}
            />
          </label>
          <label>
            Hora de inicio
            <input
              name="hora"
              type="time"
              required
              defaultValue={actual.hora}
            />
          </label>
          {evento ? (
            <>
              <label>
                Nombre del evento
                <input
                  name="evento"
                  required
                  maxLength={80}
                  defaultValue={actual.evento}
                />
              </label>
              <label>
                Hora de fin
                <input
                  name="fin"
                  type="time"
                  required
                  defaultValue={actual.fin}
                />
              </label>
              <fieldset className="ancho">
                <legend>Espacios · Capacidad total {capacidad}</legend>
                {ESPACIOS.map((s) => (
                  <label className="opcion" key={s.nombre}>
                    <input
                      type="checkbox"
                      checked={espacios.includes(s.nombre)}
                      onChange={(e) =>
                        seleccionar(
                          e.target.checked
                            ? [...espacios, s.nombre]
                            : espacios.filter((n) => n !== s.nombre),
                        )
                      }
                    />
                    {s.nombre} · {s.capacidad} personas
                  </label>
                ))}
              </fieldset>
              <details className="ancho">
                <summary>Productos y servicios por cantidad</summary>
                <div className="campos">
                  {recursos.map((z) => (
                    <Campo
                      key={z.id}
                      titulo={z.nombre}
                      tipo="number"
                      min="0"
                      n={z.id}
                      v={actual[z.id] || 0}
                      opcional
                    />
                  ))}
                </div>
              </details>
              <Campo
                titulo="Otros equipos y servicios"
                n="nota"
                v={actual.nota ?? actual.extras}
                opcional
                ancho
              />
            </>
          ) : (
            <>
              <label>
                Origen
                <input
                  name="origen"
                  required
                  maxLength={100}
                  defaultValue={actual.origen}
                />
              </label>
              <label>
                Destino
                <input
                  name="destino"
                  required
                  maxLength={100}
                  defaultValue={actual.destino}
                />
              </label>
            </>
          )}
        </div>
        <Pie
          cerrar={cerrar}
          accion={
            actual.id
              ? "Guardar cambios"
              : evento
                ? "Guardar evento"
                : "Solicitar transporte"
          }
          error={error}
        />
      </form>
    </Ventana>
  );
}
