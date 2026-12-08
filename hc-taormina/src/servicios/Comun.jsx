import { useState, useEffect, useRef } from "react";
import { fecha } from "../datos";
import { T } from "../Ui";
import "./servicios.css";

// Guarda los datos de la prueba mientras se navega por el menú.
const sesiones = new WeakMap();
export function useDatos(sesion, clave, inicial) {
  const [valor, cambiar] = useState(
    () => sesiones.get(sesion)?.[clave] ?? inicial,
  );

  function guardar(nuevo, cambiosRelacionados = {}) {
    if (sesion)
      sesiones.set(sesion, {
        ...sesiones.get(sesion),
        ...cambiosRelacionados,
        [clave]: nuevo,
      });
    cambiar(nuevo);
  }
  return [valor, guardar];
}

export const codigo = (prefijo, lista) =>
  prefijo + "-" + String(lista.length + 1).padStart(3, "0");
export const mostrarFecha = (dia) => dia.split("-").reverse().join("/");
export const normalizar = (texto) =>
  texto
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export const coincide = (q, ...campos) =>
  normalizar(campos.join(" ")).includes(normalizar(q));
export const reemplazar = (lista, item) =>
  lista.map((x) => (x.id === item.id ? item : x));
export const minutos = (hora) =>
  Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
export const reloj = (n) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export const pasado = (dia, hora) => new Date(dia + "T" + hora) <= new Date();

