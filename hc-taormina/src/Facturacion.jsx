import { useState } from "react";
import { CITAS, HUESPEDES } from "./datos";
import { useDatos, leer, anotar, Bitacora } from "./servicios/Comun";
import { serviciosBase } from "./servicios/Catalogos";
import {
  METODOS,
  ESTADOS,
  crc,
  toCent,
  fromCent,
  hoy,
  nuevaLinea,
  nuevaFactura,
  siguienteId,
  calcular,
  estado,
  validarFactura,
  validarPago,
  validarAnulacion,
  fuentesFacturables,
  csvFacturas,
  estadoCargo,
} from "./facturacion/modelo";
import "./facturacion/facturacion.css";
const fechaBonita = (d) =>
  d ? d.slice(0, 10).split("-").reverse().join("/") : "—";
const normalizar = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const limpio = (f) => ({
  ...f,
  cliente: f.cliente.trim(),
  documento: f.documento.trim(),
  correo: f.correo.trim(),
  notas: f.notas.trim(),
  descuento: Number(f.descuento || 0),
  impuesto: Number(f.impuesto),
  lineas: f.lineas.map((l) => ({
    ...l,
    descripcion: l.descripcion.trim(),
    cantidad: Number(l.cantidad),
    precio: Number(l.precio),
  })),
});
const ESTILO = {
  Borrador: "draft",
  Pendiente: "pending",
  "Pago parcial": "partial",
  Pagada: "paid",
  Anulada: "void",
};
function Estado({ f }) {
  const e = estado(f);
  return <span className={"fac-badge " + ESTILO[e]}>{e}</span>;
}
function Campo({ titulo, children }) {
  return (
    <label>
      {titulo}
      {children}
    </label>
  );
}
function lineaDeFuente({ descripcion, cantidad, precio, origen }) {
  return { descripcion, cantidad, precio, origen };
}

