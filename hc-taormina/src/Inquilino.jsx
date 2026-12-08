import { useState } from "react";
import {
  HABITACIONES,
  TARIFAS,
  TRATAMIENTOS,
  HORARIO,
  CITAS,
  VIAJES,
  fecha,
} from "./datos";
import {
  useDatos,
  leer,
  anotar,
  codigo,
  minutos,
  reloj,
  mostrarFecha,
} from "./servicios/Comun";
import { Bd, T } from "./Ui";
import { calcular as calcularFactura, fromCent } from "./facturacion/modelo";

// Portal del huésped. Lee y escribe en los mismos datos que usan los módulos del personal:
// "web" (solicitudes de alojamiento), "spa", "Transporte", "habitaciones", "horario" y "servicios".
const crc = (n) => "₡" + Number(n).toLocaleString("es-CR");
const noches = (a, s) =>
  Math.max(0, Math.round((new Date(s) - new Date(a)) / 86400000));
const ACTIVAS_SPA = ["Confirmada", "Cliente presente", "En atención"];
const SECCIONES = [
  "Mi estadía",
  "Habitaciones",
  "Mis reservas",
  "Spa",
  "Transporte",
  "Servicios del hotel",
];

const Aviso = ({ m }) =>
  m.texto ? (
    <p
      className={m.tipo === "ok" ? "msg" : "err"}
      role={m.tipo === "ok" ? "status" : "alert"}
    >
      {m.texto}
    </p>
  ) : null;
const Campo = ({ t, children }) => (
  <label>
    {t}
    {children}
  </label>
);

function Inicio({ huesped, res, sesion }) {
  const mias = res.filter((r) => r.titular === huesped.id);
  const correo = huesped.correo.toLowerCase();
  const citas = leer(sesion, "spa", CITAS).filter(
    (c) =>
      c.correo?.toLowerCase() === correo &&
      ACTIVAS_SPA.includes(c.estado) &&
      c.dia >= fecha(),
  );
  const viajes = leer(sesion, "Transporte", VIAJES).filter(
    (v) => v.nombre === huesped.nombre && v.estado !== "Cancelada",
  );
  // El saldo estimado de alojamiento se sustituye cuando se factura el hospedaje.
  const facturas = leer(sesion, "facturacion", []).filter(
    (f) => f.emitida && !f.anulada && f.titular === huesped.id,
  );
  const cuenta = mias
    .filter((r) => r.e !== "Cancelada")
    .map((r) => {
      const emitidas = facturas.filter((f) => f.reserva === r.id);
      const hospedajeFacturado = emitidas.some((f) =>
        f.lineas.some((linea) => linea.origen === "RES:" + r.id),
      );
      const importes = emitidas.map(calcularFactura);
      return {
        r,
        total:
          (hospedajeFacturado ? 0 : noches(r.a, r.s) * r.precio) +
          fromCent(importes.reduce((suma, importe) => suma + importe.total, 0)),
        pagado:
          (hospedajeFacturado ? 0 : r.pagado || 0) +
          fromCent(
            importes.reduce((suma, importe) => suma + importe.pagado, 0),
          ),
        comprobantes: emitidas.map((f) => f.id).join(", "),
      };
    });
  const saldo = cuenta.reduce((n, x) => n + x.total - x.pagado, 0);
  return (
    <div>
      <div className="metric-grid">
        {[
          [cuenta.length, "Reservas activas"],
          [citas.length, "Citas de spa próximas"],
          [viajes.length, "Traslados solicitados"],
          [crc(saldo), "Saldo de reservas y facturas"],
        ].map(([v, t]) => (
          <article className="metric-card" key={t}>
            <div className="metric-head">
              <span>{t}</span>
            </div>
            <strong>{v}</strong>
          </article>
        ))}
      </div>
      <section className="surface-card">
        <h2>Mi estado de cuenta</h2>
        <T
          h={["Reserva", "Habitación", "Noches", "Total", "Pagado", "Saldo"]}
          rows={cuenta.map(({ r, total, pagado, comprobantes }) => [
            comprobantes ? r.id + " · " + comprobantes : r.id,
            r.t,
            noches(r.a, r.s),
            crc(total),
            crc(pagado),
            crc(total - pagado),
          ])}
        />
        {!cuenta.length && <p className="note">No tiene reservas activas.</p>}
        <p className="note">
          El saldo incluye el alojamiento y los cargos facturados de la estadía.
        </p>
      </section>
    </div>
  );
}

