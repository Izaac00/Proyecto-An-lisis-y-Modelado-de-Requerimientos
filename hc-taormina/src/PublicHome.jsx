import { useState } from "react";
import { HABITACIONES, TARIFAS, fecha } from "./datos";
import { useDatos, anotar, codigo, mostrarFecha } from "./servicios/Comun";
import { fotoDe } from "./fotos";

const crc = (n) => "₡" + Number(n).toLocaleString("es-CR");
const noches = (a, s) =>
  Math.max(0, Math.round((new Date(s) - new Date(a)) / 86400000));
const SERVICIOS = [
  ["Restaurante 11th Avenue", "Cocina internacional."],
  ["Jungle Bar", "Coctelería y ambiente tropical."],
  ["Play Bar", "Juegos y entretenimiento."],
  ["Sport Bar", "Deportes en pantallas."],
  ["Casino", "Máquinas y mesas de juego."],
  ["Spa y masajes", "Relajación y bienestar."],
  ["Gimnasio y salón de belleza", "Ejercicio y cuidado personal."],
];

// Búsqueda de alojamiento abierta al público (HRS-036 y HRS-037).
// Escribe en las "solicitudes web" que recepción ve en el módulo de Reservas.
function useBusqueda(res, sesion) {
  const [habs] = useDatos(sesion, "habitaciones", HABITACIONES);
  const [web, setWeb] = useDatos(sesion, "web", []);
  const [f, setF] = useState({ a: "", s: "", personas: 1, tipo: "" });
  const [lista, setLista] = useState(null);
  const [elegida, setElegida] = useState(null);
  const [c, setC] = useState({ nombre: "", correo: "", telefono: "" });
  const [m, setM] = useState({});
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setCampo = (k) => (e) => setC({ ...c, [k]: e.target.value });

  const buscar = (e) => {
    e.preventDefault();
    setElegida(null);
    if (f.a < fecha() || f.s <= f.a) {
      setLista(null);
      return setM({
        tipo: "err",
        texto:
          "Revise las fechas: la llegada no puede ser pasada y la salida debe ser posterior.",
      });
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
      .filter((t) => !f.tipo || t === f.tipo)
      .map((t) => ({ t, n: libres.filter((h) => h.tipo === t).length }))
      .filter((x) => x.n > 0);
    setLista(tipos);
    setM(
      tipos.length
        ? {}
        : {
            tipo: "err",
            texto:
              "No hay habitaciones disponibles para esas fechas. Pruebe con otras fechas o tipos.",
          },
    );
    setTimeout(
      () =>
        document
          .getElementById("disponibilidad")
          ?.scrollIntoView({ behavior: "smooth" }),
      50,
    );
  };
  const enviar = (e) => {
    e.preventDefault();
    if (
      !c.nombre.trim() ||
      !/^\S+@\S+\.\S+$/.test(c.correo) ||
      !c.telefono.trim()
    )
      return setM({
        tipo: "err",
        texto: "Escriba su nombre, un correo válido y un teléfono.",
      });
    const repetida = web.some(
      (s) =>
        s.estado === "Pendiente" &&
        !s.reserva &&
        s.correo === c.correo.trim() &&
        s.a === f.a &&
        s.s === f.s &&
        s.t === elegida,
    );
    if (repetida)
      return setM({
        tipo: "err",
        texto:
          "Ya existe una solicitud pendiente con ese correo para esas fechas.",
      });
    const id = codigo("WEB", web);
    setWeb([
      {
        id,
        nombre: c.nombre.trim(),
        correo: c.correo.trim(),
        telefono: c.telefono.trim(),
        t: elegida,
        a: f.a,
        s: f.s,
        personas: Number(f.personas),
        tipo: "Alojamiento",
        estado: "Pendiente",
      },
      ...web,
    ]);
    anotar(sesion, "HRS", "Web", id, "Solicitud web", "Alojamiento");
    setElegida(null);
    setLista(null);
    setM({
      tipo: "ok",
      texto:
        "Solicitud " +
        id +
        " enviada. Guarde este código: recepción la confirmará y no bloquea noches hasta entonces.",
    });
  };
  return { f, set, buscar, lista, elegida, setElegida, c, setCampo, enviar, m };
}

function Resultados({ r }) {
  const { f, lista, elegida, setElegida, c, setCampo, enviar, m } = r;
  if (!lista && !m.texto) return null;
  return (
    <section className="sitio-seccion" id="disponibilidad" aria-live="polite">
      {m.texto && (
        <p
          className={m.tipo === "ok" ? "sitio-aviso ok" : "sitio-aviso err"}
          role={m.tipo === "ok" ? "status" : "alert"}
        >
          {m.texto}
        </p>
      )}
      {lista && lista.length > 0 && (
        <>
          <h2>
            Disponible del {mostrarFecha(f.a)} al {mostrarFecha(f.s)}
          </h2>
          <div className="sitio-cuadricula">
            {lista.map(({ t, n }) => (
              <article className="sitio-tarjeta" key={t}>
                <h3>{t}</h3>
                <p className="sitio-precio">
                  {crc(TARIFAS[t])} <small>por noche</small>
                </p>
                <p>
                  {noches(f.a, f.s)} noches ·{" "}
                  {crc(TARIFAS[t] * noches(f.a, f.s))}
                </p>
                <p className="sitio-menor">
                  {n} {n === 1 ? "habitación libre" : "habitaciones libres"}
                </p>
                <button className="gold-button" onClick={() => setElegida(t)}>
                  Solicitar
                </button>
              </article>
            ))}
          </div>
          {elegida && (
            <form className="sitio-contacto" onSubmit={enviar}>
              <h3>Sus datos para solicitar {elegida}</h3>
              <label>
                Nombre completo
                <input
                  value={c.nombre}
                  onChange={setCampo("nombre")}
                  autoComplete="name"
                />
              </label>
              <label>
                Correo
                <input
                  type="email"
                  value={c.correo}
                  onChange={setCampo("correo")}
                  autoComplete="email"
                />
              </label>
              <label>
                Teléfono
                <input
                  value={c.telefono}
                  onChange={setCampo("telefono")}
                  autoComplete="tel"
                />
              </label>
              <button className="gold-button">Enviar solicitud</button>
            </form>
          )}
        </>
      )}
    </section>
  );
}

export default function PublicHome({ res, sesion, irLogin }) {
  const r = useBusqueda(res, sesion);
  const [habs] = useDatos(sesion, "habitaciones", HABITACIONES);
  const foto = fotoDe("fachada");
  const capacidad = (t) =>
    Math.max(
      ...habs.filter((h) => h.tipo === t).map((h) => h.capacidad || 2),
      2,
    );
  return (
    <div className="sitio">
      <div className="sitio-anuncio">
        Reserve directo con el hotel y obtenga el mejor precio.{" "}
        <a href="#inicio">Consultar disponibilidad ↗</a>
      </div>
      <header className="sitio-encabezado">
        <a className="sitio-logo" href="#inicio">
          <strong>TAORMINA</strong>
          <small>HOTEL & CASINO</small>
        </a>
        <nav aria-label="Secciones del sitio">
          <a href="#inicio">Inicio</a>
          <a href="#habitaciones">Habitaciones</a>
          <a href="#servicios">Servicios</a>
          <a href="#eventos">Eventos</a>
          <a href="#traslado">Traslado</a>
          <button className="sitio-acceso" onClick={irLogin}>
            Iniciar sesión
          </button>
        </nav>
      </header>

      <section
        className="sitio-hero"
        id="inicio"
        style={
          foto
            ? {
                backgroundImage:
                  "linear-gradient(90deg,rgba(14,13,10,.92) 25%,rgba(14,13,10,.45)), url(" +
                  foto +
                  ")",
              }
            : undefined
        }
      >
        <div className="sitio-hero-texto">
          <p className="sitio-etiqueta">
            Hotel boutique en Barrio Amón, San José
          </p>
          <h1>
            Donde el lujo se encuentra con el estilo en el corazón de{" "}
            <em>San José.</em>
          </h1>
          <p>
            Cocina gourmet, casino, spa y entretenimiento de primer nivel, en un
            solo lugar.
          </p>
        </div>
        <form className="sitio-buscador" onSubmit={r.buscar}>
          <label>
            Llegada
            <input
              type="date"
              min={fecha()}
              value={r.f.a}
              onChange={r.set("a")}
              required
            />
          </label>
          <label>
            Salida
            <input
              type="date"
              min={r.f.a || fecha()}
              value={r.f.s}
              onChange={r.set("s")}
              required
            />
          </label>
          <label>
            Huéspedes
            <select value={r.f.personas} onChange={r.set("personas")}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "huésped" : "huéspedes"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Habitación
            <select value={r.f.tipo} onChange={r.set("tipo")}>
              <option value="">Cualquier tipo</option>
              {Object.keys(TARIFAS).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <button className="gold-button">Consultar disponibilidad</button>
        </form>
        <ul className="sitio-garantias">
          <li>✓ Solicitud directa con el hotel</li>
          <li>✓ Mejor precio directo</li>
          <li>✓ Cambios y cancelación en línea</li>
        </ul>
        <div className="sitio-pie-hero">
          <div>
            <p className="sitio-24">Abierto 24/7</p>
            <p>Restaurante, bar, casino y hotel</p>
          </div>
          <a className="sitio-traslado" href="#traslado">
            Reserve su traslado ›
          </a>
        </div>
      </section>

      <Resultados r={r} />

      <section className="sitio-seccion" id="habitaciones">
        <h2>Habitaciones y suites</h2>
        <div className="sitio-cuadricula">
          {Object.keys(TARIFAS).map((t) => (
            <article className="sitio-tarjeta" key={t}>
              <h3>{t}</h3>
              <p className="sitio-precio">
                Desde {crc(TARIFAS[t])} <small>por noche</small>
              </p>
              <p className="sitio-menor">Hasta {capacidad(t)} personas</p>
            </article>
          ))}
        </div>
      </section>

      <section className="sitio-seccion" id="servicios">
        <h2>Todo en un mismo lugar</h2>
        <div className="sitio-cuadricula">
          {SERVICIOS.map(([t, d]) => (
            <article className="sitio-tarjeta" key={t}>
              <h3>{t}</h3>
              <p>{d}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="sitio-seccion sitio-doble" id="eventos">
        <div>
          <h2>Eventos</h2>
          <p>
            Salones para reuniones y celebraciones. Consulte disponibilidad y
            condiciones directamente en recepción.
          </p>
        </div>
        <div id="traslado">
          <h2>Traslado</h2>
          <p>
            Solicite su traslado desde o hacia el aeropuerto. Inicie sesión con
            su cuenta de huésped para pedirlo y seguir su estado.
          </p>
          <button className="gold-button" onClick={irLogin}>
            Iniciar sesión
          </button>
        </div>
      </section>

      <footer className="sitio-pie">
        <a className="sitio-logo" href="#inicio">
          <strong>TAORMINA</strong>
          <small>HOTEL & CASINO</small>
        </a>
        <span>Barrio Amón, San José, Costa Rica</span>
        <button className="sitio-acceso" onClick={irLogin}>
          Iniciar sesión
        </button>
      </footer>
    </div>
  );
}