function grupoCargo(cargo) {
  return cargo.reserva || cargo.titular;
}
function Totales({ f }) {
  const t = calcular(f);
  return (
    <dl className="fac-totals">
      <div>
        <dt>Subtotal</dt>
        <dd>{crc(t.subtotal)}</dd>
      </div>
      <div>
        <dt>Descuento</dt>
        <dd>− {crc(t.descuento)}</dd>
      </div>
      <div>
        <dt>Impuesto ({f.impuesto || 0} %)</dt>
        <dd>{crc(t.impuesto)}</dd>
      </div>
      <div className="fac-total">
        <dt>Total</dt>
        <dd>{crc(t.total)}</dd>
      </div>
      <div>
        <dt>Anticipo de reserva</dt>
        <dd>{crc(f.anticipo || 0)}</dd>
      </div>
      <div>
        <dt>Pagos registrados</dt>
        <dd>{crc(t.pagado - (f.anticipo || 0))}</dd>
      </div>
      <div className="fac-balance">
        <dt>Saldo pendiente</dt>
        <dd>{crc(f.anulada ? 0 : t.saldo)}</dd>
      </div>
    </dl>
  );
}
function descargar(lista) {
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csvFacturas(lista)], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "facturacion-" + hoy() + ".csv";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function Facturacion({ res, setRes, cuenta, puede }) {
  const [facturas, guardarFacturas] = useDatos(setRes, "facturacion", []);
  const [vista, cambiarVista] = useState("lista");
  const [busqueda, buscar] = useState("");
  const [filtro, filtrar] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [form, setForm] = useState(null);
  const [id, setId] = useState("");
  const [aviso, avisar] = useState("");
  const [error, indicar] = useState("");
  const [pago, setPago] = useState(null);
  const [motivo, setMotivo] = useState(null);
  const personas = leer(setRes, "personas", HUESPEDES);
  const [cargos, guardarCargos] = useDatos(setRes, "cargosInternos", []);
  const [grupo, elegirGrupo] = useState("");
  const [seleccionCargos, elegirCargos] = useState([]);
  const [servicioCargo, elegirServicio] = useState("");
  const [campoCargo, marcarCampo] = useState("");
  const serviciosActivos = leer(setRes, "inventario", {
    servicios: serviciosBase,
  }).servicios.filter((servicio) => servicio.activo);
  const precioCargo = serviciosActivos.find(
    (s) => s.id === servicioCargo,
  )?.precio;
  const grupos = new Map(
    cargos.map((c) => [
      grupoCargo(c),
      c.reserva ? c.reserva + " · " + c.cliente : c.cliente,
    ]),
  );
  const fuentes = [
    ...fuentesFacturables(res, leer(setRes, "spa", CITAS)),
    ...cargos,
  ];

  // La reserva aporta el huésped y la habitación; el catálogo aporta el precio.
  function registrarCargo(e) {
    e.preventDefault();
    if (!permitido("crear")) return;
    const formulario = e.currentTarget;
    const datos = new FormData(formulario);
    const reserva = res.find((r) => r.id === datos.get("reserva"));
    const servicio = serviciosActivos.find(
      (s) => s.id === datos.get("servicio"),
    );
    const cantidad = Number(datos.get("cantidad"));
    const fecha = datos.get("fecha");
    const detalle = datos.get("descripcion").trim();
    avisar("");

    function errorCargo(campo, mensaje) {
      marcarCampo(campo);
      indicar(mensaje);
      formulario.elements.namedItem(campo)?.focus();
    }

    if (!reserva) return errorCargo("reserva", "Debe seleccionar una reserva.");
    if (reserva.e !== "En estadía") {
      return errorCargo("reserva", "La reserva no tiene una estadía activa.");
    }
    if (!servicio)
      return errorCargo("servicio", "Seleccione un servicio activo.");
    if (!Number.isSafeInteger(cantidad) || cantidad < 1) {
      return errorCargo(
        "cantidad",
        "Cantidad: ingrese un número entero mayor que cero.",
      );
    }
    if (!Number.isSafeInteger(cantidad * toCent(servicio.precio))) {
      return errorCargo("cantidad", "El total del cargo es demasiado alto.");
    }
    if (!fecha || fecha > hoy()) {
      return errorCargo(
        "fecha",
        "Indique una fecha de cargo que no sea futura.",
      );
    }

    const origen = "CAR:" + String(cargos.length + 1).padStart(4, "0");
    guardarCargos([
      ...cargos,
      {
        origen,
        reserva: reserva.id,
        titular: reserva.titular,
        cliente: reserva.g,
        habitacion: reserva.numero,
        servicio: servicio.id,
        descripcion: detalle
          ? servicio.nombre + " · " + detalle
          : servicio.nombre,
        cantidad,
        precio: servicio.precio,
        anticipo: 0,
        fecha,
        autor: cuenta.u,
      },
    ]);
    anotar(
      setRes,
      "FAC",
      cuenta.u,
      origen,
      "Cargo interno registrado",
      reserva.id + " · " + servicio.nombre,
    );
    formulario.reset();
    elegirServicio("");
    elegirGrupo(reserva.id);
    elegirCargos([]);
    marcarCampo("");
    indicar("");
    avisar("El cargo fue registrado exitosamente.");
  }

  function facturarCargos() {
    if (!permitido("crear")) return;
    const elegidos = cargos.filter(
      (c) =>
        seleccionCargos.includes(c.origen) &&
        grupoCargo(c) === grupo &&
        !ocupada(c.origen),
    );
    if (!elegidos.length) return indicar("Seleccione cargos pendientes.");
    const cargo = elegidos[0];
    const alojamiento = fuentes.find(
      (s) => s.origen === "RES:" + cargo.reserva,
    );
    const incluirAlojamiento = alojamiento && !ocupada(alojamiento.origen);
    const conceptos = incluirAlojamiento
      ? [alojamiento, ...elegidos]
      : elegidos;
    setForm(borradorDeFuente(conceptos[0], conceptos));
    elegirCargos([]);
    ir("form");
  }
  const permitido = (a) => puede("facturacion", a);
  const actual = facturas.find((f) => f.id === id);
  const ocupada = (origen, excepto) =>
    facturas.some(
      (f) =>
        f.id !== excepto &&
        !f.anulada &&
        f.lineas.some((l) => l.origen === origen),
    );
  const lista = facturas.filter(
    (f) =>
      (!desde || !hasta || desde <= hasta) &&
      (!filtro || estado(f) === filtro) &&
      normalizar([f.id, f.cliente, f.documento, f.reserva].join(" ")).includes(
        normalizar(busqueda),
      ) &&
      (!desde || (f.emitida || f.creada) >= desde) &&
      (!hasta || (f.emitida || f.creada) <= hasta),
  );
  const vigentes = facturas.filter((f) => f.emitida && !f.anulada);
  const resumen = vigentes.reduce(
    (r, f) => {
      const t = calcular(f);
      return {
        total: r.total + t.total,
        pagado: r.pagado + t.pagado,
        saldo: r.saldo + t.saldo,
      };
    },
    { total: 0, pagado: 0, saldo: 0 },
  );
  function ir(v) {
    cambiarVista(v);
    indicar("");
    avisar("");
    marcarCampo("");
    setPago(null);
    setMotivo(null);
  }
  function log(f, accion, detalle) {
    anotar(setRes, "FAC", cuenta.u, f.id, accion, detalle);
  }
  function reemplazar(f) {
    guardarFacturas(facturas.map((x) => (x.id === f.id ? f : x)));
  }
  function abrir(f) {
    setId(f.id);
    ir("detalle");
  }
  function clienteDatos(nombre, titular, correo) {
    const p = personas.find((x) =>
      titular ? x.id === titular : x.nombre === nombre,
    );
    return {
      cliente: nombre,
      documento: p?.documento || "",
      correo: p?.correo || correo || "",
    };
  }

  function borradorDeFuente(fuente, conceptos, base = nuevaFactura()) {
    return {
      ...base,
      ...clienteDatos(fuente.cliente, fuente.titular, fuente.correo),
      reserva: fuente.reserva || "",
      titular: fuente.titular || "",
      anticipo: fuente.anticipo,
      lineas: conceptos.map(lineaDeFuente),
    };
  }

  // Al facturar el hospedaje también se pueden cobrar los cargos de esa estadía.
  function conceptosDeFuente(fuente, borrador) {
    if (!fuente.origen.startsWith("RES:")) return [fuente];

    const pendientes = cargos.filter(
      (cargo) =>
        cargo.reserva === fuente.reserva && !ocupada(cargo.origen, borrador),
    );
    return [fuente, ...pendientes];
  }

  function desdeFuente(origen) {
    const s = fuentes.find((x) => x.origen === origen);
    if (!s || ocupada(origen, form?.id)) return;
    setForm(borradorDeFuente(s, conceptosDeFuente(s, form?.id), form));
    indicar("");
  }
  function nueva(origen) {
    if (!permitido("crear")) return;
    const fuente = fuentes.find((s) => s.origen === origen);
    setForm(
      fuente && !ocupada(origen)
        ? borradorDeFuente(fuente, conceptosDeFuente(fuente))
        : nuevaFactura(),
    );
    ir("form");
  }
  function editar() {
    if (!permitido("crear") || actual.emitida || actual.anulada) return;
    setForm({ ...actual, lineas: actual.lineas.map((l) => ({ ...l })) });
    ir("form");
  }
  function actualizarOrigenes() {
    const lineas = form.lineas.map((l) => {
      const s = fuentes.find((x) => x.origen === l.origen);
      return s
        ? {
            ...l,
            descripcion: s.descripcion,
            cantidad: s.cantidad,
            precio: s.precio,
          }
        : l;
    });
    const s = fuentes.find(
      (x) => x.origen === lineas.find((l) => l.origen)?.origen,
    );
    setForm({
      ...form,
      ...(s ? clienteDatos(s.cliente, s.titular, s.correo) : {}),
      lineas,
      titular: s?.titular ?? form.titular,
      anticipo: s?.anticipo ?? form.anticipo,
    });
    indicar("");
  }
  function guardar(e) {
    e.preventDefault();
    if (!permitido("crear")) return;
    const f = limpio(form);
    const err = validarFactura(f, facturas, fuentes);
    if (err) return indicar(err);
    const nuevo = !f.id;
    const registro = {
      ...f,
      id: f.id || siguienteId(facturas),
      creada: f.creada || hoy(),
      creador: f.creador || cuenta.u,
      pagos: f.pagos || [],
    };
    if (nuevo) guardarFacturas([registro, ...facturas]);
    else reemplazar(registro);
    log(
      registro,
      nuevo ? "Borrador creado" : "Borrador actualizado",
      crc(calcular(registro).total),
    );
    abrir(registro);
    avisar("Borrador guardado correctamente.");
  }
  function emitir() {
    if (!permitido("emitir") || actual.emitida || actual.anulada) return;
    const err = validarFactura(actual, facturas, fuentes);
    if (err) return indicar(err);
    const f = { ...actual, emitida: hoy(), emisor: cuenta.u };
    reemplazar(f);
    log(f, "Factura emitida", crc(calcular(f).total));
    indicar("");
    avisar("Factura emitida correctamente.");
  }
  function registrarPago(e) {
    e.preventDefault();
    if (!permitido("cobrar")) return;
    const err = validarPago(actual, pago);
    if (err) return indicar(err);
    const p = {
      id: actual.id + "-P" + String(actual.pagos.length + 1).padStart(2, "0"),
      fecha: hoy(),
      monto: toCent(pago.monto),
      metodo: pago.metodo,
      referencia: pago.referencia.trim(),
      autor: cuenta.u,
    };
    const f = { ...actual, pagos: [...actual.pagos, p] };
    reemplazar(f);
    log(f, "Pago registrado", p.id + " · " + crc(p.monto) + " · " + p.metodo);
    setPago(null);
    indicar("");
    avisar("Pago registrado. Saldo: " + crc(calcular(f).saldo));
  }
  function anular(e) {
    e.preventDefault();
    if (!permitido("anular")) return;
    const err = validarAnulacion(actual, motivo);
    if (err) return indicar(err);
    const f = {
      ...actual,
      anulada: hoy(),
      motivo: motivo.trim(),
      anulador: cuenta.u,
    };
    reemplazar(f);
    log(f, "Factura anulada", f.motivo);
    setMotivo(null);
    indicar("");
    avisar("Factura anulada; se conserva su historial.");
  }
  function eliminar() {
    if (!permitido("anular") || actual.emitida || actual.anulada) return;
    if (
      !window.confirm(
        "¿Descartar este borrador? Se conservará el código y el registro en la bitácora.",
      )
    )
      return;
    const f = {
      ...actual,
      anulada: hoy(),
      motivo: "Borrador descartado",
      anulador: cuenta.u,
    };
    reemplazar(f);
    log(f, "Borrador descartado", "Sin emisión");
    ir("lista");
    avisar("Borrador descartado.");
  }
  const cambiar = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const editarLinea = (i, k, v) =>
    setForm((f) => ({
      ...f,
      lineas: f.lineas.map((l, j) => (j === i ? { ...l, [k]: v } : l)),
    }));
  const mensaje = (
    <>
      {error && (
        <p className="fac-error" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="fac-ok" role="status">
          {aviso}
        </p>
      )}
    </>
  );
  return (
    <div className="fac">
      <header className="fac-hero fac-no-print">
        <div>
          <span className="eyebrow">
            ADMINISTRACIÓN FINANCIERA / H&C TAORMINA
          </span>
          <h2>Gestión de facturación</h2>
          <p>Emisión, control de cobros y consulta de comprobantes.</p>
        </div>
        {permitido("crear") && (
          <button className="fac-primary" onClick={() => nueva()}>
            ＋ Nueva factura
          </button>
        )}
      </header>
      <nav className="fac-tabs fac-no-print" aria-label="Facturación">
        {[
          ["lista", "Facturas"],
          ["fuentes", "Reservas y servicios"],
          ["cargos", "Cargos internos"],
          ...(permitido("auditar") ? [["bitacora", "Bitácora"]] : []),
        ].map(([v, t]) => (
          <button key={v} aria-pressed={vista === v} onClick={() => ir(v)}>
            {t}
          </button>
        ))}
      </nav>
      {vista === "lista" && (
        <>
          <div className="fac-metrics">
            {[
              [crc(resumen.total), "Total emitido"],
              [crc(resumen.pagado), "Total cobrado"],
              [crc(resumen.saldo), "Por cobrar"],
              [String(vigentes.length), "Facturas vigentes"],
            ].map(([v, t]) => (
              <article key={t}>
                <small>{t}</small>
                <strong>{v}</strong>
              </article>
            ))}
          </div>
          <section className="fac-card">
            <div className="fac-head">
              <div>
                <h3>Registro de facturas</h3>
                <p>{lista.length} resultado(s) · moneda CRC</p>
              </div>
              {permitido("exportar") && (
                <button
                  className="fac-secondary"
                  disabled={!lista.length}
                  onClick={() => descargar(lista)}
                >
                  Descargar CSV
                </button>
              )}
            </div>
            {mensaje}
            <div className="fac-filters">
              <Campo titulo="Buscar">
                <input
                  type="search"
                  placeholder="Código, cliente o reserva"
                  value={busqueda}
                  onChange={(e) => buscar(e.target.value)}
                />
              </Campo>
              <Campo titulo="Estado">
                <select
                  value={filtro}
                  onChange={(e) => filtrar(e.target.value)}
                >
                  <option value="">Todos</option>
                  {ESTADOS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Campo>
              <Campo titulo="Desde">
                <input
                  type="date"
                  value={desde}
                  onChange={(e) => setDesde(e.target.value)}
                />
              </Campo>
              <Campo titulo="Hasta">
                <input
                  type="date"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                />
              </Campo>
              <button
                className="fac-secondary"
                onClick={() => {
                  buscar("");
                  filtrar("");
                  setDesde("");
                  setHasta("");
                }}
              >
                Limpiar
              </button>
            </div>
            {desde && hasta && desde > hasta ? (
              <p className="fac-error">
                La fecha inicial no puede ser posterior a la final.
              </p>
            ) : lista.length ? (
              <div className="fac-table">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Factura",
                        "Cliente / reserva",
                        "Fecha",
                        "Estado",
                        "Total",
                        "Saldo",
                        "Acción",
                      ].map((t) => (
                        <th key={t}>{t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {lista.map((f) => (
                      <tr key={f.id}>
                        <td>{f.id}</td>
                        <td>
                          {f.cliente}
                          <small>{f.reserva || "Sin reserva"}</small>
                        </td>
                        <td>{fechaBonita(f.emitida || f.creada)}</td>
                        <td>
                          <Estado f={f} />
                        </td>
                        <td>{crc(calcular(f).total)}</td>
                        <td>{crc(f.anulada ? 0 : calcular(f).saldo)}</td>
                        <td>
                          <button
                            className="fac-secondary"
                            onClick={() => abrir(f)}
                          >
                            Ver detalle
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="fac-empty">
                <strong>No hay facturas para mostrar</strong>
                <p>
                  Puede crear una factura manual o utilizar una reserva o
                  servicio existente.
                </p>
                {permitido("crear") && (
                  <button
                    className="fac-secondary"
                    onClick={() => ir("fuentes")}
                  >
                    Consultar reservas y servicios
                  </button>
                )}
              </div>
            )}
          </section>
        </>
      )}
      {vista === "fuentes" && (
        <section className="fac-card">
          <h3>Reservas y servicios disponibles</h3>
          <p>
            Los datos se toman del módulo de Reservas. El alojamiento conserva
            el precio y anticipo registrados; solo se importan citas de spa
            finalizadas en CRC.
          </p>
          {fuentes.length ? (
            <div className="fac-table">
              <table>
                <thead>
                  <tr>
                    {[
                      "Origen",
                      "Cliente",
                      "Concepto",
                      "Importe",
                      "Anticipo",
                      "Acción",
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fuentes.map((s) => (
                    <tr key={s.origen}>
                      <td>{s.origen.split(":")[1]}</td>
                      <td>{s.cliente}</td>
                      <td>{s.descripcion}</td>
                      <td>{crc(s.cantidad * toCent(s.precio))}</td>
                      <td>{crc(s.anticipo)}</td>
                      <td>
                        {ocupada(s.origen) ? (
                          <span className="fac-badge partial">
                            Ya vinculada
                          </span>
                        ) : permitido("crear") ? (
                          <button
                            className="fac-secondary"
                            onClick={() => nueva(s.origen)}
                          >
                            Facturar
                          </button>
                        ) : (
                          "Disponible"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>No hay fuentes facturables.</p>
          )}
        </section>
      )}
      {vista === "cargos" && (
        <section className="fac-card">
          <h3>Cargos internos</h3>
          {mensaje}
          {permitido("crear") && (
            <form
              className="fac-form-grid"
              onSubmit={registrarCargo}
              noValidate
            >
              <Campo titulo="Reserva con estadía activa">
                <select
                  name="reserva"
                  required
                  aria-invalid={campoCargo === "reserva"}
                >
                  <option value="">Seleccione la estadía</option>
                  {res
                    .filter((r) => r.e === "En estadía")
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.id} · {r.g} · Habitación {r.numero}
                      </option>
                    ))}
                </select>
              </Campo>
              <Campo titulo="Servicio del hotel">
                <select
                  name="servicio"
                  required
                  value={servicioCargo}
                  aria-invalid={campoCargo === "servicio"}
                  onChange={(e) => elegirServicio(e.target.value)}
                >
                  <option value="">Seleccione un servicio</option>
                  {serviciosActivos.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo titulo="Cantidad">
                <input
                  name="cantidad"
                  type="number"
                  min="1"
                  step="1"
                  required
                  defaultValue="1"
                  aria-invalid={campoCargo === "cantidad"}
                />
              </Campo>
              <Campo titulo="Fecha del cargo">
                <input
                  name="fecha"
                  type="date"
                  required
                  defaultValue={hoy()}
                  max={hoy()}
                  aria-invalid={campoCargo === "fecha"}
                />
              </Campo>
              <Campo titulo="Descripción (opcional)">
                <input name="descripcion" maxLength={250} />
              </Campo>
              <Campo titulo="Precio unitario CRC">
                <input
                  value={
                    precioCargo === undefined ? "—" : crc(toCent(precioCargo))
                  }
                  readOnly
                />
              </Campo>
              <button className="fac-primary">Registrar cargo</button>
            </form>
          )}
          {permitido("crear") && !res.some((r) => r.e === "En estadía") && (
            <p className="fac-note">
              Registre la llegada en Reservas para activar una estadía.
            </p>
          )}
          <Campo titulo="Filtrar cargos">
            <select
              value={grupo}
              onChange={(e) => {
                elegirGrupo(e.target.value);
                elegirCargos([]);
              }}
            >
              <option value="">Todos</option>
              {[...grupos].map(([codigo, nombre]) => (
                <option key={codigo} value={codigo}>
                  {nombre}
                </option>
              ))}
            </select>
          </Campo>
          <div className="fac-table">
            <table>
              <thead>
                <tr>
                  {[
                    "Seleccionar",
                    "Código",
                    "Reserva y huésped",
                    "Concepto",
                    "Fecha",
                    "Total",
                    "Estado",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cargos
                  .filter((c) => !grupo || grupoCargo(c) === grupo)
                  .map((c) => (
                    <tr key={c.origen}>
                      <td>
                        <input
                          aria-label={"Seleccionar " + c.origen}
                          type="checkbox"
                          disabled={
                            !permitido("crear") || !grupo || ocupada(c.origen)
                          }
                          checked={seleccionCargos.includes(c.origen)}
                          onChange={(e) =>
                            elegirCargos(
                              e.target.checked
                                ? [...seleccionCargos, c.origen]
                                : seleccionCargos.filter((x) => x !== c.origen),
                            )
                          }
                        />
                      </td>
                      <td>{c.origen}</td>
                      <td>
                        {c.cliente}
                        {c.reserva && (
                          <small>
                            {c.reserva} · Habitación {c.habitacion}
                          </small>
                        )}
                      </td>
                      <td>{c.descripcion}</td>
                      <td>{fechaBonita(c.fecha)}</td>
                      <td>{crc(c.cantidad * toCent(c.precio))}</td>
                      <td>{estadoCargo(c.origen, facturas)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {permitido("crear") && (
            <button
              className="fac-primary"
              onClick={facturarCargos}
              disabled={!seleccionCargos.length}
            >
              Facturar cargos seleccionados
            </button>
          )}
        </section>
      )}
      {vista === "bitacora" && permitido("auditar") && (
        <Bitacora sesion={setRes} modulo="FAC" />
      )}
      {vista === "form" && form && permitido("crear") && (
        <section className="fac-card">
          <div className="fac-head">
            <h3>{form.id ? "Editar " + form.id : "Nueva factura"}</h3>
            <button className="fac-secondary" onClick={() => ir("lista")}>
              Volver
            </button>
          </div>
          {mensaje}
          <form onSubmit={guardar}>
            <div className="fac-form-grid">
              <Campo titulo="Importar reserva o servicio (opcional)">
                <select value="" onChange={(e) => desdeFuente(e.target.value)}>
                  <option value="">
                    Seleccionar origen · reemplaza conceptos
                  </option>
                  {fuentes
                    .filter((s) => !ocupada(s.origen, form.id))
                    .map((s) => (
                      <option key={s.origen} value={s.origen}>
                        {s.origen.split(":")[1]} · {s.cliente}
                      </option>
                    ))}
                </select>
              </Campo>
              <Campo titulo="Huésped registrado (opcional)">
                <select
                  value=""
                  disabled={form.lineas.some((l) => l.origen)}
                  onChange={(e) => {
                    const p = personas.find((x) => x.id === e.target.value);
                    if (p)
                      setForm({
                        ...form,
                        ...clienteDatos(p.nombre, p.id),
                        titular: p.id,
                      });
                  }}
                >
                  <option value="">Seleccionar huésped</option>
                  {personas.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo titulo="Cliente / razón social">
                <input
                  required
                  maxLength={100}
                  value={form.cliente}
                  readOnly={form.lineas.some((l) => l.origen)}
                  onChange={(e) => cambiar("cliente", e.target.value)}
                />
              </Campo>
              <Campo titulo="Identificación (opcional)">
                <input
                  maxLength={35}
                  value={form.documento}
                  onChange={(e) => cambiar("documento", e.target.value)}
                />
              </Campo>
              <Campo titulo="Correo (opcional)">
                <input
                  type="email"
                  maxLength={120}
                  value={form.correo}
                  onChange={(e) => cambiar("correo", e.target.value)}
                />
              </Campo>
              <Campo titulo="Moneda">
                <input value="CRC — Colón costarricense" readOnly />
              </Campo>
            </div>
            {form.reserva && (
              <p className="fac-note">
                Reserva vinculada: {form.reserva} · Anticipo:{" "}
                {crc(form.anticipo)}.
              </p>
            )}
            {form.lineas.some((l) => l.origen) && (
              <button
                type="button"
                className="fac-secondary"
                onClick={actualizarOrigenes}
              >
                Actualizar importes de origen
              </button>
            )}
            <h4>Conceptos de cobro</h4>
            <div className="fac-lines">
              {form.lineas.map((l, i) => (
                <div className="fac-line" key={i}>
                  <Campo titulo="Descripción">
                    <input
                      required
                      maxLength={180}
                      value={l.descripcion}
                      readOnly={!!l.origen}
                      onChange={(e) =>
                        editarLinea(i, "descripcion", e.target.value)
                      }
                    />
                  </Campo>
                  <Campo titulo="Cantidad">
                    <input
                      required
                      type="number"
                      min="1"
                      max={l.origen?.startsWith("CAR:") ? undefined : 999}
                      step="1"
                      value={l.cantidad}
                      readOnly={!!l.origen}
                      onChange={(e) =>
                        editarLinea(i, "cantidad", e.target.value)
                      }
                    />
                  </Campo>
                  <Campo titulo="Precio unitario (₡)">
                    <input
                      required
                      type="number"
                      min="0.01"
                      max="1000000000"
                      step="0.01"
                      value={l.precio}
                      readOnly={!!l.origen}
                      onChange={(e) => editarLinea(i, "precio", e.target.value)}
                    />
                  </Campo>
                  <span className="fac-line-total">
                    {crc(Number(l.cantidad) * toCent(l.precio))}
                  </span>
                  <button
                    type="button"
                    className="fac-secondary"
                    aria-label={"Quitar concepto " + (i + 1)}
                    disabled={!!l.origen || form.lineas.length === 1}
                    onClick={() =>
                      cambiar(
                        "lineas",
                        form.lineas.filter((_, j) => j !== i),
                      )
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div className="fac-actions">
              <button
                type="button"
                className="fac-secondary"
                onClick={() =>
                  cambiar("lineas", [...form.lineas, nuevaLinea()])
                }
              >
                ＋ Agregar concepto
              </button>
              {form.lineas.some((l) => l.origen) && (
                <button
                  type="button"
                  className="fac-secondary"
                  onClick={() => {
                    setForm({
                      ...form,
                      reserva: "",
                      titular: "",
                      anticipo: 0,
                      lineas: [nuevaLinea()],
                    });
                    indicar("");
                  }}
                >
                  Desvincular origen
                </button>
              )}
            </div>
            <div className="fac-form-grid">
              <Campo titulo="Descuento (₡)">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.descuento}
                  onChange={(e) => cambiar("descuento", e.target.value)}
                />
              </Campo>
              <Campo titulo="Impuesto de demostración">
                <select
                  value={form.impuesto}
                  onChange={(e) => cambiar("impuesto", e.target.value)}
                >
                  <option value="0">0 % / precio sin impuesto adicional</option>
                  <option value="13">13 % / ejemplo</option>
                </select>
              </Campo>
            </div>
            <p className="fac-note">
              El impuesto es configurable únicamente para la demostración. No se
              valida el tratamiento fiscal real.
            </p>
            <Campo titulo="Observaciones">
              <textarea
                rows="3"
                maxLength={500}
                value={form.notas}
                onChange={(e) => cambiar("notas", e.target.value)}
              />
            </Campo>
            <Totales f={form} />
            <div className="fac-actions">
              <button className="fac-primary" type="submit">
                Guardar borrador
              </button>
              <button
                type="button"
                className="fac-secondary"
                onClick={() => ir("lista")}
              >
                Cancelar
              </button>
            </div>
          </form>
        </section>
      )}
      {vista === "detalle" && actual && (
        <section className="fac-card fac-print-area">
          <div className="fac-head fac-no-print">
            <h3>Detalle de {actual.id}</h3>
            <button className="fac-secondary" onClick={() => ir("lista")}>
              Volver al registro
            </button>
          </div>
          <div className="fac-no-print">{mensaje}</div>
          <div className="fac-document">
            <div className="fac-doc-head">
              <div>
                <span className="eyebrow">HOTEL & CASINO</span>
                <h3>TAORMINA</h3>
                <p>Comprobante interno de demostración</p>
              </div>
              <div>
                <strong>{actual.id}</strong>
                <p>
                  <Estado f={actual} />
                </p>
              </div>
            </div>
            <dl className="fac-doc-meta">
              <div>
                <dt>Cliente</dt>
                <dd>{actual.cliente}</dd>
              </div>
              <div>
                <dt>Identificación</dt>
                <dd>{actual.documento || "—"}</dd>
              </div>
              <div>
                <dt>Correo</dt>
                <dd>{actual.correo || "—"}</dd>
              </div>
              <div>
                <dt>Reserva</dt>
                <dd>{actual.reserva || "—"}</dd>
              </div>
              <div>
                <dt>Creación</dt>
                <dd>{fechaBonita(actual.creada)}</dd>
              </div>
              <div>
                <dt>Emisión</dt>
                <dd>{fechaBonita(actual.emitida)}</dd>
              </div>
              <div>
                <dt>Emitido por</dt>
                <dd>{actual.emisor || "—"}</dd>
              </div>
              <div>
                <dt>Moneda</dt>
                <dd>CRC</dd>
              </div>
            </dl>
            <div className="fac-table">
              <table>
                <thead>
                  <tr>
                    {["Concepto", "Cantidad", "Precio unitario", "Importe"].map(
                      (t) => (
                        <th key={t}>{t}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {actual.lineas.map((l, i) => (
                    <tr key={i}>
                      <td>{l.descripcion}</td>
                      <td>{l.cantidad}</td>
                      <td>{crc(toCent(l.precio))}</td>
                      <td>{crc(l.cantidad * toCent(l.precio))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Totales f={actual} />
            {actual.notas && (
              <p>
                <strong>Observaciones:</strong> {actual.notas}
              </p>
            )}
            {actual.anulada && (
              <p>
                <strong>Anulada / descartada:</strong>{" "}
                {fechaBonita(actual.anulada)} · {actual.motivo} ·{" "}
                {actual.anulador}
              </p>
            )}
            <h4>Historial de pagos</h4>
            {actual.anticipo > 0 && (
              <p>
                Anticipo importado de la reserva: {crc(actual.anticipo)} (no se
                vuelve a cobrar).
              </p>
            )}
            {actual.pagos.length ? (
              <div className="fac-table">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Recibo",
                        "Fecha",
                        "Método",
                        "Referencia",
                        "Monto",
                        "Usuario",
                      ].map((t) => (
                        <th key={t}>{t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {actual.pagos.map((p) => (
                      <tr key={p.id}>
                        <td>{p.id}</td>
                        <td>{fechaBonita(p.fecha)}</td>
                        <td>{p.metodo}</td>
                        <td>{p.referencia || "—"}</td>
                        <td>{crc(p.monto)}</td>
                        <td>{p.autor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="fac-note">Sin pagos adicionales registrados.</p>
            )}
            <p className="fac-legal">
              Documento de prueba. No es un comprobante electrónico autorizado
              ni acredita una transacción bancaria real.
            </p>
          </div>
          <div className="fac-actions fac-no-print">
            {!actual.emitida && !actual.anulada && permitido("crear") && (
              <button className="fac-secondary" onClick={editar}>
                Editar borrador
              </button>
            )}
            {!actual.emitida && !actual.anulada && permitido("emitir") && (
              <button className="fac-primary" onClick={emitir}>
                Emitir factura
              </button>
            )}
            {["Pendiente", "Pago parcial"].includes(estado(actual)) &&
              permitido("cobrar") && (
                <button
                  className="fac-primary"
                  onClick={() => {
                    setPago({
                      monto: fromCent(calcular(actual).saldo),
                      metodo: "Efectivo",
                      referencia: "",
                    });
                    setMotivo(null);
                    indicar("");
                  }}
                >
                  Registrar pago
                </button>
              )}
            {actual.emitida && (
              <button className="fac-secondary" onClick={() => window.print()}>
                Imprimir / guardar PDF
              </button>
            )}
            {actual.emitida &&
              !actual.anulada &&
              permitido("anular") &&
              calcular(actual).pagado === 0 && (
                <button
                  className="fac-danger"
                  onClick={() => {
                    setMotivo("");
                    setPago(null);
                    indicar("");
                  }}
                >
                  Anular factura
                </button>
              )}
            {!actual.emitida && !actual.anulada && permitido("anular") && (
              <button className="fac-danger" onClick={eliminar}>
                Descartar borrador
              </button>
            )}
          </div>
          {pago && (
            <form className="fac-subform fac-no-print" onSubmit={registrarPago}>
              <h4>Registrar pago · saldo {crc(calcular(actual).saldo)}</h4>
              <div className="fac-form-grid">
                <Campo titulo="Monto (₡)">
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={pago.monto}
                    onChange={(e) =>
                      setPago({ ...pago, monto: e.target.value })
                    }
                  />
                </Campo>
                <Campo titulo="Método">
                  <select
                    value={pago.metodo}
                    onChange={(e) =>
                      setPago({ ...pago, metodo: e.target.value })
                    }
                  >
                    {METODOS.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </Campo>
                <Campo titulo="Referencia">
                  <input
                    required={pago.metodo !== "Efectivo"}
                    maxLength={80}
                    value={pago.referencia}
                    onChange={(e) =>
                      setPago({ ...pago, referencia: e.target.value })
                    }
                  />
                </Campo>
              </div>
              {error && (
                <p className="fac-error" role="alert">
                  {error}
                </p>
              )}
              <div className="fac-actions">
                <button className="fac-primary">Confirmar pago</button>
                <button
                  type="button"
                  className="fac-secondary"
                  onClick={() => {
                    setPago(null);
                    indicar("");
                  }}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
          {motivo !== null && (
            <form className="fac-subform fac-no-print" onSubmit={anular}>
              <h4>Anular factura</h4>
              <Campo titulo="Motivo de anulación">
                <textarea
                  required
                  minLength={5}
                  maxLength={300}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                />
              </Campo>
              {error && (
                <p className="fac-error" role="alert">
                  {error}
                </p>
              )}
              <div className="fac-actions">
                <button className="fac-danger">Confirmar anulación</button>
                <button
                  type="button"
                  className="fac-secondary"
                  onClick={() => {
                    setMotivo(null);
                    indicar("");
                  }}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
