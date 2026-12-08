import { useState } from "react";
import { HABITACIONES, TARIFAS, CITAS, EVENTOS, VIAJES, fecha } from "../datos";
import { Bd, crc } from "../Ui";
import { estadoCargo, toCent } from "../facturacion/modelo";
import {
  useDatos,
  Barra,
  Buscar,
  Tabla,
  Filtro,
  Formulario,
  Campo,
  Detalle,
  Historial,
  leer,
  momento,
  mostrarFecha,
  ahora,
  coincide,
  codigo,
  guardarItem,
  Periodo,
  enPeriodo,
} from "./Comun";
import {
  Reserva,
  Disponibilidad,
  Portal,
  disponible,
  Acompanantes,
} from "./Reserva";

const estados = ["Confirmada", "En estadía", "Finalizada", "Cancelada"];
export default function Alojamiento(props) {
  const { res, setRes, admin, personas, sesion, log } = props;
  const [habitaciones, guardarHabitaciones] = useDatos(
    sesion,
    "habitaciones",
    HABITACIONES,
  );
  const [solicitudes, guardarSolicitudes] = useDatos(sesion, "web", []);
  const [vista, ir] = useState("Reservas");
  const [busqueda, buscar] = useState("");
  const [estado, filtrar] = useState("");
  const [rango, periodo] = useState(["", ""]);
  const [modal, abrir] = useState("");
  const [registroSeleccionado, elegir] = useState({});
  const [aviso, informar] = useState("");
  const habitacionSeleccionada = habitaciones.find(
    (h) => h.numero === registroSeleccionado.numero,
  );
  const servicios = [
    ...leer(sesion, "spa", CITAS),
    ...leer(sesion, "Eventos", EVENTOS),
    ...leer(sesion, "Transporte", VIAJES),
  ].filter((s) => s.referencia === registroSeleccionado.id);
  const cargos = leer(sesion, "cargosInternos").filter(
    (cargo) => cargo.reserva === registroSeleccionado.id,
  );
  const facturas = leer(sesion, "facturacion");

  function cambiarVista(v) {
    ir(v);
    buscar("");
    filtrar("");
    periodo(["", ""]);
    informar("");
  }

  function mostrar(nombre, item = {}) {
    elegir(item);
    abrir(nombre);
  }

  function cerrar() {
    abrir("");
  }

  function listo(msg) {
    informar(msg);
    cerrar();
  }

  // Guarda la reserva y actualiza las solicitudes web relacionadas.
  function aplicar(item, accion, detalle) {
    setRes(guardarItem(res, item).sort((a, b) => a.a.localeCompare(b.a)));
    log(item.id, accion, detalle);
    if (
      registroSeleccionado.solicitud ||
      ["Cancelada", "Finalizada", "En estadía"].includes(item.e)
    ) {
      guardarSolicitudes(
        solicitudes.map((s) =>
          s.id === registroSeleccionado.solicitud
            ? { ...s, estado: "Atendida", reserva: item.id }
            : s.estado === "Pendiente" && s.reserva === item.id
              ? { ...s, estado: "Cerrada" }
              : s,
        ),
      );
    }
    cambiarVista("Reservas");
    listo(item.id + " · " + accion + " · " + item.g);
  }

  function guardar(item) {
    aplicar(
      item,
      item.id === registroSeleccionado.id
        ? "Reserva modificada"
        : "Reserva confirmada",
      item.numero +
        " · " +
        item.a +
        " a " +
        item.s +
        " · " +
        item.personas +
        " personas",
    );
  }

  function actualizarHabitacion(d) {
    if (
      !registroSeleccionado.numero &&
      habitaciones.some((h) => h.numero === d.numero)
    )
      return "Número de habitación duplicado.";
    const nueva = {
      ...registroSeleccionado,
      ...d,
      capacidad: +d.capacidad,
      habilitada: !!d.habilitada,
      estado: registroSeleccionado.estado || "Lista",
    };
    if (
      res.some(
        (z) =>
          z.numero === nueva.numero &&
          estados.slice(0, 2).includes(z.e) &&
          (!nueva.habilitada ||
            nueva.capacidad < z.personas ||
            nueva.tipo !== registroSeleccionado.tipo),
      )
    )
      return "Hay reservas afectadas. Reubíquelas antes de cambiar esta habitación.";
    guardarHabitaciones(
      registroSeleccionado.numero
        ? habitaciones.map((h) =>
            h.numero === registroSeleccionado.numero ? nueva : h,
          )
        : [...habitaciones, nueva],
    );
    log(
      d.numero,
      "Configurar habitación",
      d.tipo +
        " · " +
        d.capacidad +
        " plazas · " +
        (nueva.habilitada ? "Habilitada" : "Deshabilitada"),
    );
    listo("Habitación guardada.");
  }

  // Registra la llegada, el traslado, la salida o la limpieza.
  function operacion(datos, form) {
    if (modal === "Limpiar") {
      if (habitacionSeleccionada.estado !== "En limpieza")
        return "La habitación no está en limpieza.";
      guardarHabitaciones(
        habitaciones.map((h) =>
          h.numero === habitacionSeleccionada.numero
            ? { ...h, estado: "Lista" }
            : h,
        ),
      );
      log(habitacionSeleccionada.numero, "Limpieza confirmada", "Lista");
      listo("Habitación " + habitacionSeleccionada.numero + " lista.");
      return;
    }
    if (
      datos.real &&
      (datos.real > ahora() ||
        (registroSeleccionado.llegada &&
          datos.real < registroSeleccionado.llegada) ||
        (registroSeleccionado.ultimoTraslado &&
          datos.real < registroSeleccionado.ultimoTraslado))
    )
      return "Revise el orden de las horas reales.";
    const cambiarEstado = (sale, entra) =>
      guardarHabitaciones(
        habitaciones.map((h) =>
          h.numero === sale
            ? { ...h, estado: "En limpieza" }
            : h.numero === entra
              ? { ...h, estado: "Ocupada" }
              : h,
        ),
      );
    if (modal === "Llegada") {
      const ids = new FormData(form).getAll("acompanante");
      if (ids.length !== registroSeleccionado.personas - 1)
        return "Identifique a todos los acompañantes antes de la llegada.";
      if (
        habitacionSeleccionada.estado !== "Lista" ||
        datos.real.slice(0, 10) < registroSeleccionado.a ||
        datos.real >= registroSeleccionado.s + "T12:00"
      )
        return "La habitación debe estar lista y la llegada dentro de las fechas reservadas.";
      const anticipada = datos.real < registroSeleccionado.a + "T15:00";
      if (anticipada && !datos.acepta)
        return "Verifique la política de llegada anticipada y la aceptación de cualquier cargo.";
      cambiarEstado(null, registroSeleccionado.numero);
      aplicar(
        {
          ...registroSeleccionado,
          e: "En estadía",
          llegada: datos.real,
          anticipada,
          acompanantes: ids,
        },
        "Llegada registrada",
        momento(datos.real) + " · " + registroSeleccionado.numero,
      );
    } else if (modal === "Traslado") {
      if (datos.real.slice(0, 10) >= registroSeleccionado.s)
        return "La estadía ya alcanzó la salida prevista.";
      const destino = habitaciones.find((h) => h.numero === datos.destino);
      if (
        !destino ||
        destino.estado !== "Lista" ||
        !disponible(
          destino,
          res,
          fecha(),
          registroSeleccionado.s,
          registroSeleccionado.personas,
        )
      )
        return "La habitación no está disponible.";
      cambiarEstado(registroSeleccionado.numero, datos.destino);
      aplicar(
        {
          ...registroSeleccionado,
          numero: datos.destino,
          t: destino.tipo,
          ultimoTraslado: datos.real,
          anteriores: [
            ...(registroSeleccionado.anteriores || []),
            registroSeleccionado.numero,
          ],
        },
        "Traslado",
        registroSeleccionado.numero +
          " → " +
          datos.destino +
          " · " +
          momento(datos.real) +
          " · " +
          datos.motivo,
      );
    } else {
      const salida = modal === "Salida";
      if (!salida && !admin) return "Solo administración puede cancelar.";
      const anticipada =
        salida && datos.real.slice(0, 10) < registroSeleccionado.s;
      if (salida && datos.real <= registroSeleccionado.llegada)
        return "La salida debe ser posterior al ingreso.";
      if (anticipada && !admin)
        return "La salida anticipada requiere administración.";
      if (anticipada && !datos.motivo)
        return "Indique el motivo de la salida anticipada.";
      if (salida) cambiarEstado(registroSeleccionado.numero, null);
      const motivo =
        (anticipada ? "Salida anticipada · " : "") + (datos.motivo || "");
      const revision = datos.politica
        ? "Cargo " +
          crc(+datos.cargos) +
          " · Reembolsable " +
          crc(
            Math.max(
              0,
              (registroSeleccionado.pagado || 0) - Number(datos.cargos),
            ),
          )
        : "Pendiente de revisión";
      const { solicitud, contacto, ...base } = registroSeleccionado;
      aplicar(
        {
          ...base,
          salida: datos.real,
          motivo,
          e: salida ? "Finalizada" : "Cancelada",
          revision,
        },
        salida ? "Salida registrada" : "Reserva cancelada",
        motivo + " · " + revision,
      );
    }
  }
  const lista = res.filter(
    (z) =>
      coincide(
        busqueda,
        z.id,
        z.g,
        z.t,
        z.numero,
        z.anteriores,
        ...personas
          .filter((p) => z.acompanantes.includes(p.id))
          .map((p) => p.nombre),
      ) &&
      (!estado || estado === z.e) &&
      enPeriodo(rango, z.a, z.s),
  );
  const cuartos = habitaciones.filter(
    (h) =>
      coincide(busqueda, h.numero, h.tipo) && (!estado || estado === h.estado),
  );
  const comunes = {
    ...props,
    habitaciones,
    solicitudes,
    guardarSol: guardarSolicitudes,
    cerrar,
    mostrar,
    listo,
    guardar,
  };
  const asociadas = (
    <Tabla
      columnas={["Servicio", "Fecha", "Estado"]}
      filas={servicios.map((s) => [s.id, mostrarFecha(s.dia), s.estado])}
      vacio="Sin servicios asociados."
    />
  );
  return (
    <>
      <div className="subnav">
        {[
          "Reservas",
          "Estado de habitaciones",
          "Solicitudes web",
          "Vista del cliente",
        ].map((v) => (
          <button
            key={v}
            aria-pressed={vista === v}
            onClick={() => cambiarVista(v)}
          >
            {v}
            {v === "Solicitudes web" &&
              " (" +
                solicitudes.filter((s) => s.estado === "Pendiente").length +
                ")"}
          </button>
        ))}
      </div>
      {aviso && (
        <p className="msg" role="status">
          {aviso}
        </p>
      )}
      {vista === "Reservas" && (
        <section className="card">
          <Barra
            titulo="Reservas de habitaciones"
            cantidad={lista.length}
            nuevo="Nueva reserva"
            abrir={() => mostrar("Reserva")}
          >
            <Buscar
              valor={busqueda}
              cambiar={buscar}
              texto="Huésped, reserva o habitación"
            />
            <Filtro
              valor={estado}
              cambiar={filtrar}
              todos="Todos los estados"
              opciones={estados}
            />
            <button
              className="btn sm"
              onClick={() => mostrar("Disponibilidad")}
            >
              Ver disponibilidad
            </button>
          </Barra>
          <div className="fila filtros">
            <Periodo valor={rango} cambiar={periodo} />
          </div>
          <Tabla
            columnas={[
              "Reserva",
              "Huésped",
              "Habitación",
              "Entrada",
              "Salida",
              "Estado",
              "Acciones",
            ]}
            filas={lista.map((z) => [
              <button className="codigo" onClick={() => mostrar("Detalle", z)}>
                {z.id}
              </button>,
              z.g,
              <>
                {z.t}
                <span className="detalle">
                  N.º {z.numero} · {z.personas} pers.
                </span>
              </>,
              mostrarFecha(z.a),
              mostrarFecha(z.s),
              <Bd t={z.e} />,
              <div className="acciones">
                {z.e === "Confirmada" && (
                  <>
                    <button
                      className="btn sm"
                      onClick={() => mostrar("Reserva", z)}
                    >
                      Editar
                    </button>
                    {z.a <= fecha() && fecha() <= z.s && (
                      <button
                        className="btn sm"
                        onClick={() => mostrar("Llegada", z)}
                      >
                        Llegada
                      </button>
                    )}
                    {admin && (
                      <button
                        className="btn sm cancelar"
                        onClick={() => mostrar("Cancelar", z)}
                      >
                        Cancelar
                      </button>
                    )}
                  </>
                )}
                {z.e === "En estadía" && (
                  <>
                    <button
                      className="btn sm"
                      onClick={() => mostrar("Traslado", z)}
                    >
                      Trasladar
                    </button>
                    <button
                      className="btn sm"
                      onClick={() => mostrar("Salida", z)}
                    >
                      Salida
                    </button>
                  </>
                )}
                {["Cancelada", "Finalizada"].includes(z.e) && (
                  <button
                    className="btn sm"
                    onClick={() => mostrar("Detalle", z)}
                  >
                    Detalle
                  </button>
                )}
              </div>,
            ])}
          />
          <p className="note">
            Abrí el código para consultar la estadía, los cambios y los
            servicios asociados.
          </p>
        </section>
      )}
      {vista === "Estado de habitaciones" && (
        <section className="card">
          <Barra
            titulo="Habitaciones"
            cantidad={cuartos.length}
            nuevo={admin ? "Nueva habitación" : ""}
            abrir={() => mostrar("Habitación")}
          >
            <Buscar valor={busqueda} cambiar={buscar} texto="Número o tipo" />
            <Filtro
              valor={estado}
              cambiar={filtrar}
              todos="Todos los estados"
              opciones={[
                "Lista",
                "Ocupada",
                "En limpieza",
                "Fuera de servicio",
              ]}
            />
          </Barra>
          <p className="note">
            {Object.keys(TARIFAS)
              .map(
                (t) =>
                  t +
                  " · " +
                  cuartos.filter((h) => h.tipo === t && h.habilitada).length,
              )
              .join("   /   ")}{" "}
            habilitadas
          </p>
          <Tabla
            columnas={[
              "Número",
              "Tipo",
              "Capacidad",
              "Estado",
              "Habilitada",
              "Acciones",
            ]}
            filas={cuartos.map((h) => [
              h.numero,
              h.tipo,
              h.capacidad,
              <>
                <Bd t={h.estado} />
                {h.motivo && (
                  <span className="detalle">
                    {h.motivo} · hasta {mostrarFecha(h.hasta)}
                  </span>
                )}
              </>,
              h.habilitada ? "Sí" : "No",
              <div className="acciones">
                {admin && (
                  <button
                    className="btn sm"
                    onClick={() => mostrar("Habitación", h)}
                  >
                    Editar
                  </button>
                )}
                {h.estado === "En limpieza" && (
                  <button
                    className="btn sm"
                    onClick={() => mostrar("Limpiar", h)}
                  >
                    Marcar lista
                  </button>
                )}
              </div>,
            ])}
          />
        </section>
      )}
      {vista === "Vista del cliente" && <Portal {...comunes} />}
      {vista === "Solicitudes web" && (
        <section className="card">
          <h2>Solicitudes de alojamiento</h2>
          <Tabla
            columnas={[
              "Solicitud",
              "Cliente",
              "Gestión",
              "Período",
              "Estado",
              "Acciones",
            ]}
            vacio="Aún no hay solicitudes web."
            filas={solicitudes.map((s) => {
              const z = res.find((z) => z.id === s.reserva);
              const vigente = !s.reserva || z?.e === "Confirmada";
              return [
                s.id,
                <>
                  {s.nombre}
                  <span className="detalle">
                    {s.correo} · {s.telefono}
                  </span>
                </>,
                s.tipo + " " + (s.reserva || s.t) + " " + (s.motivo || ""),
                mostrarFecha(s.a) + " – " + mostrarFecha(s.s),
                s.estado,
                s.estado === "Pendiente" && !vigente
                  ? "Reserva cerrada"
                  : s.estado === "Pendiente" &&
                    (admin || s.tipo !== "Cancelación") && (
                      <div className="acciones">
                        <button
                          className="btn sm"
                          onClick={() =>
                            mostrar(
                              s.tipo === "Cancelación" ? "Cancelar" : "Reserva",
                              {
                                ...z,
                                solicitud: s.id,
                                a: s.a,
                                s: s.s,
                                t: s.t,
                                personas: s.personas,
                                canal: z?.canal || "Web",
                                motivo: s.motivo,
                                contacto: s,
                              },
                            )
                          }
                        >
                          Revisar
                        </button>
                        <button
                          className="btn sm"
                          onClick={() => mostrar("Rechazar", s)}
                        >
                          Rechazar
                        </button>
                      </div>
                    ),
              ];
            })}
          />
        </section>
      )}
      {modal === "Rechazar" && (
        <Formulario
          titulo="Rechazar solicitud"
          cerrar={cerrar}
          guardar={(d) => {
            guardarSolicitudes(
              guardarItem(solicitudes, {
                ...registroSeleccionado,
                estado: "Rechazada",
                motivo: d.motivo,
              }),
            );
            log(registroSeleccionado.id, "Rechazar solicitud", d.motivo);
            listo("Solicitud rechazada.");
          }}
        >
          <Campo titulo="Motivo" n="motivo" ancho />
        </Formulario>
      )}
      {modal === "Reserva" && (
        <Reserva {...comunes} item={registroSeleccionado} />
      )}
      {modal === "Disponibilidad" && <Disponibilidad {...comunes} />}
      {modal === "Habitación" && (
        <Formulario
          titulo="Configurar habitación"
          cerrar={cerrar}
          guardar={actualizarHabitacion}
        >
          <Campo
            titulo="Número"
            n="numero"
            v={registroSeleccionado.numero}
            readOnly={!!registroSeleccionado.numero}
            maxLength={8}
          />
          <Campo
            titulo="Tipo"
            n="tipo"
            opciones={Object.keys(TARIFAS)}
            v={registroSeleccionado.tipo}
          />
          <Campo
            titulo="Capacidad"
            tipo="number"
            n="capacidad"
            min={1}
            v={registroSeleccionado.capacidad || 2}
          />
          <label className="opcion">
            <input
              type="checkbox"
              name="habilitada"
              defaultChecked={registroSeleccionado.habilitada !== false}
            />
            Habilitada
          </label>
        </Formulario>
      )}
      {modal === "Detalle" && (
        <Detalle
          titulo={registroSeleccionado.id + " · " + registroSeleccionado.g}
          cerrar={cerrar}
          datos={{
            Habitación: registroSeleccionado.numero,
            Estado: registroSeleccionado.e,
            Canal: registroSeleccionado.canal,
            Tarifa:
              registroSeleccionado.tarifa +
              " · " +
              crc(registroSeleccionado.precio) +
              " por noche",
            Acompañantes: personas
              .filter((p) => registroSeleccionado.acompanantes.includes(p.id))
              .map((p) => p.nombre)
              .join(", "),
            Llegada: momento(registroSeleccionado.llegada),
            Salida: momento(registroSeleccionado.salida),
            Motivo: registroSeleccionado.motivo,
            Facturación: registroSeleccionado.revision,
          }}
        >
          {asociadas}
          <h3>Cargos de la estadía</h3>
          <Tabla
            columnas={["Cargo", "Servicio", "Fecha", "Importe", "Estado"]}
            filas={cargos.map((cargo) => [
              cargo.origen,
              cargo.descripcion,
              mostrarFecha(cargo.fecha),
              crc((toCent(cargo.precio) * cargo.cantidad) / 100),
              estadoCargo(cargo.origen, facturas),
            ])}
            vacio="Sin cargos en esta estadía."
          />
          {cargos.length > 0 && (
            <p>
              Consumo registrado:{" "}
              {crc(
                cargos.reduce(
                  (total, cargo) =>
                    total + toCent(cargo.precio) * cargo.cantidad,
                  0,
                ) / 100,
              )}
            </p>
          )}
          <Historial sesion={sesion} id={registroSeleccionado.id} />
        </Detalle>
      )}
      {["Cancelar", "Llegada", "Traslado", "Salida", "Limpiar"].includes(
        modal,
      ) && (
        <Formulario
          titulo={
            modal === "Limpiar"
              ? "Confirmar limpieza · " + registroSeleccionado.numero
              : modal + " · " + registroSeleccionado.id
          }
          guardar={operacion}
          cerrar={cerrar}
          accion={"Confirmar " + modal.toLowerCase()}
        >
          <div className="resumen ancho">
            {registroSeleccionado.g} · Habitación {registroSeleccionado.numero}{" "}
            · {registroSeleccionado.t || registroSeleccionado.tipo}
          </div>
          {["Llegada", "Traslado", "Salida"].includes(modal) && (
            <Campo
              titulo="Fecha y hora real"
              n="real"
              tipo="datetime-local"
              v={ahora()}
              ancho
            />
          )}
          {modal === "Llegada" && (
            <>
              <label className="opcion ancho">
                <input type="checkbox" required />
                Identidad del titular verificada
              </label>
              {registroSeleccionado.personas > 1 && (
                <Acompanantes {...{ personas }} item={registroSeleccionado} />
              )}
              <label className="opcion ancho">
                <input type="checkbox" name="acepta" />
                Antes de las 3 PM, política verificada y cargo aceptado
              </label>
            </>
          )}
          {modal === "Traslado" && (
            <Campo
              titulo="Nueva habitación"
              n="destino"
              opciones={habitaciones
                .filter(
                  (h) =>
                    h.estado === "Lista" &&
                    disponible(
                      h,
                      res,
                      fecha(),
                      registroSeleccionado.s,
                      registroSeleccionado.personas,
                    ),
                )
                .map((h) => ({
                  id: h.numero,
                  nombre: h.numero + " · " + h.tipo,
                }))}
              ancho
            />
          )}
          {["Cancelar", "Salida", "Traslado"].includes(modal) && (
            <Campo
              titulo={modal === "Salida" ? "Motivo si es anticipada" : "Motivo"}
              n="motivo"
              v={registroSeleccionado.motivo}
              opcional={modal === "Salida"}
              ancho
            />
          )}
          {["Cancelar", "Salida"].includes(modal) && (
            <>
              <div className="ancho">
                {asociadas}
                <p className="note">
                  {registroSeleccionado.tarifa} · {registroSeleccionado.canal} ·
                  Pagado {crc(registroSeleccionado.pagado || 0)}. Sin política
                  verificada, queda pendiente de revisión.
                </p>
              </div>
              <Campo
                titulo="Cargos (₡)"
                n="cargos"
                tipo="number"
                min="0"
                step="0.01"
                v="0"
              />
              <label className="opcion">
                <input name="politica" type="checkbox" />
                Política verificada
              </label>
              {modal === "Salida" && (
                <label className="opcion ancho">
                  <input type="checkbox" required />
                  Habitación entregada y cargos revisados
                </label>
              )}
            </>
          )}
        </Formulario>
      )}
    </>
  );
}
