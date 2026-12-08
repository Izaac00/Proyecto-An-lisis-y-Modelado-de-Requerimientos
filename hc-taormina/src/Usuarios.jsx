import { useState } from "react";
import {
  Barra,
  Buscar,
  Confirmar,
  Detalle,
  Tabla,
  Ventana,
  coincide,
  correoValido,
} from "./servicios/Comun";
import { Bd } from "./Ui";
import { MODULOS } from "./permisos";

const camposCuenta = [
  { clave: "nombre", etiqueta: "Nombre completo", maximo: 100 },
  { clave: "identificacion", etiqueta: "Identificación", maximo: 30 },
  {
    clave: "correo",
    etiqueta: "Correo electrónico",
    maximo: 120,
    tipo: "email",
  },
  { clave: "rol", etiqueta: "Rol de la cuenta" },
];

const normalizarIdentificacion = (valor) =>
  String(valor ?? "")
    .toLowerCase()
    .replace(/[\s./-]/g, "");

function NuevaCuenta({ cuentas, roles, cerrar, guardar }) {
  const [errores, mostrarErrores] = useState({});

  // Señala todos los campos con problemas y conserva lo escrito.
  function registrar(evento) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const datos = Object.fromEntries(new FormData(formulario));
    const nombre = datos.nombre.trim();
    const identificacion = datos.identificacion.trim();
    const correo = datos.correo.trim().toLowerCase();
    const documento = normalizarIdentificacion(identificacion);
    const pendientes = {};

    if (!nombre) pendientes.nombre = "Escriba el nombre completo.";
    if (!/^[a-z0-9]{3,30}$/.test(documento)) {
      pendientes.identificacion = "Ingrese una identificación válida.";
    } else if (
      cuentas.some(
        (c) => normalizarIdentificacion(c.identificacion) === documento,
      )
    ) {
      pendientes.identificacion =
        "El usuario ya está registrado con esta identificación.";
    }
    if (!correoValido(correo)) {
      pendientes.correo = "Ingrese un correo válido.";
    } else if (cuentas.some((c) => c.correo === correo || c.u === correo)) {
      pendientes.correo = "Este correo ya está asociado a otra cuenta.";
    }
    if (!roles.includes(datos.rol)) pendientes.rol = "Seleccione un rol.";

    const primerCampo = Object.keys(pendientes)[0];
    if (primerCampo) {
      mostrarErrores(pendientes);
      formulario.elements.namedItem(primerCampo)?.focus();
      return;
    }

    guardar({ n: nombre, identificacion, correo, r: datos.rol });
  }

  return (
    <Ventana titulo="Registrar usuario" cerrar={cerrar}>
      <form onSubmit={registrar} noValidate>
        <div className="campos">
          {camposCuenta.map(({ clave, etiqueta, maximo, tipo }) => {
            const error = errores[clave];
            const atributos = {
              name: clave,
              required: true,
              "aria-invalid": Boolean(error),
              "aria-describedby": error ? clave + "-error" : undefined,
            };
            return (
              <label key={clave}>
                {etiqueta}
                {clave === "rol" ? (
                  <select {...atributos}>
                    <option value="">Seleccione un rol</option>
                    {roles.map((rol) => (
                      <option key={rol}>{rol}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...atributos}
                    type={tipo ?? "text"}
                    maxLength={maximo}
                  />
                )}
                {error && (
                  <span className="err" id={clave + "-error"}>
                    {error}
                  </span>
                )}
              </label>
            );
          })}
        </div>
        <div className="fila pie">
          <button className="btn sm" type="button" onClick={cerrar}>
            Cancelar
          </button>
          <button className="btn" type="submit">
            Guardar usuario
          </button>
        </div>
      </form>
    </Ventana>
  );
}

function AccesoInicial({ cuenta, cerrar }) {
  return (
    <Detalle
      titulo="Acceso inicial de demostración"
      datos={{
        Para: cuenta.correo,
        Usuario: cuenta.u,
        "Clave temporal": cuenta.claveTemporal,
      }}
      cerrar={cerrar}
    >
      <p>
        Use el correo y la clave temporal para iniciar sesión. En el primer
        ingreso podrá crear su propia contraseña.
      </p>
      <p className="note">
        Vista previa de las instrucciones que recibiría por correo.
      </p>
    </Detalle>
  );
}

function EditorPermisos({ rol, reglas, guardar }) {
  const [borrador, cambiar] = useState(reglas);

  // Si el rol deja de ver un módulo, pierde las demás acciones de ese módulo.
  function marcar(modulo, accion, activo) {
    const actuales = borrador[modulo] ?? [];
    let siguientes = actuales.filter((valor) => valor !== accion);
    if (activo) siguientes = [...new Set([...actuales, "ver", accion])];
    else if (accion === "ver") siguientes = [];
    cambiar({ ...borrador, [modulo]: siguientes });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        guardar(borrador);
      }}
    >
      <div className="matriz">
        {Object.entries(MODULOS).map(([id, modulo]) => (
          <fieldset key={id}>
            <legend>{modulo.titulo}</legend>
            {Object.entries(modulo.acciones).map(([accion, nombre]) => (
              <label key={accion} className="opcion">
                <input
                  type="checkbox"
                  checked={(borrador[id] ?? []).includes(accion)}
                  onChange={(e) => marcar(id, accion, e.target.checked)}
                />
                {nombre}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <button className="btn" type="submit">
        Guardar permisos de {rol}
      </button>
    </form>
  );
}

export default function Usuarios({
  cuentas,
  guardarCuentas,
  permisos,
  guardarPermisos,
  puede,
}) {
  const [busqueda, buscar] = useState("");
  const [rol, elegirRol] = useState("Recepción");
  const [pendiente, confirmar] = useState(null);
  const [registroAbierto, abrirRegistro] = useState(false);
  const [accesoInicial, mostrarAcceso] = useState(null);
  const [mensaje, avisar] = useState("");
  const administra = puede("usuarios", "administrar");
  const lista = cuentas.filter((c) =>
    coincide(busqueda, c.id, c.u, c.n, c.r, c.identificacion),
  );

  function registrar(datos) {
    if (!administra) return;
    const consecutivo =
      1 +
      Math.max(0, ...cuentas.map((c) => Number(c.id?.split("-").at(-1)) || 0));
    const codigo = Array.from(
      crypto.getRandomValues(new Uint8Array(6)),
      (byte) => byte.toString(16).padStart(2, "0"),
    ).join("");
    const cuenta = {
      ...datos,
      id: "USR-" + String(consecutivo).padStart(4, "0"),
      u: datos.correo,
      a: true,
      claveTemporal: codigo,
    };
    guardarCuentas([...cuentas, cuenta]);
    buscar("");
    abrirRegistro(false);
    mostrarAcceso(cuenta);
    avisar("Usuario registrado correctamente.");
  }

  // Evita que el hotel se quede sin un administrador activo.
  function alternar() {
    if (!administra) return;
    const cuenta = cuentas.find((c) => c.u === pendiente.u);
    if (
      cuenta.a &&
      cuenta.r === "Administrador" &&
      cuentas.filter((c) => c.a && c.r === cuenta.r).length === 1
    ) {
      avisar("Debe quedar al menos un administrador activo.");
      return;
    }
    if (!cuenta.a && !permisos[cuenta.r]) {
      avisar("Asigne un rol antes de activar la cuenta.");
      return;
    }
    guardarCuentas(
      cuentas.map((c) => (c.u === cuenta.u ? { ...c, a: !c.a } : c)),
    );
    avisar(
      cuenta.n + (cuenta.a ? " · Cuenta desactivada." : " · Cuenta activada."),
    );
  }

  // Guarda los permisos del rol que está seleccionado.
  function aplicar(reglas) {
    if (!administra) return;
    if (rol === "Administrador" && !reglas.usuarios?.includes("administrar")) {
      avisar(
        "El rol Administrador necesita mantener la administración de cuentas.",
      );
      return;
    }
    guardarPermisos({ ...permisos, [rol]: reglas });
    avisar("Permisos guardados para " + rol + ".");
  }

  return (
    <div className="hotel">
      <section className="card">
        <Barra
          titulo="Cuentas del personal"
          cantidad={lista.length}
          nuevo={administra && "Registrar usuario"}
          abrir={() => abrirRegistro(true)}
        >
          <Buscar
            texto="Buscar por código, usuario, nombre, identificación o rol"
            valor={busqueda}
            cambiar={buscar}
          />
        </Barra>
        <Tabla
          columnas={[
            "Usuario",
            "Nombre",
            ...(administra ? ["Identificación", "Correo"] : []),
            "Rol",
            "Estado",
            ...(administra ? ["Acción"] : []),
          ]}
          filas={lista.map((c) => [
            <>
              {c.u}
              {c.id && <span className="detalle">{c.id}</span>}
            </>,
            c.n,
            ...(administra ? [c.identificacion || "—", c.correo || "—"] : []),
            c.r,
            <Bd t={c.a ? "Activo" : "Inactivo"} />,
            ...(administra
              ? [
                  <div className="acciones">
                    <button className="btn sm" onClick={() => confirmar(c)}>
                      {c.a ? "Desactivar" : "Activar"}
                    </button>
                    {c.a && c.claveTemporal && (
                      <button
                        className="btn sm"
                        onClick={() => mostrarAcceso(c)}
                      >
                        Ver acceso inicial
                      </button>
                    )}
                  </div>,
                ]
              : []),
          ])}
        />
      </section>
      {mensaje && (
        <p className="msg" role="status">
          {mensaje}
        </p>
      )}
      <section className="card">
        <h2>Permisos por rol</h2>
        <label className="selector">
          Rol
          <select value={rol} onChange={(e) => elegirRol(e.target.value)}>
            {Object.keys(permisos).map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        {administra ? (
          <EditorPermisos
            key={rol}
            rol={rol}
            reglas={permisos[rol]}
            guardar={aplicar}
          />
        ) : (
          <Tabla
            columnas={["Módulo", "Permisos"]}
            filas={Object.entries(permisos[rol])
              .filter(([, acciones]) => acciones.length)
              .map(([id, acciones]) => [
                MODULOS[id].titulo,
                acciones.map((a) => MODULOS[id].acciones[a]).join(", "),
              ])}
          />
        )}
      </section>
      {pendiente && (
        <Confirmar
          accion={pendiente.a ? "Desactivar cuenta" : "Activar cuenta"}
          texto={`¿Desea ${pendiente.a ? "desactivar" : "activar"} la cuenta de ${pendiente.n}?`}
          cerrar={() => confirmar(null)}
          aceptar={alternar}
        />
      )}
      {registroAbierto && administra && (
        <NuevaCuenta
          cuentas={cuentas}
          roles={Object.keys(permisos)}
          cerrar={() => abrirRegistro(false)}
          guardar={registrar}
        />
      )}
      {accesoInicial && administra && (
        <AccesoInicial
          cuenta={accesoInicial}
          cerrar={() => mostrarAcceso(null)}
        />
      )}
    </div>
  );
}
