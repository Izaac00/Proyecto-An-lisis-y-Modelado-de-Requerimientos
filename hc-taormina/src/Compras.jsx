import { useState } from "react";
import { PROV } from "./datos";
import { inventarioInicial } from "./Inventario";
import { useDatos, leer, anotar } from "./servicios/Comun";
import { hoy, crc, toCent } from "./facturacion/modelo";
import "./facturacion/facturacion.css";
const id = (p, a) => p + "-" + String(a.length + 1).padStart(4, "0");
const campo = (nombre, contenido) => (
  <label>
    {nombre}
    {contenido}
  </label>
);
const redondearCantidad = (cantidad) => Number(cantidad.toFixed(3));
const cantidadValida = (valor) =>
  /^\d+(\.\d{1,3})?$/.test(valor) && Number(valor) <= 999999.999;

function estadoOrden(orden) {
  if (orden.estado) return orden.estado;
  if (orden.recibida >= orden.cantidad) return "Recibida";
  return orden.recibida ? "Parcial" : "Pendiente";
}

export default function Compras({ setRes, cuenta, puede }) {
  const inv = leer(setRes, "inventario", inventarioInicial);
  const [db, guardar] = useDatos(setRes, "compras", {
    proveedores: PROV.map((p) => ({ ...p, contacto: "", activo: true })),
    cotizaciones: [],
    ordenes: [],
  });
  const [tab, cambiarPestana] = useState("Proveedores");
  const [edit, editarProveedor] = useState(null);
  const [msg, mostrarAviso] = useState("");
  const [errorRecepcion, mostrarErrorRecepcion] = useState(null);
  const { proveedores, cotizaciones, ordenes } = db;
  const gestionar = puede("compras", "gestionar"),
    recibir = puede("compras", "recibir");
  const guardarRegistro = (k, r) => {
    guardar({
      ...db,
      [k]: db[k].some((x) => x.id === r.id)
        ? db[k].map((x) => (x.id === r.id ? r : x))
        : [...db[k], r],
    });
    anotar(setRes, "COM", cuenta.u, r.id, k + " actualizado");
    editarProveedor(null);
    mostrarAviso("Registro guardado: " + r.id);
  };
  const datos = (e) => Object.fromEntries(new FormData(e.currentTarget));
  function proveedor(e) {
    e.preventDefault();
    if (!gestionar) return;
    let f = datos(e);
    if (
      !f.n.trim() ||
      proveedores.some(
        (p) =>
          p.id !== edit?.id && p.n.toLowerCase() === f.n.trim().toLowerCase(),
      )
    )
      return mostrarAviso("Nombre vacío o duplicado.");
    guardarRegistro("proveedores", {
      ...f,
      n: f.n.trim(),
      dias: Number(f.dias),
      activo: f.activo === "si",
      id: edit?.id || id("PRV", proveedores),
    });
  }
  function cotizar(e) {
    e.preventDefault();
    if (!gestionar) return;
    const f = datos(e),
      p = inv.productos.find((x) => x.c === f.producto),
      s = inv.solicitudes.find((x) => x.id === f.solicitud);
    if (
      !p ||
      p.activo === false ||
      !proveedores.some((x) => x.id === f.proveedor && x.activo) ||
      !(+f.cantidad > 0) ||
      !(+f.precio > 0) ||
      (f.solicitud &&
        (!s ||
          s.estado === "Cancelada" ||
          s.producto !== p.c ||
          +f.cantidad > s.cantidad - s.recibida))
    )
      return mostrarAviso(
        "Revise producto, proveedor, cantidades y solicitud.",
      );
    guardarRegistro("cotizaciones", {
      ...f,
      id: id("COT", cotizaciones),
      cantidad: +f.cantidad,
      precio: +f.precio,
      dia: hoy(),
    });
  }
  function ordenar(c) {
    if (
      !gestionar ||
      ordenes.some((o) => o.cotizacion === c.id) ||
      !proveedores.some((p) => p.id === c.proveedor && p.activo)
    )
      return;
    const s = inv.solicitudes.find((x) => x.id === c.solicitud);
    if (
      c.solicitud &&
      (!s ||
        s.estado === "Cancelada" ||
        c.cantidad +
          ordenes
            .filter((o) => o.solicitud === s.id)
            .reduce((a, o) => a + o.cantidad - o.recibida, 0) >
          s.cantidad - s.recibida)
    )
      return mostrarAviso("La solicitud ya tiene cantidades comprometidas.");
    guardarRegistro("ordenes", {
      ...c,
      id: id("OC", ordenes),
      cotizacion: c.id,
      recibida: 0,
      recepciones: [],
      dia: hoy(),
    });
    cambiarPestana("Órdenes");
  }

  // Solo lo aceptado entra al inventario y descuenta el saldo de la orden.
  function recepcion(e, ordenAbierta) {
    e.preventDefault();
    const formulario = e.currentTarget;
    const entrega = datos(e);
    const comprasActuales = leer(setRes, "compras", db);
    const orden = comprasActuales.ordenes.find((o) => o.id === ordenAbierta.id);
    const inventario = leer(setRes, "inventario", inventarioInicial);
    const producto = inventario.productos.find((p) => p.c === orden?.producto);
    const solicitud = inventario.solicitudes.find(
      (s) => s.id === orden?.solicitud,
    );
    mostrarAviso("");

    function rechazar(texto) {
      mostrarErrorRecepcion({ orden: ordenAbierta.id, texto });
    }

    if (!recibir)
      return rechazar("No tiene permisos para realizar esta acción.");
    if (!orden || !["Pendiente", "Parcial"].includes(estadoOrden(orden))) {
      return rechazar("La orden ya no admite recepciones.");
    }
    if (
      orden.recibida !== ordenAbierta.recibida ||
      orden.cantidad !== ordenAbierta.cantidad
    ) {
      return rechazar("El saldo cambió. Vuelva a abrir la orden.");
    }
    if (!producto || producto.activo === false) {
      return rechazar("El producto de la orden no está disponible.");
    }
    if (
      !cantidadValida(entrega.aceptada) ||
      !cantidadValida(entrega.rechazada)
    ) {
      return rechazar(
        "Ingrese cantidades de 0 a 999.999,999 con hasta tres decimales.",
      );
    }

    const aceptada = Number(entrega.aceptada);
    const rechazada = Number(entrega.rechazada);
    const pendiente = redondearCantidad(orden.cantidad - orden.recibida);
    if (!aceptada && !rechazada) {
      return rechazar("Registre al menos una cantidad aceptada o rechazada.");
    }
    if (aceptada > pendiente) {
      return rechazar(
        "La cantidad aceptada excede el saldo pendiente de " +
          pendiente +
          " " +
          producto.unidad +
          ".",
      );
    }
    if (!entrega.nota.trim() || !entrega.fecha || entrega.fecha > hoy()) {
      return rechazar(
        "Indique la referencia y una fecha de entrega que no sea futura.",
      );
    }
    if (
      orden.solicitud &&
      (!solicitud ||
        solicitud.estado === "Cancelada" ||
        aceptada > redondearCantidad(solicitud.cantidad - solicitud.recibida))
    ) {
      return rechazar("Revise el saldo y el estado de la solicitud.");
    }

    const registro = {
      id: orden.id + "-R" + (orden.recepciones.length + 1),
      cantidad: aceptada,
      rechazada,
      dia: entrega.fecha,
      usuario: cuenta.u,
      nota: entrega.nota.trim(),
    };
    const actualizada = {
      ...orden,
      recibida: redondearCantidad(orden.recibida + aceptada),
      recepciones: [...orden.recepciones, registro],
    };
    actualizada.estado = estadoOrden({ ...actualizada, estado: undefined });

    let nuevoInventario = inventario;
    if (aceptada > 0) {
      const saldo = redondearCantidad(producto.x + aceptada);
      const movimiento = {
        ...registro,
        producto: producto.c,
        nombre: producto.a,
        tipo: "Entrada",
        hora: new Date().toTimeString().slice(0, 5),
        saldo,
        area: producto.z,
        costo: orden.precio,
        nota: orden.id + " · " + registro.nota,
      };
      nuevoInventario = {
        ...inventario,
        productos: inventario.productos.map((p) =>
          p.c === producto.c ? { ...p, x: saldo, costo: orden.precio } : p,
        ),
        movimientos: [movimiento, ...inventario.movimientos],
        solicitudes: inventario.solicitudes.map((s) => {
          if (s.id !== orden.solicitud) return s;
          const recibida = redondearCantidad(s.recibida + aceptada);
          return {
            ...s,
            recibida,
            estado:
              recibida >= s.cantidad ? "Atendida" : "Atendida parcialmente",
          };
        }),
      };
    }

    // Guarda la recepción y las existencias juntas para que queden en el mismo estado.
    guardar(
      {
        ...comprasActuales,
        ordenes: comprasActuales.ordenes.map((o) =>
          o.id === orden.id ? actualizada : o,
        ),
      },
      { inventario: nuevoInventario },
    );
    anotar(
      setRes,
      "COM",
      cuenta.u,
      registro.id,
      "Recepción registrada",
      orden.id + " · " + aceptada + " aceptadas · " + rechazada + " rechazadas",
    );
    formulario.reset();
    mostrarErrorRecepcion(null);
    mostrarAviso("Recepción registrada: " + registro.id + ".");
  }
  const nombre = (c) => inv.productos.find((p) => p.c === c)?.a || c,
    prov = (c) => proveedores.find((p) => p.id === c)?.n || c;
  return (
    <div className="fac">
      <header className="fac-hero">
        <div>
          <span className="eyebrow">ABASTECIMIENTO / H&C TAORMINA</span>
          <h2>Proveedores y compras</h2>
          <p>Cotizaciones, órdenes y recepción contra orden.</p>
        </div>
      </header>
      <nav className="fac-tabs">
        {["Proveedores", "Cotizaciones", "Órdenes"].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              cambiarPestana(t);
              editarProveedor(null);
              mostrarAviso("");
              mostrarErrorRecepcion(null);
            }}
          >
            {t}
          </button>
        ))}
      </nav>
      {msg && (
        <p role="status" className="fac-note">
          {msg}
        </p>
      )}
      {tab === "Proveedores" && (
        <section className="fac-card">
          <h3>Directorio de proveedores</h3>
          {gestionar && (
            <form
              className="fac-form-grid"
              key={edit?.id || "nuevo"}
              onSubmit={proveedor}
            >
              {campo(
                "Nombre",
                <input name="n" required defaultValue={edit?.n} />,
              )}
              {campo(
                "Categoría",
                <input name="cat" required defaultValue={edit?.cat} />,
              )}
              {campo(
                "Contacto",
                <input name="contacto" defaultValue={edit?.contacto} />,
              )}
              {campo(
                "Plazo de entrega (días)",
                <input
                  name="dias"
                  type="number"
                  min="0"
                  required
                  defaultValue={edit?.dias || 0}
                />,
              )}
              {campo(
                "Estado",
                <select
                  name="activo"
                  defaultValue={edit?.activo === false ? "no" : "si"}
                >
                  <option value="si">Activo</option>
                  <option value="no">Inactivo</option>
                </select>,
              )}
              <button className="fac-primary">Guardar proveedor</button>
            </form>
          )}
          <div className="fac-table">
            <table>
              <thead>
                <tr>
                  {[
                    "Código",
                    "Proveedor",
                    "Categoría",
                    "Contacto",
                    "Días",
                    "Estado",
                    "Acción",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {proveedores.map((p) => (
                  <tr key={p.id}>
                    <td>{p.id}</td>
                    <td>{p.n}</td>
                    <td>{p.cat}</td>
                    <td>{p.contacto}</td>
                    <td>{p.dias}</td>
                    <td>{p.activo ? "Activo" : "Inactivo"}</td>
                    <td>
                      {gestionar && (
                        <button onClick={() => editarProveedor(p)}>
                          Editar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {tab === "Cotizaciones" && (
        <section className="fac-card">
          <h3>Registrar y comparar cotizaciones</h3>
          {gestionar && (
            <form className="fac-form-grid" onSubmit={cotizar}>
              {campo(
                "Proveedor",
                <select name="proveedor" required>
                  <option value="">Seleccione</option>
                  {proveedores
                    .filter((p) => p.activo)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.n}
                      </option>
                    ))}
                </select>,
              )}
              {campo(
                "Producto",
                <select name="producto" required>
                  <option value="">Seleccione</option>
                  {inv.productos
                    .filter((p) => p.activo !== false)
                    .map((p) => (
                      <option key={p.c} value={p.c}>
                        {p.a}
                      </option>
                    ))}
                </select>,
              )}
              {campo(
                "Solicitud de abastecimiento",
                <select name="solicitud">
                  <option value="">Compra directa</option>
                  {inv.solicitudes
                    .filter(
                      (s) =>
                        s.estado !== "Cancelada" && s.recibida < s.cantidad,
                    )
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} · {s.nombre}
                      </option>
                    ))}
                </select>,
              )}
              {campo(
                "Cantidad",
                <input
                  name="cantidad"
                  type="number"
                  min="0.001"
                  step="0.001"
                  required
                />,
              )}
              {campo(
                "Precio unitario CRC",
                <input
                  name="precio"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                />,
              )}
              <button className="fac-primary">Registrar cotización</button>
            </form>
          )}
          <div className="fac-table">
            <table>
              <thead>
                <tr>
                  {[
                    "Código",
                    "Producto",
                    "Proveedor",
                    "Cantidad",
                    "Unitario",
                    "Total",
                    "Acción",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...cotizaciones]
                  .sort(
                    (a, b) =>
                      a.producto.localeCompare(b.producto) ||
                      a.precio - b.precio,
                  )
                  .map((c) => (
                    <tr key={c.id}>
                      <td>{c.id}</td>
                      <td>{nombre(c.producto)}</td>
                      <td>{prov(c.proveedor)}</td>
                      <td>{c.cantidad}</td>
                      <td>{crc(toCent(c.precio))}</td>
                      <td>{crc(Math.round(c.cantidad * toCent(c.precio)))}</td>
                      <td>
                        {gestionar && (
                          <button
                            disabled={ordenes.some(
                              (o) => o.cotizacion === c.id,
                            )}
                            onClick={() => ordenar(c)}
                          >
                            Generar orden
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {tab === "Órdenes" && (
        <section className="fac-card">
          <h3>Órdenes de compra e historial de costos</h3>
          {!ordenes.length && <p>No hay órdenes registradas.</p>}
          {ordenes.map((o) => (
            <article className="fac-subform" key={o.id}>
              <h4>
                {o.id} · {prov(o.proveedor)}
              </h4>
              <p>
                {nombre(o.producto)} · {o.recibida} de {o.cantidad} aceptadas ·{" "}
                {estadoOrden(o)} ·{" "}
                {crc(Math.round(o.cantidad * toCent(o.precio)))}
              </p>
              <p>Solicitud: {o.solicitud || "Compra directa"}</p>
              {recibir && ["Pendiente", "Parcial"].includes(estadoOrden(o)) && (
                <form
                  className="fac-form-grid"
                  onSubmit={(e) => recepcion(e, o)}
                  noValidate
                >
                  {campo(
                    "Cantidad aceptada",
                    <input
                      name="aceptada"
                      type="number"
                      required
                      min="0"
                      step="0.001"
                      defaultValue="0"
                    />,
                  )}
                  {campo(
                    "Cantidad rechazada",
                    <input
                      name="rechazada"
                      type="number"
                      min="0"
                      step="0.001"
                      defaultValue="0"
                      required
                    />,
                  )}
                  {campo(
                    "Fecha de entrega",
                    <input
                      name="fecha"
                      type="date"
                      defaultValue={hoy()}
                      max={hoy()}
                      required
                    />,
                  )}
                  {campo(
                    "Referencia de entrega",
                    <input name="nota" maxLength={250} required />,
                  )}
                  <p className="fac-note">
                    Saldo pendiente:{" "}
                    {redondearCantidad(o.cantidad - o.recibida)}.
                  </p>
                  {errorRecepcion?.orden === o.id && (
                    <p className="fac-error" role="alert">
                      {errorRecepcion.texto}
                    </p>
                  )}
                  <button className="fac-primary">Confirmar recepción</button>
                </form>
              )}
              {o.recepciones.map((r) => (
                <p key={r.id}>
                  {r.id} · {r.dia} · {r.cantidad} aceptadas · {r.rechazada ?? 0}{" "}
                  rechazadas · {r.nota} · {r.usuario}
                </p>
              ))}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
