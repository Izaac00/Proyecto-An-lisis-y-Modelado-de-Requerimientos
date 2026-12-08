import { useState } from "react";
import {
  Barra,
  Buscar,
  Tabla,
  Campo,
  Formulario,
  Detalle,
  Historial,
  codigo,
  coincide,
  guardarItem,
  normalizar,
  correoValido,
  telefonoValido,
  mostrarFecha,
} from "./Comun";

export function FichaHuesped({ item = {}, personas, guardar, cerrar }) {
  const [tipo, elegir] = useState(item.tipo || "Cédula nacional");
  const nacional = tipo === "Cédula nacional";

  // Revisa el contacto y el documento antes de guardar al huésped.
  function aceptar(datos) {
    if (!correoValido(datos.correo) || !telefonoValido(datos.telefono))
      return "Revise el correo y el teléfono. Use 8888-8888 o +50688888888.";
    if (nacional && /^\d{9}$/.test(datos.documento))
      datos.documento = datos.documento.replace(
        /^(\d)(\d{4})(\d{4})$/,
        "$1-$2-$3",
      );
    if (
      nacional
        ? !/^\d-\d{4}-\d{4}$/.test(datos.documento)
        : !/^[a-zA-Z0-9][a-zA-Z0-9 ./-]{2,29}$/.test(datos.documento)
    )
      return "Documento inválido. Use 1-2345-6789 para cédula o el número del documento extranjero.";
    const clave = (p) =>
      normalizar([p.tipo, p.pais, p.documento].join("|")).replace(
        /[ .\/-]/g,
        "",
      );
    if (personas.some((p) => p.id !== item.id && clave(p) === clave(datos)))
      return "Ya existe un huésped con este documento.";
    guardar({ ...datos, id: item.id || codigo("HUE", personas) });
  }
  return (
    <Formulario
      titulo={item.id ? "Editar " + item.id : "Nuevo huésped"}
      cerrar={cerrar}
      guardar={aceptar}
      accion="Guardar huésped"
    >
      <Campo
        titulo="Nombre y apellidos"
        n="nombre"
        v={item.nombre}
        maxLength={100}
        ancho
      />
      <Campo
        titulo="Tipo de documento"
        n="tipo"
        v={tipo}
        opciones={["Cédula nacional", "Pasaporte", "Documento extranjero"]}
        onChange={(e) => elegir(e.target.value)}
      />
      <Campo
        titulo="Número de documento"
        n="documento"
        v={item.documento}
        placeholder={nacional ? "1-2345-6789" : "Número original"}
        maxLength={30}
      />
      <Campo
        key={tipo}
        titulo="País emisor"
        n="pais"
        v={nacional ? "Costa Rica" : item.tipo === tipo ? item.pais : ""}
        readOnly={nacional}
      />
      <Campo
        titulo="Teléfono"
        n="telefono"
        tipo="tel"
        placeholder="8888-8888"
        v={item.telefono}
      />
      <Campo
        titulo="Correo electrónico"
        n="correo"
        tipo="email"
        v={item.correo}
        ancho
      />
    </Formulario>
  );
}

export default function Huespedes({
  personas,
  guardar,
  res,
  setRes,
  log,
  sesion,
}) {
  const [busqueda, buscar] = useState("");
  const [item, editar] = useState(null);
  const [huespedEnDetalle, detalle] = useState(null);
  const [mensaje, avisar] = useState("");
  const lista = personas.filter(
    (p) =>
      coincide(
        busqueda,
        p.id,
        p.nombre,
        p.tipo,
        p.documento,
        p.pais,
        p.correo,
        p.telefono,
      ) ||
      (/^[0-9 -]+$/.test(busqueda) &&
        coincide(
          busqueda.replace(/-/g, ""),
          p.documento.replace(/-/g, ""),
          p.telefono.replace(/-/g, ""),
        )),
  );

  // Si cambia el nombre, lo actualiza también en sus reservas.
  function aceptar(p) {
    guardar(guardarItem(personas, p));
    if (item.id)
      setRes(res.map((r) => (r.titular === p.id ? { ...r, g: p.nombre } : r)));
    log(
      p.id,
      item.id ? "Actualizar huésped" : "Registrar huésped",
      item.id
        ? Object.keys(p)
            .filter((k) => p[k] !== item[k])
            .join(", ")
        : p.nombre,
    );
    avisar(
      (item.id ? "Huésped actualizado" : "Huésped registrado") + " · " + p.id,
    );
    editar(null);
    buscar("");
  }
  return (
    <section className="card">
      <Barra
        titulo="Huéspedes"
        cantidad={lista.length}
        nuevo="Nuevo huésped"
        abrir={() => editar({})}
      >
        <Buscar
          valor={busqueda}
          cambiar={buscar}
          texto="Nombre, documento, código o contacto"
        />
      </Barra>
      {mensaje && (
        <p role="status" className="msg">
          {mensaje}
        </p>
      )}
      <Tabla
        columnas={["Código", "Nombre", "Documento", "Contacto", "Acciones"]}
        filas={lista.map((p) => [
          p.id,
          p.nombre,
          p.tipo + " · ••••" + p.documento.slice(-4),
          <>
            {p.correo}
            <span className="detalle">{p.telefono}</span>
          </>,
          <div className="acciones">
            <button className="btn sm" onClick={() => detalle(p)}>
              Ver historial
            </button>
            <button className="btn sm" onClick={() => editar(p)}>
              Editar
            </button>
          </div>,
        ])}
      />
      {item && (
        <FichaHuesped
          item={item}
          guardar={aceptar}
          personas={personas}
          cerrar={() => editar(null)}
        />
      )}
      {huespedEnDetalle && (
        <Detalle
          titulo={huespedEnDetalle.id + " · " + huespedEnDetalle.nombre}
          cerrar={() => detalle(null)}
          datos={{
            Documento: huespedEnDetalle.tipo + " " + huespedEnDetalle.documento,
            País: huespedEnDetalle.pais,
            Correo: huespedEnDetalle.correo,
            Teléfono: huespedEnDetalle.telefono,
          }}
        >
          <Tabla
            columnas={["Reserva", "Habitación", "Estadía", "Estado"]}
            filas={res
              .filter(
                (r) =>
                  r.titular === huespedEnDetalle.id ||
                  r.acompanantes.includes(huespedEnDetalle.id),
              )
              .map((r) => [
                r.id,
                r.numero,
                mostrarFecha(r.a) + " – " + mostrarFecha(r.s),
                r.e,
              ])}
            vacio="Sin reservas asociadas."
          />
          <Historial sesion={sesion} id={huespedEnDetalle.id} />
        </Detalle>
      )}
    </section>
  );
}
