import { useState } from "react";
import { INV, PROV, PROYECCIONES, EVENTOS, fecha, lowStock } from "./datos";
import { Bd, crc } from "./Ui";
import {
  useDatos,
  leer,
  anotar,
  ahora,
  momento,
  codigo,
  coincide,
  mostrarFecha,
  guardarItem,
  Barra,
  Buscar,
  Tabla,
  Filtro,
  Campo,
  Formulario,
  Detalle,
  Periodo,
  enPeriodo,
  Bitacora,
} from "./servicios/Comun";
import Catalogos, { serviciosBase } from "./servicios/Catalogos";

const TIPOS_MOVIMIENTO = ["Entrada", "Salida", "Ajuste", "Consumo"];

const crearCatalogo = (campo, prefijo) =>
  [...new Set(INV.map((i) => i[campo]))].map((nombre, i) => ({
    id: prefijo + (i + 1),
    nombre,
    activo: true,
  }));
// Los datos de ejemplo empiezan con una entrada por cada producto.
export const inventarioInicial = {
  productos: INV.map((p) => ({ ...p, activo: p.activo !== false })),
  categorias: crearCatalogo("k", "CAT-"),
  areas: crearCatalogo("z", "ARE-"),
  servicios: serviciosBase,
  alquileres: [],
  solicitudes: [],
  movimientos: INV.map((p) => ({
    id: "INI-" + p.c,
    producto: p.c,
    nombre: p.a,
    tipo: "Entrada",
    cantidad: p.x,
    dia: fecha(-1),
    hora: "09:00",
    usuario: "admin",
    nota: "Existencia inicial",
    saldo: p.x,
    area: p.z,
    costo: p.costo,
  })),
};
const redondearCantidad = (n) => Number(n.toFixed(3));
const nombresActivos = (lista) =>
  lista.filter((i) => i.activo).map((i) => i.nombre);