function Habitaciones({ huesped, res, sesion }) {
  const [habs] = useDatos(sesion, "habitaciones", HABITACIONES);
  const [web, setWeb] = useDatos(sesion, "web", []);
  const [f, setF] = useState({ a: "", s: "", personas: 1 });
  const [lista, setLista] = useState(null);
  const [m, setM] = useState({});
  const cambiar = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const buscar = (e) => {
    e.preventDefault();
    if (!f.a || !f.s || f.a < fecha() || f.s <= f.a) {
      setLista(null);
      setM({
        tipo: "err",
        texto:
          "Revise las fechas: la entrada no puede ser pasada y la salida debe ser posterior.",
      });
      return;
    }
    const libres = habs.filter(
      (h) =>
        h.habilitada !== false &&
        !h.bloqueada &&
        (h.capacidad || 4) >= Number(f.personas) &&
        !res.some(
          (r) =>
            r.numero === h.numero &&
            ["Confirmada", "En estadía"].includes(r.e) &&
            r.a < f.s &&
            r.s > f.a,
        ),
    );
    const tipos = Object.keys(TARIFAS)
      .map((t) => ({ t, n: libres.filter((h) => h.tipo === t).length }))
      .filter((x) => x.n > 0);
    setLista(tipos);
    setM(
      tipos.length
        ? {}
        : {
            tipo: "err",
            texto: "No hay habitaciones disponibles para esas fechas.",
          },
    );
  };
  const solicitar = (t) => {
    const repetida = web.some(
      (s) =>
        s.estado === "Pendiente" &&
        !s.reserva &&
        s.correo === huesped.correo &&
        s.a === f.a &&
        s.s === f.s &&
        s.t === t,
    );
    if (repetida)
      return setM({
        tipo: "err",
        texto: "Ya existe una solicitud pendiente para esas fechas.",
      });
    const id = codigo("WEB", web);
    setWeb([
      {
        id,
        nombre: huesped.nombre,
        correo: huesped.correo,
        telefono: huesped.telefono,
        t,
        a: f.a,
        s: f.s,
        personas: Number(f.personas),
        tipo: "Alojamiento",
        estado: "Pendiente",
      },
      ...web,
    ]);
    anotar(sesion, "HRS", "Web", id, "Solicitud web", "Alojamiento");
    setM({
      tipo: "ok",
      texto:
        id +
        " enviada. Recepción la confirmará; la solicitud no bloquea noches.",
    });
  };
  return (
    <section className="surface-card">
      <h2>Buscar alojamiento</h2>
      <form className="formulario-h" onSubmit={buscar}>
        <Campo t="Entrada">
          <input
            type="date"
            min={fecha()}
            value={f.a}
            onChange={cambiar("a")}
          />
        </Campo>
        <Campo t="Salida">
          <input
            type="date"
            min={f.a || fecha()}
            value={f.s}
            onChange={cambiar("s")}
          />
        </Campo>
        <Campo t="Personas">
          <select value={f.personas} onChange={cambiar("personas")}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </Campo>
        <button className="btn">Buscar</button>
      </form>
      <Aviso m={m} />
      {lista && lista.length > 0 && (
        <T
          h={[
            "Habitación",
            "Disponibles",
            "Por noche",
            "Total de la estadía",
            "",
          ]}
          rows={lista.map(({ t, n }) => [
            t,
            n,
            crc(TARIFAS[t]),
            crc(TARIFAS[t] * noches(f.a, f.s)),
            <button className="btn sm" onClick={() => solicitar(t)}>
              Solicitar
            </button>,
          ])}
        />
      )}
      <p className="note">
        Ingreso 3 PM y salida 12 PM. Recepción confirma cada solicitud.
      </p>
    </section>
  );
}