// Las tablas muestran hasta 50 filas por página.
export function Tabla({
  columnas,
  filas,
  vacio = "No hay resultados para estos filtros.",
}) {
  const [pagina, ir] = useState(0);
  const ultima = Math.max(0, Math.ceil(filas.length / 50) - 1);
  const actual = Math.min(pagina, ultima);
  if (!filas.length) return <p className="vacio">{vacio}</p>;
  return (
    <>
      <T
        h={columnas}
        rows={filas.slice(actual * 50, actual * 50 + 50).map((fila) =>
          fila.map((valor, i) => (
            <div className="celda" data-campo={columnas[i]}>
              {valor}
            </div>
          )),
        )}
      />
      {ultima > 0 && (
        <div className="fila pie">
          <button
            className="btn sm"
            disabled={!actual}
            onClick={() => ir(actual - 1)}
          >
            Anterior
          </button>
          {actual + 1} / {ultima + 1}
          <button
            className="btn sm"
            disabled={actual === ultima}
            onClick={() => ir(actual + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
    </>
  );
}

export function Barra({ titulo, cantidad, nuevo, abrir, children }) {
  return (
    <>
      <div className="fila encabezado">
        <h2>
          {titulo} <small>({cantidad})</small>
        </h2>
        {nuevo && (
          <button className="btn" onClick={abrir}>
            <span aria-hidden="true">＋ </span>
            {nuevo}
          </button>
        )}
      </div>
      <div className="fila filtros">{children}</div>
    </>
  );
}

export function Buscar({ valor, cambiar, texto }) {
  return (
    <label className="buscar">
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <circle cx="10" cy="10" r="7" />
        <path d="m15 15 6 6" />
      </svg>
      <input
        type="search"
        aria-label={texto}
        placeholder={texto}
        value={valor}
        onChange={(e) => cambiar(e.target.value)}
      />
    </label>
  );
}

export function Filtro({ valor, cambiar, todos, opciones }) {
  return (
    <select
      aria-label={todos}
      value={valor}
      onChange={(e) => cambiar(e.target.value)}
    >
      <option value="">{todos}</option>
      {opciones.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
}

export function Ventana({ titulo, cerrar, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialogo = ref.current;
    dialogo.showModal();
    return () => dialogo.close();
  }, []);
  return (
    <dialog
      className="panelHotel"
      ref={ref}
      onCancel={cerrar}
      aria-label={titulo}
    >
      <div className="fila encabezado">
        <h2>{titulo}</h2>
        <button
          type="button"
          className="cerrar"
          aria-label="Cerrar"
          onClick={cerrar}
        >
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Pie({ cerrar, accion, error, ocupado = false }) {
  return (
    <>
      {error && (
        <p role="alert" className="err">
          {error}
        </p>
      )}
      <div className="fila pie">
        <button
          type="button"
          className="btn sm"
          onClick={cerrar}
          disabled={ocupado}
        >
          Volver
        </button>
        <button className="btn" type="submit" disabled={ocupado}>
          {accion}
        </button>
      </div>
    </>
  );
}

export function Confirmar({ texto, accion, cerrar, aceptar }) {
  return (
    <Ventana titulo={accion} cerrar={cerrar}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          aceptar();
          cerrar();
        }}
      >
        <p>{texto}</p>
        <Pie cerrar={cerrar} accion={accion} />
      </form>
    </Ventana>
  );
}

export function Cliente({ nombre, cambiar, etiqueta = "Cliente" }) {
  return (
    <label>
      {etiqueta}
      <input
        required
        maxLength={80}
        list="personasHotel"
        placeholder="Nombre completo"
        value={nombre}
        onChange={(e) => cambiar(e.target.value)}
      />
    </label>
  );
}

export const leer = (sesion, clave, inicial = []) =>
  sesiones.get(sesion)?.[clave] ?? inicial;
export const ahora = () =>
  fecha() + "T" + new Date().toTimeString().slice(0, 5);
export const momento = (valor) =>
  valor ? mostrarFecha(valor.slice(0, 10)) + " " + valor.slice(11, 16) : "—";
export const telefonoValido = (t) =>
  /^(?:\d{4}-?\d{4}|\+[1-9]\d{6,14})$/.test(t);
export const correoValido = (t) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t);
export const guardarItem = (lista, item) =>
  lista.some((x) => x.id === item.id)
    ? reemplazar(lista, item)
    : [item, ...lista];
export function anotar(sesion, modulo, autor, id, accion, detalle = "") {
  const registro = { fecha: ahora(), modulo, autor, id, accion, detalle };
  sesiones.set(sesion, {
    ...sesiones.get(sesion),
    bitacora: [registro, ...leer(sesion, "bitacora")],
  });
}

export function Periodo({ valor, cambiar }) {
  return (
    <>
      <label>
        Desde
        <input
          type="date"
          value={valor[0]}
          onChange={(e) => cambiar([e.target.value, valor[1]])}
        />
      </label>
      <label>
        Hasta
        <input
          type="date"
          value={valor[1]}
          onChange={(e) => cambiar([valor[0], e.target.value])}
        />
      </label>
      {valor.some(Boolean) && (
        <button className="enlace" onClick={() => cambiar(["", ""])}>
          Limpiar fechas
        </button>
      )}
      {valor[1] && valor[0] > valor[1] && (
        <span className="err" role="alert">
          La fecha final es anterior a la inicial.
        </span>
      )}
    </>
  );
}
export const enPeriodo = (r, dia, fin = dia) =>
  (!r[0] || fin >= r[0]) && (!r[1] || dia <= r[1]) && (!r[1] || r[0] <= r[1]);
export function Bitacora({ sesion, modulo }) {
  const [busqueda, buscar] = useState("");
  const [rango, periodo] = useState(["", ""]);
  const lista = leer(sesion, "bitacora").filter(
    (x) =>
      x.modulo === modulo &&
      coincide(busqueda, x.id, x.autor, x.accion, x.detalle) &&
      enPeriodo(rango, x.fecha.slice(0, 10)),
  );
  return (
    <section className="card">
      <Barra titulo="Bitácora de cambios" cantidad={lista.length}>
        <Buscar
          valor={busqueda}
          cambiar={buscar}
          texto="Usuario, acción o código"
        />
        <Periodo valor={rango} cambiar={periodo} />
      </Barra>
      <Tabla
        columnas={[
          "Fecha y hora",
          "Usuario o canal",
          "Registro",
          "Acción",
          "Detalle",
        ]}
        filas={lista.map((x) => [
          momento(x.fecha),
          x.autor,
          x.id,
          x.accion,
          x.detalle,
        ])}
        vacio="No hay cambios registrados en esta consulta."
      />
    </section>
  );
}

export function Campo({
  titulo,
  n,
  v,
  opciones,
  opcional = false,
  tipo = "text",
  ancho = false,
  ...props
}) {
  const attrs = { name: n, required: !opcional, ...props };
  if (props.value === undefined) attrs.defaultValue = v ?? "";
  return (
    <label className={ancho ? "ancho" : ""}>
      {titulo}
      {opciones ? (
        <select {...attrs}>
          <option value="">{opcional ? "Ninguno" : "Seleccione"}</option>
          {opciones.map((o) => (
            <option key={o.id ?? o} value={o.id ?? o}>
              {o.nombre ?? o}
            </option>
          ))}
        </select>
      ) : (
        <input type={tipo} {...attrs} />
      )}
    </label>
  );
}
export function Formulario({
  titulo,
  cerrar,
  guardar,
  accion = "Guardar",
  children,
}) {
  const [error, indicar] = useState("");

  // Revisa los campos obligatorios y mantiene el formulario abierto si hay un error.
  function enviar(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const datos = Object.fromEntries(new FormData(form));
    for (const k in datos) datos[k] = datos[k].trim();
    for (const input of form.elements) {
      if (!input.disabled && input.required && !input.value.trim())
        return indicar("Complete los campos obligatorios.");
    }
    const aviso = guardar(datos, form);
    if (aviso) indicar(aviso);
  }
  return (
    <Ventana titulo={titulo} cerrar={cerrar}>
      <form onSubmit={enviar}>
        <div className="campos">{children}</div>
        <Pie cerrar={cerrar} accion={accion} error={error} />
      </form>
    </Ventana>
  );
}
export function Detalle({ titulo, datos, cerrar, children }) {
  return (
    <Ventana titulo={titulo} cerrar={cerrar}>
      <dl className="ficha">
        {Object.entries(datos)
          .filter(([, v]) => v !== undefined && v !== "" && v !== null)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      {children}
    </Ventana>
  );
}
export function Historial({ sesion, id }) {
  const lista = leer(sesion, "bitacora").filter((x) => x.id === id);
  return lista.length ? (
    <>
      <h2>Historial de cambios</h2>
      <Tabla
        columnas={["Fecha", "Acción", "Detalle"]}
        filas={lista.map((x) => [momento(x.fecha), x.accion, x.detalle])}
      />
    </>
  ) : null;
}
