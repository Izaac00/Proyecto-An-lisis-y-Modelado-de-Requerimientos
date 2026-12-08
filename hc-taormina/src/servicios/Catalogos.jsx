import { useState } from "react";
import { EQUIPOS, ESPACIOS, EVENTOS } from "../datos";
import { crc, Bd } from "../Ui";
import {
  Barra,
  Buscar,
  Tabla,
  Filtro,
  Formulario,
  Campo,
  Periodo,
  enPeriodo,
  codigo,
  guardarItem,
  leer,
  coincide,
  normalizar,
  momento,
} from "./Comun";

const tipos = [
  "Spa",
  "Evento",
  "Transporte",
  "Alquiler de espacio",
  "Alquiler de equipo",
  "Publicidad",
  "Otro",
];
export const serviciosBase = [
  "Masajes",
  "Organización de eventos",
  "Traslado al aeropuerto",
  "Salón de eventos",
  "Equipo audiovisual",
  "Anuncio",
].map((nombre, i) => ({
  id: "SVC-00" + (i + 1),
  nombre,
  tipo: tipos[i],
  precio: [25000, 100000, 30000, 150000, 40000, 35000][i],
  activo: true,
}));
// Cada pestaña abre el catálogo que le corresponde.
const config = {
  Categorías: ["categorias", "Categoría", "k", "CAT"],
  Áreas: ["areas", "Área", "z", "ARE"],
  Servicios: ["servicios", "Servicio", "", "SVC"],
  "Alquileres y publicidad": ["alquileres", "Contrato", "", "ALQ"],
};
export default function Catalogos({ db, vista, aplicar, sesion }) {
  const [clave, nombre, campo, prefijo] = config[vista];
  const [busqueda, buscar] = useState("");
  const [estado, filtrar] = useState("");
  const [tipo, elegir] = useState("");
  const [rango, periodo] = useState(["", ""]);
  const [registroSeleccionado, editar] = useState(null);
  const [confirmarBaja, cancelar] = useState(false);
  const [servicio, cambiar] = useState("");
  const contratos = clave === "alquileres";
  const serv = clave === "servicios";
  const datos = db[clave];
  const oferta = db.servicios.filter(
    (s) => s.activo && tipos.slice(3, 6).includes(s.tipo),
  );
  const actual = oferta.find((s) => s.id === servicio);
  const espacio = actual?.tipo === tipos[3];
  const equipo = actual?.tipo === tipos[4];
  const relacionados = (z) => db.productos.filter((p) => p[campo] === z.nombre);
  const lista = datos.filter(
    (z) =>
      coincide(busqueda, z.id, z.nombre, z.descripcion, z.recurso) &&
      (!estado ||
        estado === (contratos ? z.estado : z.activo ? "Activo" : "Inactivo")) &&
      (!tipo || z.tipo === tipo) &&
      (!contratos ||
        enPeriodo(rango, z.inicio.slice(0, 10), z.fin.slice(0, 10))),
  );

  function abrir(z = {}, eliminar = false) {
    editar(z);
    cancelar(eliminar);
    cambiar(z.servicio || "");
  }

  // Revisa el registro antes de guardar cambios o darlo de baja.
  function enviar(datosFormulario) {
    const id = registroSeleccionado.id || codigo(prefijo, datos);
    const cambios = {};
    let item;
    if (confirmarBaja) {
      if (campo && relacionados(registroSeleccionado).some((p) => p.activo))
        return "Hay productos activos asociados.";
      if (
        serv &&
        db.alquileres.some(
          (a) =>
            a.servicio === registroSeleccionado.id &&
            a.estado === "Pendiente de cobro",
        )
      )
        return "Hay alquileres vigentes asociados.";
      item = contratos
        ? {
            ...registroSeleccionado,
            estado: "Cancelado",
            motivo: datosFormulario.motivo,
          }
        : { ...registroSeleccionado, activo: false };
    } else if (!contratos) {
      if (!/^[\p{L}\p{M}0-9 .-]+$/u.test(datosFormulario.nombre))
        return "Revise los caracteres del nombre.";
      if (
        datos.some(
          (z) =>
            z.id !== id &&
            normalizar(z.nombre) === normalizar(datosFormulario.nombre),
        )
      )
        return "El nombre ya existe.";
      item = { ...datosFormulario, id, activo: true };
      if (serv) item.precio = +datosFormulario.precio;
      if (campo && registroSeleccionado.id)
        cambios.productos = db.productos.map((p) =>
          p[campo] === registroSeleccionado.nombre
            ? { ...p, [campo]: datosFormulario.nombre }
            : p,
        );
    } else {
      if (!actual || datosFormulario.inicio >= datosFormulario.fin)
        return "El fin debe ser posterior al inicio.";
      const cruces = datos.filter(
        (z) =>
          z.id !== id &&
          z.estado !== "Cancelado" &&
          z.recurso === datosFormulario.recurso &&
          z.inicio < datosFormulario.fin &&
          datosFormulario.inicio < z.fin,
      );
      if (
        espacio &&
        (cruces.length ||
          leer(sesion, "Eventos", EVENTOS).some(
            (z) =>
              z.estado !== "Cancelado" &&
              z.espacios.includes(datosFormulario.recurso) &&
              z.dia + "T" + z.hora < datosFormulario.fin &&
              datosFormulario.inicio < z.dia + "T" + z.fin,
          ))
      )
        return "El espacio ya está ocupado.";
      if (equipo) {
        const puntos = [
          datosFormulario.inicio,
          ...cruces
            .map((z) => z.inicio)
            .filter((t) => t > datosFormulario.inicio),
        ];
        if (
          puntos.some(
            (t) =>
              cruces
                .filter((z) => z.inicio <= t && t < z.fin)
                .reduce((n, z) => n + z.cantidad, +datosFormulario.cantidad) >
              EQUIPOS.find((e) => e.nombre === datosFormulario.recurso)
                .cantidad,
          )
        )
          return "No hay suficientes equipos en ese período.";
      }
      item = {
        ...datosFormulario,
        id,
        tipo: actual.tipo,
        servicio,
        precio: +datosFormulario.precio,
        cantidad: +datosFormulario.cantidad || 1,
        estado: "Pendiente de cobro",
      };
    }
    cambios[clave] = guardarItem(datos, item);
    aplicar(
      cambios,
      id,
      nombre +
        " · " +
        (confirmarBaja
          ? contratos
            ? "Cancelación"
            : "Desactivación"
          : registroSeleccionado.id
            ? "Modificación"
            : "Registro"),
      item.nombre + " " + (item.motivo || ""),
    );
    editar(null);
    buscar("");
    filtrar("");
    elegir("");
  }

  function acciones(z) {
    return (contratos ? z.estado === "Pendiente de cobro" : z.activo) ? (
      <div className="acciones">
        <button className="btn sm" onClick={() => abrir(z)}>
          Editar
        </button>
        <button className="btn sm cancelar" onClick={() => abrir(z, true)}>
          {contratos ? "Cancelar" : "Desactivar"}
        </button>
      </div>
    ) : (
      "—"
    );
  }
  return (
    <section className="card">
      <Barra
        titulo={vista}
        cantidad={lista.length}
        nuevo={
          contratos
            ? "Nuevo registro"
            : serv
              ? "Nuevo servicio"
              : campo === "z"
                ? "Nueva área"
                : "Nueva categoría"
        }
        abrir={() => abrir()}
      >
        <Buscar texto="Código o nombre" valor={busqueda} cambiar={buscar} />
        <Filtro
          todos="Todos los estados"
          opciones={
            contratos
              ? ["Pendiente de cobro", "Cobrado", "Cancelado"]
              : ["Activo", "Inactivo"]
          }
          valor={estado}
          cambiar={filtrar}
        />
        {!campo && (
          <Filtro
            todos="Todos los tipos"
            opciones={serv ? tipos : tipos.slice(3, 6)}
            valor={tipo}
            cambiar={elegir}
          />
        )}
        {contratos && <Periodo valor={rango} cambiar={periodo} />}
      </Barra>
      <Tabla
        columnas={
          contratos
            ? [
                "Código",
                "Tipo",
                "Cliente",
                "Inicio",
                "Fin",
                "Monto",
                "Estado",
                "Acciones",
              ]
            : [
                "Código",
                "Nombre",
                serv ? "Tipo" : "Descripción",
                serv ? "Precio" : "Productos",
                "Estado",
                "Acciones",
              ]
        }
        filas={lista.map((z) =>
          contratos
            ? [
                z.id,
                <>
                  {z.tipo}
                  <span className="detalle">{z.recurso || z.descripcion}</span>
                </>,
                z.nombre,
                momento(z.inicio),
                momento(z.fin),
                crc(z.precio),
                <Bd t={z.estado} />,
                acciones(z),
              ]
            : [
                z.id,
                z.nombre,
                serv ? z.tipo : z.descripcion || "—",
                serv ? crc(z.precio) : relacionados(z).length,
                <Bd t={z.activo ? "Activo" : "Inactivo"} />,
                acciones(z),
              ],
        )}
      />
      {registroSeleccionado && (
        <Formulario
          titulo={
            confirmarBaja
              ? contratos
                ? "Cancelar registro"
                : "Desactivar registro"
              : nombre
          }
          cerrar={() => editar(null)}
          guardar={enviar}
        >
          {confirmarBaja ? (
            <>
              <p className="ancho">
                ¿Confirmar la acción para {registroSeleccionado.nombre}?
              </p>
              {contratos && (
                <Campo titulo="Motivo" n="motivo" maxLength={250} ancho />
              )}
            </>
          ) : contratos ? (
            <>
              <label className="ancho">
                Servicio
                <select
                  required
                  value={servicio}
                  onChange={(e) => cambiar(e.target.value)}
                >
                  <option value="">Seleccione servicio</option>
                  {oferta.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.tipo} · {s.nombre}
                    </option>
                  ))}
                </select>
              </label>
              {actual && (
                <>
                  <Campo
                    titulo={espacio || equipo ? "Cliente" : "Anunciante"}
                    n="nombre"
                    maxLength={100}
                    v={registroSeleccionado.nombre}
                  />
                  <Campo
                    titulo="Monto (₡)"
                    n="precio"
                    tipo="number"
                    min="0.01"
                    step="0.01"
                    key={servicio}
                    v={registroSeleccionado.precio || actual.precio}
                  />
                  {espacio || equipo ? (
                    <>
                      <Campo
                        titulo={espacio ? "Espacio" : "Equipo"}
                        n="recurso"
                        opciones={(espacio ? ESPACIOS : EQUIPOS).map(
                          (o) => o.nombre,
                        )}
                        v={registroSeleccionado.recurso}
                      />
                      <Campo
                        titulo="Teléfono"
                        n="telefono"
                        pattern="[0-9]{1,15}"
                        v={registroSeleccionado.telefono}
                      />
                      {equipo && (
                        <Campo
                          titulo="Cantidad"
                          n="cantidad"
                          tipo="number"
                          min="1"
                          v={registroSeleccionado.cantidad || 1}
                        />
                      )}
                    </>
                  ) : (
                    <Campo
                      titulo="Descripción"
                      n="descripcion"
                      v={registroSeleccionado.descripcion}
                      maxLength={250}
                      ancho
                    />
                  )}
                  <Campo
                    titulo="Inicio"
                    n="inicio"
                    tipo="datetime-local"
                    v={registroSeleccionado.inicio}
                  />
                  <Campo
                    titulo="Fin"
                    n="fin"
                    tipo="datetime-local"
                    v={registroSeleccionado.fin}
                  />
                  <Campo
                    titulo="Observaciones"
                    n="nota"
                    maxLength={250}
                    v={registroSeleccionado.nota}
                    ancho
                    opcional
                  />
                </>
              )}
            </>
          ) : (
            <>
              <Campo
                titulo="Nombre"
                n="nombre"
                maxLength={serv ? 100 : 50}
                v={registroSeleccionado.nombre}
                ancho
              />
              {serv && (
                <>
                  <Campo
                    titulo="Tipo"
                    n="tipo"
                    opciones={tipos}
                    v={registroSeleccionado.tipo}
                  />
                  <Campo
                    titulo="Precio base (₡)"
                    n="precio"
                    tipo="number"
                    min="0.01"
                    step="0.01"
                    v={registroSeleccionado.precio}
                  />
                </>
              )}
              <Campo
                titulo="Descripción"
                n="descripcion"
                maxLength={serv ? 250 : 150}
                v={registroSeleccionado.descripcion}
                ancho
                opcional
              />
            </>
          )}
        </Formulario>
      )}
    </section>
  );
}