function MisReservas({ huesped, res, sesion }) {
  const [web, setWeb] = useDatos(sesion, "web", []);
  const [sel, setSel] = useState(null);
  const [d, setD] = useState({ a: "", s: "", motivo: "" });
  const [m, setM] = useState({});
  const mias = res.filter((r) => r.titular === huesped.id);
  const solicitudes = web.filter((s) => s.correo === huesped.correo);
  const abrir = (r, tipo) => {
    setSel({ r, tipo });
    setD({ a: r.a, s: r.s, motivo: "" });
    setM({});
  };
  const enviar = (e) => {
    e.preventDefault();
    const { r, tipo } = sel;
    if (!d.motivo.trim())
      return setM({ tipo: "err", texto: "Escriba el motivo de la solicitud." });
    if (tipo === "Cambio" && (d.a < fecha() || d.s <= d.a))
      return setM({
        tipo: "err",
        texto: "Revise las fechas: la salida debe ser posterior a la entrada.",
      });
    if (web.some((s) => s.estado === "Pendiente" && s.reserva === r.id))
      return setM({
        tipo: "err",
        texto: "Ya existe una solicitud pendiente para esta reserva.",
      });
    const id = codigo("WEB", web);
    setWeb([
      {
        ...r,
        nombre: r.g,
        correo: huesped.correo,
        telefono: huesped.telefono,
        id,
        reserva: r.id,
        tipo,
        motivo: d.motivo.trim(),
        a: tipo === "Cambio" ? d.a : r.a,
        s: tipo === "Cambio" ? d.s : r.s,
        estado: "Pendiente",
      },
      ...web,
    ]);
    anotar(sesion, "HRS", "Web", id, "Solicitud web", tipo + " " + r.id);
    setSel(null);
    setM({
      tipo: "ok",
      texto:
        id +
        " enviada. Recepción responderá su solicitud de " +
        tipo.toLowerCase() +
        ".",
    });
  };
  return (
    <div>
      <section className="surface-card">
        <h2>Mis reservas</h2>
        <Aviso m={m} />
        <T
          h={["Reserva", "Habitación", "Entrada", "Salida", "Estado", ""]}
          rows={mias.map((r) => [
            r.id,
            r.t + (r.numero ? " · " + r.numero : ""),
            mostrarFecha(r.a),
            mostrarFecha(r.s),
            <Bd t={r.e} />,
            r.e === "Confirmada" && r.a >= fecha() ? (
              <span className="acciones-h">
                <button className="btn sm" onClick={() => abrir(r, "Cambio")}>
                  Solicitar cambio
                </button>
                <button
                  className="btn sm"
                  onClick={() => abrir(r, "Cancelación")}
                >
                  Solicitar cancelación
                </button>
              </span>
            ) : (
              ""
            ),
          ])}
        />
        {!mias.length && <p className="note">Todavía no tiene reservas.</p>}
        {sel && (
          <form
            className="formulario-h"
            onSubmit={enviar}
            style={{ marginTop: 16 }}
          >
            <h2 style={{ gridColumn: "1 / -1" }}>
              {sel.tipo} de la reserva {sel.r.id}
            </h2>
            {sel.tipo === "Cambio" && (
              <>
                <Campo t="Nueva entrada">
                  <input
                    type="date"
                    min={fecha()}
                    value={d.a}
                    onChange={(e) => setD({ ...d, a: e.target.value })}
                  />
                </Campo>
                <Campo t="Nueva salida">
                  <input
                    type="date"
                    min={d.a}
                    value={d.s}
                    onChange={(e) => setD({ ...d, s: e.target.value })}
                  />
                </Campo>
              </>
            )}
            <Campo t="Motivo">
              <input
                value={d.motivo}
                onChange={(e) => setD({ ...d, motivo: e.target.value })}
                maxLength={120}
              />
            </Campo>
            <button className="btn">Enviar solicitud</button>
            <button
              type="button"
              className="btn sm"
              onClick={() => setSel(null)}
            >
              Cancelar
            </button>
          </form>
        )}
      </section>
      <section className="surface-card">
        <h2>Mis solicitudes</h2>
        <T
          h={["Solicitud", "Tipo", "Detalle", "Período", "Estado"]}
          rows={solicitudes.map((s) => [
            s.id,
            s.tipo,
            s.reserva || s.t,
            mostrarFecha(s.a) + " – " + mostrarFecha(s.s),
            <Bd t={s.estado} />,
          ])}
        />
        {!solicitudes.length && (
          <p className="note">Aún no ha enviado solicitudes.</p>
        )}
      </section>
    </div>
  );
}