export default function Inventario({ admin, setRes: sesion }) {
  const [inventario, actualizarInventario] = useDatos(
    sesion,
    "inventario",
    inventarioInicial,
  );
  const { productos, movimientos, solicitudes } = inventario;

  const [vista, elegirVista] = useState("Existencias");
  const [modal, elegirModal] = useState("");
  const [registroSeleccionado, elegirRegistro] = useState({});
  const [aviso, informar] = useState("");

  const [busqueda, buscar] = useState("");
  const [areaFiltro, filtrarArea] = useState("");
  const [categoria, filtrarCategoria] = useState("");
  const [estado, filtrarEstado] = useState("");
  const [rango, cambiarRango] = useState(["", ""]);

  const [tipoMovimiento, elegirTipoMovimiento] = useState("Entrada");
  const [codigoProducto, elegirProducto] = useState("");
  const productoSeleccionado = productos.find((z) => z.c === codigoProducto);
  const areas = nombresActivos(inventario.areas);
  const categorias = nombresActivos(inventario.categorias);

  const esMovimientos = vista === "Movimientos";
  const esConsumos = vista === "Consumos";
  const esAbastecimiento = vista === "Abastecimiento";
  const esExistencias = vista === "Existencias";

  // Limpia los filtros al cambiar de pestaña.
  function cambiarVista(siguienteVista) {
    elegirVista(siguienteVista);
    buscar("");
    filtrarArea("");
    filtrarCategoria("");
    filtrarEstado("");
    informar("");
    cambiarRango(
      siguienteVista === "Consumos" ? [fecha(-30), fecha()] : ["", ""],
    );
  }

  function abrirModal(accion, item = {}) {
    elegirRegistro(item);
    elegirModal(accion);
    elegirProducto(item.producto || item.c || "");
    elegirTipoMovimiento(accion === "Consumo" ? "Consumo" : "Entrada");
  }

  function cerrar() {
    elegirModal("");
  }

  function guardarCambios(cambios, id, accion, detalle) {
    if (!admin) return "Acceso de solo consulta.";
    actualizarInventario({ ...inventario, ...cambios });
    anotar(sesion, "IAS", "admin", id, accion, detalle);
    informar(accion + " · " + id);
    cerrar();
  }

  // Prepara el movimiento y el nuevo saldo para guardarlos juntos.
  function registrarMovimiento(item, tipo, cantidad, datos) {
    const saldo = redondearCantidad(item.x + cantidad);
    const registro = {
      ...datos,
      id: codigo("MOV", movimientos),
      producto: item.c,
      nombre: item.a,
      tipo,
      cantidad,
      usuario: "admin",
      hora: ahora().slice(11),
      saldo,
      dia: datos.dia || fecha(),
      area: datos.area || item.z,
      costo: +datos.costo || item.costo,
    };
    return {
      movimientos: [registro, ...movimientos],
      productos: productos.map((z) =>
        z.c === item.c ? { ...z, x: saldo } : z,
      ),
    };
  }

  // Cada formulario usa las reglas de la acción que se abrió.
  function guardar(datosFormulario) {
    if (!admin) return "Sin permisos de modificación.";
    if (modal === "Producto") {
      datosFormulario.c = datosFormulario.c.toUpperCase();
      if (
        !registroSeleccionado.c &&
        productos.some((i) => i.c.toUpperCase() === datosFormulario.c)
      )
        return "Ya existe ese código.";
      const item = {
        ...datosFormulario,
        x: +datosFormulario.x,
        m: +datosFormulario.m,
        costo: +datosFormulario.costo,
        activo: true,
      };
      if (registroSeleccionado.c)
        guardarCambios(
          {
            productos: productos.map((z) =>
              z.c === registroSeleccionado.c ? item : z,
            ),
          },
          registroSeleccionado.c,
          "Producto actualizado",
          item.a + " · " + item.k + " · " + item.z,
        );
      else {
        const inicial = registrarMovimiento(
          { ...item, x: 0 },
          "Entrada",
          item.x,
          {
            nota: "Existencia inicial",
          },
        );
        guardarCambios(
          { ...inicial, productos: [item, ...productos] },
          item.c,
          "Producto registrado",
          item.a + " · Existencia inicial " + item.x,
        );
      }
      buscar("");
      filtrarArea("");
      filtrarCategoria("");
      filtrarEstado("");
      return;
    }
    if (modal === "Desactivar") {
      if (
        registroSeleccionado.x !== 0 ||
        solicitudes.some(
          (s) =>
            s.producto === registroSeleccionado.c &&
            ["Pendiente", "Atendida parcialmente"].includes(s.estado),
        )
      )
        return "El producto tiene existencias o solicitudes sin completar.";
      guardarCambios(
        {
          productos: productos.map((z) =>
            z.c === registroSeleccionado.c ? { ...z, activo: false } : z,
          ),
        },
        registroSeleccionado.c,
        "Producto desactivado",
        registroSeleccionado.a,
      );
      return;
    }
    if (modal === "Cancelar") {
      if (
        leer(sesion, "compras", { ordenes: [] }).ordenes.some(
          (o) =>
            o.solicitud === registroSeleccionado.id && o.recibida < o.cantidad,
        )
      )
        return "La solicitud tiene una orden pendiente.";
      guardarCambios(
        {
          solicitudes: guardarItem(solicitudes, {
            ...registroSeleccionado,
            estado: "Cancelada",
            motivo: datosFormulario.motivo,
          }),
        },
        registroSeleccionado.id,
        "Solicitud cancelada",
        datosFormulario.motivo,
      );
      return;
    }
    if (!productoSeleccionado?.activo) return "Seleccione un producto activo.";
    const cantidad = +datosFormulario.cantidad;
    if (!(cantidad > 0)) return "Cantidad inválida.";
    if (modal === "Solicitud") {
      const solicitud = {
        ...datosFormulario,
        producto: productoSeleccionado.c,
        nombre: productoSeleccionado.a,
        cantidad,
        dia: registroSeleccionado.dia || fecha(),
        id: registroSeleccionado.id || codigo("SOL", solicitudes),
        estado: "Pendiente",
        recibida: 0,
      };
      cambiarVista("Abastecimiento");
      guardarCambios(
        { solicitudes: guardarItem(solicitudes, solicitud) },
        solicitud.id,
        registroSeleccionado.id
          ? "Solicitud actualizada"
          : "Solicitud registrada",
        solicitud.nombre + " · " + cantidad + " · " + solicitud.area,
      );
      return;
    }

    if (modal === "Recibir") {
      if (
        leer(sesion, "compras", { ordenes: [] }).ordenes.some(
          (o) => o.solicitud === registroSeleccionado.id,
        )
      )
        return "Reciba esta solicitud desde Compras, contra su orden.";
      const cantidadPendiente = redondearCantidad(
        registroSeleccionado.cantidad - registroSeleccionado.recibida,
      );
      if (cantidad > cantidadPendiente) {
        return "La cantidad supera el saldo pendiente.";
      }

      const recibida = redondearCantidad(
        registroSeleccionado.recibida + cantidad,
      );
      const estadoSolicitud =
        recibida === registroSeleccionado.cantidad
          ? "Atendida"
          : "Atendida parcialmente";
      const entrada = registrarMovimiento(
        productoSeleccionado,
        "Entrada",
        cantidad,
        {
          ...datosFormulario,
          area: registroSeleccionado.area,
          nota: "Recepción de " + registroSeleccionado.id,
        },
      );
      guardarCambios(
        {
          ...entrada,
          solicitudes: guardarItem(solicitudes, {
            ...registroSeleccionado,
            recibida,
            estado: estadoSolicitud,
          }),
        },
        registroSeleccionado.id,
        estadoSolicitud,
        productoSeleccionado.a +
          " · +" +
          cantidad +
          " · " +
          entrada.movimientos[0].id,
      );
      return;
    }
    if (datosFormulario.motivo === "Otro" && !datosFormulario.nota)
      return "Describa el motivo del ajuste en observaciones.";
    const cambioExistencias =
      tipoMovimiento === "Entrada" || datosFormulario.sentido === "Aumento"
        ? cantidad
        : -cantidad;
    if (productoSeleccionado.x + cambioExistencias < 0)
      return (
        "La cantidad supera la existencia actual de " +
        productoSeleccionado.x +
        "."
      );
    const cambios = registrarMovimiento(
      productoSeleccionado,
      tipoMovimiento,
      cambioExistencias,
      datosFormulario,
    );
    guardarCambios(
      cambios,
      productoSeleccionado.c,
      "Movimiento registrado",
      tipoMovimiento +
        " · " +
        productoSeleccionado.a +
        " · " +
        cambioExistencias +
        " · Saldo " +
        cambios.movimientos[0].saldo +
        " · " +
        (datosFormulario.motivo || datosFormulario.nota || ""),
    );
  }
  // Aplica los filtros antes de armar las tablas.
  const productosFiltrados = productos.filter(
    (i) =>
      coincide(busqueda, i.a, i.k, i.z, i.c) &&
      (!areaFiltro || areaFiltro === i.z) &&
      (!categoria || categoria === i.k) &&
      (!estado ||
        (estado === "Inactivo"
          ? !i.activo
          : i.activo &&
            (estado === "Bajo el mínimo" ? lowStock(i) : !lowStock(i)))),
  );
  if (estado === "Bajo el mínimo")
    productosFiltrados.sort((a, b) => a.x - a.m - (b.x - b.m));
  const registros = (esAbastecimiento ? solicitudes : movimientos).filter(
    (z) =>
      coincide(busqueda, z.nombre, z.producto, z.id, z.usuario, z.nota) &&
      (!areaFiltro || areaFiltro === z.area) &&
      (!estado || estado === (esAbastecimiento ? z.estado : z.tipo)) &&
      (!esConsumos || (z.tipo === "Consumo" && rango[0] && rango[1])) &&
      enPeriodo(rango, z.dia),
  );
  const vistas = admin
    ? [
        "Existencias",
        "Movimientos",
        "Consumos",
        "Abastecimiento",
        "Categorías",
        "Áreas",
        "Servicios",
        "Alquileres y publicidad",
        "Estimaciones",
        "Bitácora",
      ]
    : ["Existencias"];
  return (
    <div className="hotel">
      {admin && (
        <nav className="pestanas">
          {vistas.map((v) => (
            <button
              key={v}
              aria-pressed={vista === v}
              onClick={() => cambiarVista(v)}
            >
              {v}
            </button>
          ))}
        </nav>
      )}
      {aviso && (
        <p role="status" className="msg">
          {aviso}
        </p>
      )}
      {vista === "Estimaciones" ? (
        <section className="card">
          <Barra
            titulo="Estimaciones de consumo"
            cantidad={productosFiltrados.length}
          >
            <Buscar
              valor={busqueda}
              cambiar={buscar}
              texto="Código o artículo"
            />
            <Filtro
              todos="Todas las áreas"
              opciones={areas}
              valor={areaFiltro}
              cambiar={filtrarArea}
            />
          </Barra>
          <p className="note">
            Simulación con un historial de ejemplo de tres meses. Los valores
            son orientativos y no se recalculan con cada movimiento.
          </p>
          <Tabla
            columnas={[
              "Artículo",
              "Área",
              "Rotación",
              "Próximo mes",
              "Agotamiento estimado",
              "Aviso",
            ]}
            filas={productosFiltrados
              .filter((i) => i.activo)
              .map((i) => {
                const estimacion = PROYECCIONES[i.c];
                return [
                  i.a,
                  i.z,
                  estimacion?.rotacion || "Sin clasificar",
                  estimacion ? estimacion.mes + " " + i.unidad : "—",
                  estimacion ? mostrarFecha(fecha(estimacion.dias)) : "—",
                  !estimacion ? (
                    "Historial insuficiente"
                  ) : estimacion.atipico ? (
                    <Bd t="Consumo atípico" />
                  ) : estimacion.dias <= 7 ? (
                    <button
                      className="btn sm"
                      onClick={() => abrirModal("Solicitud", i)}
                    >
                      Solicitar
                    </button>
                  ) : (
                    "—"
                  ),
                ];
              })}
          />
        </section>
      ) : vista === "Bitácora" ? (
        <Bitacora sesion={sesion} modulo="IAS" />
      ) : !esExistencias &&
        !esMovimientos &&
        !esAbastecimiento &&
        !esConsumos ? (
        <Catalogos
          key={vista}
          {...{ db: inventario, vista, aplicar: guardarCambios, sesion }}
        />
      ) : (
        <section className="card">
          <Barra
            titulo={vista}
            cantidad={
              esExistencias ? productosFiltrados.length : registros.length
            }
            nuevo={
              admin
                ? esExistencias
                  ? "Nuevo producto"
                  : esAbastecimiento
                    ? "Nueva solicitud"
                    : esMovimientos
                      ? "Nuevo movimiento"
                      : "Nuevo consumo"
                : ""
            }
            abrir={() =>
              abrirModal(
                esExistencias
                  ? "Producto"
                  : esAbastecimiento
                    ? "Solicitud"
                    : esMovimientos
                      ? "Movimiento"
                      : "Consumo",
              )
            }
          >
            <Buscar
              texto="Buscar por código o artículo"
              valor={busqueda}
              cambiar={buscar}
            />
            <Filtro
              valor={areaFiltro}
              cambiar={filtrarArea}
              todos="Todas las áreas"
              opciones={areas}
            />
            {esExistencias && (
              <Filtro
                valor={categoria}
                cambiar={filtrarCategoria}
                todos="Todas las categorías"
                opciones={categorias}
              />
            )}
            {!esConsumos && (
              <Filtro
                valor={estado}
                cambiar={filtrarEstado}
                todos={
                  esMovimientos ? "Todos los movimientos" : "Todos los estados"
                }
                opciones={
                  esExistencias
                    ? ["Bajo el mínimo", "Normal", "Inactivo"]
                    : esAbastecimiento
                      ? [
                          "Pendiente",
                          "Atendida parcialmente",
                          "Atendida",
                          "Cancelada",
                        ]
                      : TIPOS_MOVIMIENTO
                }
              />
            )}
            {!esExistencias && <Periodo valor={rango} cambiar={cambiarRango} />}
          </Barra>
          {esExistencias && (
            <>
              <Tabla
                columnas={[
                  "Código",
                  "Artículo",
                  "Categoría",
                  "Área",
                  "Existencia",
                  "Mínimo",
                  "Costo",
                  "Estado",
                  ...(admin ? ["Acciones"] : []),
                ]}
                filas={productosFiltrados.map((i) => [
                  <button
                    className="codigo"
                    onClick={() => abrirModal("Detalle", i)}
                  >
                    {i.c}
                  </button>,
                  i.a,
                  i.k,
                  i.z,
                  <>
                    {i.x}
                    <span className="detalle">{i.unidad}</span>
                  </>,
                  <>
                    {i.m}
                    {lowStock(i) && (
                      <span className="detalle bajo">
                        {i.m === i.x
                          ? "En el mínimo"
                          : "Faltan " + redondearCantidad(i.m - i.x)}
                      </span>
                    )}
                  </>,
                  crc(i.costo),
                  <Bd
                    t={!i.activo ? "Inactivo" : lowStock(i) ? "Bajo" : "Normal"}
                  />,
                  ...(admin
                    ? [
                        i.activo ? (
                          <div className="acciones">
                            <button
                              className="btn sm"
                              onClick={() => abrirModal("Producto", i)}
                            >
                              Editar
                            </button>
                            <button
                              className="btn sm"
                              onClick={() => abrirModal("Solicitud", i)}
                            >
                              Solicitar
                            </button>
                          </div>
                        ) : (
                          "—"
                        ),
                      ]
                    : []),
                ])}
              />
              <p className="note">
                {productosFiltrados.filter(lowStock).length} artículos en el
                mínimo o por debajo.{" "}
                {admin
                  ? "Abrí un código para registrar movimientos o desactivar el producto."
                  : "Acceso de solo consulta."}
              </p>
            </>
          )}
          {esAbastecimiento && (
            <Tabla
              columnas={[
                "Solicitud",
                "Producto",
                "Área",
                "Recibido",
                "Requerida",
                "Estado",
                "Acciones",
              ]}
              filas={registros.map((s) => [
                <button
                  className="codigo"
                  onClick={() => abrirModal("Ver solicitud", s)}
                >
                  {s.id}
                  <span className="detalle">{mostrarFecha(s.dia)} · admin</span>
                </button>,
                s.nombre,
                s.area,
                s.recibida + " / " + s.cantidad,
                mostrarFecha(s.requerida),
                <Bd t={s.estado} />,
                <div className="acciones">
                  {s.estado === "Pendiente" && (
                    <>
                      <button
                        className="btn sm"
                        onClick={() => abrirModal("Solicitud", s)}
                      >
                        Editar
                      </button>
                      <button
                        className="btn sm cancelar"
                        onClick={() => abrirModal("Cancelar", s)}
                      >
                        Cancelar
                      </button>
                    </>
                  )}
                  {["Pendiente", "Atendida parcialmente"].includes(
                    s.estado,
                  ) && (
                    <button
                      className="btn sm"
                      onClick={() => abrirModal("Recibir", s)}
                    >
                      Recibir
                    </button>
                  )}
                </div>,
              ])}
            />
          )}
          {esMovimientos && (
            <Tabla
              columnas={[
                "Fecha",
                "Artículo",
                "Movimiento",
                "Cantidad",
                "Saldo",
                "Área",
                "Usuario",
                "Observaciones",
              ]}
              filas={registros.map((m) => [
                momento(m.dia + "T" + m.hora),
                m.nombre,
                m.tipo,
                m.cantidad,
                m.saldo,
                m.area,
                m.usuario,
                [m.motivo, m.nota, m.proveedor, m.documento]
                  .filter(Boolean)
                  .join(" · ") || "—",
              ])}
            />
          )}
          {esConsumos && (
            <>
              {(!rango[0] || !rango[1]) && (
                <p role="alert" className="err">
                  Indique ambas fechas.
                </p>
              )}
              <Tabla
                columnas={[
                  "Fecha",
                  "Artículo",
                  "Área",
                  "Cantidad",
                  "Costo total",
                  "Servicio o evento",
                ]}
                filas={registros.map((m) => [
                  mostrarFecha(m.dia),
                  m.nombre,
                  m.area,
                  -m.cantidad,
                  crc(-m.cantidad * m.costo),
                  m.referencia || "—",
                ])}
              />
              <p className="indicador">
                Cantidad total{" "}
                {redondearCantidad(
                  registros.reduce((n, m) => n - m.cantidad, 0),
                )}{" "}
                · Costo total{" "}
                {crc(registros.reduce((n, m) => n - m.cantidad * m.costo, 0))}
              </p>
            </>
          )}
        </section>
      )}
      {modal === "Detalle" && (
        <Detalle
          cerrar={cerrar}
          titulo={registroSeleccionado.c + " · " + registroSeleccionado.a}
          datos={{
            Descripción: registroSeleccionado.descripcion,
            Unidad: registroSeleccionado.unidad,
            Existencia: registroSeleccionado.x,
            Mínimo: registroSeleccionado.m,
            Costo: crc(registroSeleccionado.costo),
            Estado: registroSeleccionado.activo ? "Activo" : "Inactivo",
          }}
        >
          {admin && registroSeleccionado.activo && (
            <div className="botonera">
              <button
                className="btn sm"
                onClick={() => abrirModal("Movimiento", registroSeleccionado)}
              >
                Registrar movimiento
              </button>
              <button
                className="btn sm"
                onClick={() => abrirModal("Desactivar", registroSeleccionado)}
              >
                Desactivar
              </button>
            </div>
          )}
          {admin && (
            <p className="note">
              {PROYECCIONES[registroSeleccionado.c]
                ? "Rotación estimada (ejemplo) · " +
                  PROYECCIONES[registroSeleccionado.c].rotacion
                : "Historial insuficiente para proyectar el agotamiento. Se requieren tres meses de datos."}
            </p>
          )}
        </Detalle>
      )}
      {modal === "Ver solicitud" && (
        <Detalle
          titulo={registroSeleccionado.id}
          cerrar={cerrar}
          datos={{
            Artículo: registroSeleccionado.nombre,
            Área: registroSeleccionado.area,
            Cantidad: registroSeleccionado.cantidad,
            Recibida: registroSeleccionado.recibida,
            Estado: registroSeleccionado.estado,
            Justificación: registroSeleccionado.nota,
            Motivo: registroSeleccionado.motivo,
          }}
        />
      )}
      {admin && modal && !["Detalle", "Ver solicitud"].includes(modal) && (
        <Formulario
          key={modal}
          titulo={
            modal +
            (registroSeleccionado.id
              ? " · " + registroSeleccionado.id
              : registroSeleccionado.c
                ? " · " + registroSeleccionado.c
                : "")
          }
          cerrar={cerrar}
          guardar={guardar}
        >
          {modal === "Producto" ? (
            <>
              <Campo
                titulo="Código"
                n="c"
                v={registroSeleccionado.c}
                readOnly={!!registroSeleccionado.c}
                pattern={registroSeleccionado.c ? undefined : "[a-zA-Z0-9]+"}
                maxLength={20}
              />
              <Campo
                titulo="Nombre"
                n="a"
                v={registroSeleccionado.a}
                maxLength={100}
              />
              <Campo
                titulo="Categoría"
                n="k"
                v={registroSeleccionado.k}
                opciones={categorias}
              />
              <Campo
                titulo="Área"
                n="z"
                v={registroSeleccionado.z}
                opciones={areas}
              />
              <Campo
                titulo="Unidad"
                n="unidad"
                opciones={[
                  "Unidad",
                  "kg",
                  "Litro",
                  "Frasco",
                  "Caja",
                  "Paquete",
                  "Metro",
                ]}
                v={registroSeleccionado.unidad || "Unidad"}
              />
              <Campo
                titulo={
                  registroSeleccionado.c
                    ? "Existencia actual"
                    : "Existencia inicial"
                }
                n="x"
                tipo="number"
                min="0"
                step="0.001"
                readOnly={!!registroSeleccionado.c}
                v={registroSeleccionado.x ?? 0}
              />
              <Campo
                titulo="Mínimo"
                n="m"
                tipo="number"
                min="0"
                v={registroSeleccionado.m ?? 0}
              />
              <Campo
                titulo="Costo unitario (₡)"
                tipo="number"
                n="costo"
                min="0.01"
                step="0.01"
                v={registroSeleccionado.costo}
              />
              <Campo
                titulo="Descripción (opcional)"
                n="descripcion"
                v={registroSeleccionado.descripcion}
                maxLength="250"
                ancho
                opcional
              />
            </>
          ) : modal === "Desactivar" ? (
            <p className="ancho">
              ¿Desactivar {registroSeleccionado.a}? Se conservará su historial.
            </p>
          ) : modal === "Cancelar" ? (
            <Campo titulo="Motivo" n="motivo" ancho maxLength="250" />
          ) : (
            <>
              <label className="ancho">
                Producto
                <select
                  value={codigoProducto}
                  required
                  onChange={(e) => elegirProducto(e.target.value)}
                  disabled={!!registroSeleccionado.id}
                >
                  <option value="">Seleccione un producto</option>
                  {productos
                    .filter((i) => i.activo)
                    .map((i) => (
                      <option value={i.c} key={i.c}>
                        {i.c} · {i.a}
                      </option>
                    ))}
                </select>
                {productoSeleccionado && (
                  <span>
                    Existencia {productoSeleccionado.x} · Mínimo{" "}
                    {productoSeleccionado.m} · {productoSeleccionado.unidad}
                  </span>
                )}
              </label>
              {modal === "Movimiento" && (
                <label>
                  Tipo de movimiento
                  <select
                    value={tipoMovimiento}
                    onChange={(e) => elegirTipoMovimiento(e.target.value)}
                  >
                    {TIPOS_MOVIMIENTO.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
              )}
              <Campo
                titulo={modal === "Recibir" ? "Cantidad recibida" : "Cantidad"}
                n="cantidad"
                tipo="number"
                min="0.001"
                step="0.001"
                v={
                  modal === "Recibir"
                    ? redondearCantidad(
                        registroSeleccionado.cantidad -
                          registroSeleccionado.recibida,
                      )
                    : registroSeleccionado.cantidad ||
                      (modal === "Solicitud" && productoSeleccionado
                        ? Math.max(
                            1,
                            redondearCantidad(
                              productoSeleccionado.m - productoSeleccionado.x,
                            ),
                          )
                        : "")
                }
              />
              {modal === "Solicitud" ? (
                <Campo
                  titulo="Fecha requerida"
                  tipo="date"
                  n="requerida"
                  min={fecha()}
                  v={registroSeleccionado.requerida || fecha()}
                />
              ) : (
                <Campo
                  titulo="Fecha"
                  tipo="date"
                  n="dia"
                  max={fecha()}
                  v={fecha()}
                />
              )}
              {(modal === "Solicitud" ||
                ["Consumo", "Salida"].includes(tipoMovimiento)) && (
                <Campo
                  key={"area" + codigoProducto}
                  titulo="Área"
                  n="area"
                  opciones={areas}
                  v={registroSeleccionado.area || productoSeleccionado?.z}
                />
              )}
              {modal === "Movimiento" && tipoMovimiento === "Entrada" && (
                <>
                  <Campo
                    key={"costo" + codigoProducto}
                    titulo="Costo unitario (₡)"
                    tipo="number"
                    n="costo"
                    min="0.01"
                    step="0.01"
                    v={productoSeleccionado?.costo}
                  />
                  <Campo
                    titulo="Proveedor (opcional)"
                    n="proveedor"
                    opciones={PROV.map((z) => z.n)}
                    opcional
                  />
                  <Campo
                    titulo="Documento de compra (opcional)"
                    n="documento"
                    maxLength="30"
                    opcional
                  />
                </>
              )}
              {tipoMovimiento === "Ajuste" && (
                <>
                  <Campo
                    titulo="Ajuste"
                    n="sentido"
                    opciones={["Aumento", "Disminución"]}
                  />
                  <Campo
                    titulo="Motivo"
                    n="motivo"
                    opciones={[
                      "Conteo físico",
                      "Daño",
                      "Vencimiento",
                      "Error de registro",
                      "Otro",
                    ]}
                  />
                </>
              )}
              {tipoMovimiento === "Consumo" && (
                <Campo
                  titulo="Servicio o evento (opcional)"
                  n="referencia"
                  opciones={[
                    ...nombresActivos(inventario.servicios),
                    ...leer(sesion, "Eventos", EVENTOS).map((z) => z.evento),
                  ]}
                  opcional
                />
              )}
              {modal !== "Recibir" && (
                <Campo
                  titulo={
                    modal === "Solicitud"
                      ? "Justificación (opcional)"
                      : "Observaciones"
                  }
                  n="nota"
                  v={registroSeleccionado.nota}
                  maxLength="250"
                  opcional
                  ancho
                />
              )}
            </>
          )}
        </Formulario>
      )}
    </div>
  );
}
