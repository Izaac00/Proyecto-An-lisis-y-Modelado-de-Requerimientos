import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/playfair-display/latin-600.css";
import "@fontsource/playfair-display/latin-700-italic.css";
import "./hotel.css";
import "./styles.css";
import "./sitio.css";
import { HABITACIONES, HUESPEDES, RES0, USR0 } from "./datos";
import { leer } from "./servicios/Comun";
import { MODULOS, PERMISOS_INICIALES, tienePermiso } from "./permisos";
import Reservas from "./Reservas";
import Inventario from "./Inventario";
import Mantenimiento, { incidentesIniciales } from "./Mantenimiento";
import Usuarios from "./Usuarios";
import Predicciones from "./Predicciones";
import Reportes from "./Reportes";
import Compras from "./Compras";
import Facturacion from "./Facturacion";
import Login, { HUESPED_DEMO } from "./Login";
import Shell from "./Shell";
import Dashboard from "./Dashboard";
import PublicHome from "./PublicHome";
import Inquilino, { SECCIONES_HUESPED } from "./Inquilino";

const INACTIVIDAD = 15 * 60 * 1000; // 15 minutos sin usar el sistema

export function Hotel() {
  // Todos los datos viven aquí: el sitio público, el portal del huésped y el sistema del personal
  // trabajan sobre la misma información (setRes se usa como llave de los datos compartidos).
  const [res, setRes] = useState(RES0);
  const [incidentes, guardarIncidentes] = useState(() => incidentesIniciales());
  const [cuentas, guardarCuentas] = useState(USR0);
  const [permisos, guardarPermisos] = useState(PERMISOS_INICIALES);
  const [usuario, setUsuario] = useState(null);
  const [pantalla, irA] = useState("home");
  const [seleccion, navegar] = useState("dashboard");

  const esHuesped = usuario === HUESPED_DEMO.u;
  const cuenta = cuentas.find((c) => c.u === usuario) || null;
  const salir = () => {
    setUsuario(null);
    irA("home");
  };
  const permisosDe = (c, modulo, accion) =>
    tienePermiso(permisos, c, modulo, accion);
  const puede = (modulo, accion) => permisosDe(cuenta, modulo, accion);

  // Cierra la sesión por inactividad.
  useEffect(() => {
    if (!usuario) return;
    let t;
    const reiniciar = () => {
      clearTimeout(t);
      t = setTimeout(salir, INACTIVIDAD);
    };
    const eventos = ["click", "keydown", "mousemove", "touchstart"];
    eventos.forEach((e) => window.addEventListener(e, reiniciar));
    reiniciar();
    return () => {
      clearTimeout(t);
      eventos.forEach((e) => window.removeEventListener(e, reiniciar));
    };
  }, [usuario]);

  // Si el administrador desactiva la cuenta, la sesión se cierra.
  useEffect(() => {
    if (usuario && !esHuesped && !cuenta?.a) salir();
  }, [usuario, cuenta?.a]);

  function configurarClave(usuario, temporal, nueva) {
    const inicial = cuentas.find(
      (c) => c.u === usuario && c.a && c.claveTemporal === temporal,
    );
    if (!inicial) return false;

    guardarCuentas(
      cuentas.map((c) =>
        c === inicial ? { ...c, claveTemporal: undefined, clave: nueva } : c,
      ),
    );
    return true;
  }

  if (!usuario) {
    if (pantalla === "login") {
      return (
        <Login
          cuentas={cuentas}
          onBack={() => irA("home")}
          onConfigurarClave={configurarClave}
          onLogin={(u) => {
            setUsuario(u);
            navegar(u === HUESPED_DEMO.u ? "estadia" : "dashboard");
          }}
        />
      );
    }
    return (
      <PublicHome res={res} sesion={setRes} irLogin={() => irA("login")} />
    );
  }

  if (esHuesped) {
    const huesped =
      leer(setRes, "personas", HUESPEDES).find(
        (p) => p.id === HUESPED_DEMO.id,
      ) || HUESPEDES[0];
    const vista = SECCIONES_HUESPED.some((s) => s.id === seleccion)
      ? seleccion
      : "estadia";
    return (
      <Shell
        cuenta={{ n: huesped.nombre, r: "Huésped" }}
        items={SECCIONES_HUESPED}
        vista={vista}
        navegar={navegar}
        salir={salir}
        etiqueta="PORTAL DEL HUÉSPED"
        estado="Sesión de huésped"
      >
        <Inquilino {...{ vista, huesped, res, setRes }} />
      </Shell>
    );
  }
  if (!cuenta?.a) return null;

  const items = [
    { id: "dashboard", titulo: "Dashboard" },
    ...Object.keys(MODULOS)
      .filter((id) => puede(id))
      .map((id) => ({ id, titulo: MODULOS[id].titulo })),
  ];
  const vista = items.some((i) => i.id === seleccion) ? seleccion : "dashboard";
  const admin = cuenta.r === "Administrador";
  return (
    <Shell
      cuenta={cuenta}
      items={items}
      vista={vista}
      navegar={navegar}
      salir={salir}
      etiqueta="PANEL DE OPERACIONES"
      estado="Sistema operativo"
    >
      {vista === "dashboard" && (
        <Dashboard {...{ cuenta, res, setRes, incidentes, cuentas, puede }} />
      )}
      {vista === "mantenimiento" && (
        <Mantenimiento
          {...{
            incidentes,
            guardarIncidentes,
            cuenta,
            cuentas,
            permisosDe,
            puede,
          }}
          habitaciones={leer(setRes, "habitaciones", HABITACIONES)}
        />
      )}
      {vista === "usuarios" && (
        <Usuarios
          {...{ cuentas, guardarCuentas, permisos, guardarPermisos, puede }}
        />
      )}
      {vista === "predicciones" && <Predicciones />}
      {vista === "reportes" && <Reportes {...{ incidentes, res, puede }} />}
      {vista === "reservas" && <Reservas {...{ res, setRes, admin }} />}
      {vista === "facturacion" && puede("facturacion") && (
        <Facturacion {...{ res, setRes, cuenta, puede }} />
      )}
      {vista === "compras" && <Compras {...{ setRes, cuenta, puede }} />}
      {vista === "inventario" && <Inventario {...{ setRes, admin }} />}
    </Shell>
  );
}

if (document.getElementById("root"))
  createRoot(document.getElementById("root")).render(<Hotel />);