function Spa({ huesped, sesion }) {
  const [citas, setCitas] = useDatos(sesion, "spa", CITAS);
  const [horario] = useDatos(sesion, "horario", HORARIO);
  const [servicios] = useDatos(sesion, "servicios", TRATAMIENTOS);
  const oferta = servicios.filter((s) => s.activo !== false);
  const [f, setF] = useState({
    serv: oferta[0]?.nombre || "",
    dia: "",
    hora: "",
    personas: 1,
  });
  const [m, setM] = useState({});
  const sv = oferta.find((s) => s.nombre === f.serv);
  const correo = huesped.correo.toLowerCase();
  const libre = (hora) => {
    const ini = minutos(hora),
      fin = ini + sv.minutos;
    const ocupadas = citas
      .filter(
        (c) =>
          c.dia === f.dia &&
          ACTIVAS_SPA.includes(c.estado) &&
          minutos(c.hora) < fin &&
          minutos(c.hora) + c.minutos > ini,
      )
      .reduce((n, c) => n + (c.personas || 1), 0);
    return ocupadas + Number(f.personas) <= horario.cupos;
  };
  const ahora = new Date().toTimeString().slice(0, 5);
  const horas = [];
  if (sv && f.dia && f.dia >= fecha())
    for (
      let t = minutos(horario.inicio);
      t + sv.minutos <= minutos(horario.fin);
      t += 30
    ) {
      const h = reloj(t);
      if ((f.dia > fecha() || h > ahora) && libre(h)) horas.push(h);
    }
  const reservar = (e) => {
    e.preventDefault();
    if (!sv || !f.dia || f.dia < fecha() || !f.hora)
      return setM({
        tipo: "err",
        texto: "Elija el tratamiento, la fecha y una hora disponible.",
      });
    const id = codigo("SPA", citas);
    setCitas([
      ...citas,
      {
        id,
        nombre: huesped.nombre,
        dia: f.dia,
        hora: f.hora,
        servicios: [sv.nombre],
        minutos: sv.minutos,
        estado: "Confirmada",
        personas: Number(f.personas),
        canal: "Web",
        correo: huesped.correo,
        telefono: huesped.telefono,
        total: sv.precio * Number(f.personas),
        moneda: sv.moneda || "CRC",
        referencia: "",
      },
    ]);
    anotar(sesion, "HRS", "Web", id, "Cita de spa", sv.nombre);
    setF({ ...f, hora: "" });
    setM({
      tipo: "ok",
      texto:
        "Cita " +
        id +
        " confirmada para el " +
        mostrarFecha(f.dia) +
        " a las " +
        f.hora +
        ".",
    });
  };
  const cancelar = (id) => {
    setCitas(
      citas.map((c) =>
        c.id === id
          ? { ...c, estado: "Cancelada", motivo: "Cancelada por el cliente" }
          : c,
      ),
    );
    anotar(
      sesion,
      "HRS",
      "Web",
      id,
      "Cancelar cita",
      "Cancelada por el cliente",
    );
    setM({ tipo: "ok", texto: "La cita " + id + " fue cancelada." });
  };
  const mias = citas.filter((c) => c.correo?.toLowerCase() === correo);
  return (
    <div>
      <section className="surface-card">
        <h2>Reservar una cita de spa</h2>
        <form className="formulario-h" onSubmit={reservar}>
          <Campo t="Tratamiento">
            <select
              value={f.serv}
              onChange={(e) => setF({ ...f, serv: e.target.value, hora: "" })}
            >
              {oferta.map((s) => (
                <option key={s.id || s.nombre} value={s.nombre}>
                  {s.nombre} · {s.minutos} min · {crc(s.precio)}
                </option>
              ))}
            </select>
          </Campo>
          <Campo t="Fecha">
            <input
              type="date"
              min={fecha()}
              value={f.dia}
              onChange={(e) => setF({ ...f, dia: e.target.value, hora: "" })}
            />
          </Campo>
          <Campo t="Personas">
            <select
              value={f.personas}
              onChange={(e) =>
                setF({ ...f, personas: e.target.value, hora: "" })
              }
            >
              {[1, 2].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Campo>
          <Campo t="Hora disponible">
            <select
              value={f.hora}
              onChange={(e) => setF({ ...f, hora: e.target.value })}
              disabled={!horas.length}
            >
              <option value="">
                {f.dia
                  ? horas.length
                    ? "Elija una hora"
                    : "Sin horarios libres"
                  : "Elija una fecha"}
              </option>
              {horas.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </Campo>
          <button className="btn">Reservar cita</button>
        </form>
        <Aviso m={m} />
        <p className="note">
          Atención de {horario.inicio} a {horario.fin}. Cupos por horario:{" "}
          {horario.cupos} personas.
        </p>
      </section>
      <section className="surface-card">
        <h2>Mis citas</h2>
        <T
          h={[
            "Cita",
            "Tratamiento",
            "Fecha",
            "Hora",
            "Personas",
            "Total",
            "Estado",
            "",
          ]}
          rows={mias.map((c) => [
            c.id,
            c.servicios.join(", "),
            mostrarFecha(c.dia),
            c.hora,
            c.personas || 1,
            crc(c.total),
            <Bd t={c.estado} />,
            c.estado === "Confirmada" && c.dia > fecha() ? (
              <button className="btn sm" onClick={() => cancelar(c.id)}>
                Cancelar
              </button>
            ) : (
              ""
            ),
          ])}
        />
        {!mias.length && <p className="note">Aún no tiene citas de spa.</p>}
      </section>
    </div>
  );
}

const TRAYECTOS = {
  "Aeropuerto al hotel": ["Aeropuerto Juan Santamaría", "Hotel Taormina"],
  "Hotel al aeropuerto": ["Hotel Taormina", "Aeropuerto Juan Santamaría"],
  "Otro destino": ["Hotel Taormina", ""],
};
function Transporte({ huesped, res, sesion }) {
  const [viajes, setViajes] = useDatos(sesion, "Transporte", VIAJES);
  const [f, setF] = useState({
    tr: "Aeropuerto al hotel",
    otro: "",
    dia: "",
    hora: "",
    personas: 1,
  });
  const [m, setM] = useState({});
  const cambiar = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ref =
    res.find(
      (r) =>
        r.titular === huesped.id && ["Confirmada", "En estadía"].includes(r.e),
    )?.id || "";
  const enviar = (e) => {
    e.preventDefault();
    const [origen, dest] = TRAYECTOS[f.tr];
    const destino = f.tr === "Otro destino" ? f.otro.trim() : dest;
    if (!f.dia || f.dia < fecha() || !f.hora || !destino)
      return setM({
        tipo: "err",
        texto: "Complete la fecha, la hora y el destino.",
      });
    const id = codigo("TRA", viajes);
    setViajes([
      ...viajes,
      {
        id,
        referencia: ref,
        nombre: huesped.nombre,
        dia: f.dia,
        hora: f.hora,
        origen,
        destino,
        personas: Number(f.personas),
        estado: "Pendiente",
      },
    ]);
    anotar(
      sesion,
      "HRS",
      "Web",
      id,
      "Solicitud de transporte",
      origen + " a " + destino,
    );
    setM({
      tipo: "ok",
      texto: "Solicitud " + id + " enviada. Recepción confirmará el traslado.",
    });
    setF({ ...f, otro: "", hora: "" });
  };
  const cancelar = (id) => {
    setViajes(
      viajes.map((v) => (v.id === id ? { ...v, estado: "Cancelada" } : v)),
    );
    setM({ tipo: "ok", texto: "El traslado " + id + " fue cancelado." });
  };
  const mios = viajes.filter((v) => v.nombre === huesped.nombre);
  return (
    <div>
      <section className="surface-card">
        <h2>Solicitar un traslado</h2>
        <form className="formulario-h" onSubmit={enviar}>
          <Campo t="Trayecto">
            <select value={f.tr} onChange={cambiar("tr")}>
              {Object.keys(TRAYECTOS).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Campo>
          {f.tr === "Otro destino" && (
            <Campo t="Destino">
              <input value={f.otro} onChange={cambiar("otro")} maxLength={80} />
            </Campo>
          )}
          <Campo t="Fecha">
            <input
              type="date"
              min={fecha()}
              value={f.dia}
              onChange={cambiar("dia")}
            />
          </Campo>
          <Campo t="Hora">
            <input type="time" value={f.hora} onChange={cambiar("hora")} />
          </Campo>
          <Campo t="Personas">
            <select value={f.personas} onChange={cambiar("personas")}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Campo>
          <button className="btn">Solicitar traslado</button>
        </form>
        <Aviso m={m} />
      </section>
      <section className="surface-card">
        <h2>Mis traslados</h2>
        <T
          h={[
            "Traslado",
            "Fecha",
            "Hora",
            "Origen",
            "Destino",
            "Personas",
            "Estado",
            "",
          ]}
          rows={mios.map((v) => [
            v.id,
            mostrarFecha(v.dia),
            v.hora,
            v.origen,
            v.destino,
            v.personas,
            <Bd t={v.estado} />,
            v.estado === "Pendiente" ? (
              <button className="btn sm" onClick={() => cancelar(v.id)}>
                Cancelar
              </button>
            ) : (
              ""
            ),
          ])}
        />
        {!mios.length && (
          <p className="note">Aún no ha solicitado traslados.</p>
        )}
      </section>
    </div>
  );
}

const SERVICIOS = [
  ["Restaurante 11th Avenue", "Cocina internacional."],
  ["Jungle Bar", "Coctelería y ambiente tropical."],
  ["Play Bar", "Juegos y entretenimiento."],
  ["Sport Bar", "Deportes en pantallas."],
  ["Casino", "Máquinas y mesas de juego."],
  ["Gimnasio", "Equipo de ejercicio para los huéspedes."],
  ["Salón de belleza", "Cuidado personal."],
];
function Servicios() {
  return (
    <section className="surface-card">
      <h2>Servicios del hotel</h2>
      <T h={["Servicio", "Descripción"]} rows={SERVICIOS} />
      <p className="note">
        Restaurante, bar, casino y hotel abren las 24 horas. Para eventos y
        salones, consulte en recepción.
      </p>
    </section>
  );
}

export const SECCIONES_HUESPED = [
  { id: "estadia", titulo: "Mi estadía", icono: "⌂" },
  { id: "habitaciones", titulo: "Habitaciones", icono: "▣" },
  { id: "reservas", titulo: "Mis reservas", icono: "▤" },
  { id: "spa", titulo: "Spa", icono: "✧" },
  { id: "transporte", titulo: "Transporte", icono: "↘" },
  { id: "servicios", titulo: "Servicios del hotel", icono: "▦" },
];

export default function Inquilino({ vista, huesped, res, setRes }) {
  const p = { huesped, res, sesion: setRes };
  return (
    <div className="portal">
      {vista === "estadia" && <Inicio {...p} />}
      {vista === "habitaciones" && <Habitaciones {...p} />}
      {vista === "reservas" && <MisReservas {...p} />}
      {vista === "spa" && <Spa {...p} />}
      {vista === "transporte" && <Transporte {...p} />}
      {vista === "servicios" && <Servicios />}
    </div>
  );
}
