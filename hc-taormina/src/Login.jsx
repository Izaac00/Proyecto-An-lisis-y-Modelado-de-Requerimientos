import { useEffect, useState } from "react";
import { fotoDe } from "./fotos";

// Parte de Yulian. Cuentas de demostración: las del personal salen de la lista de cuentas
// (así el administrador puede activarlas o desactivarlas) y el huésped tiene su propia cuenta.
const CLAVES = {
  admin: "Admin123",
  recepcion: "Recep123",
  mantenimiento: "Mant123",
  inventario: "Inv123",
};
export const HUESPED_DEMO = {
  u: "huesped",
  clave: "Huesped123",
  id: "HUE-001",
};
const INTENTOS = 3;
const ESPERA = 10; // segundos de bloqueo después de 3 intentos fallidos

export default function Login({ cuentas, onLogin, onBack, onConfigurarClave }) {
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [fallos, setFallos] = useState(0);
  const [segundos, setSegundos] = useState(0);
  const [acceso, prepararAcceso] = useState(null);
  const bloqueado = segundos > 0;

  useEffect(() => {
    if (!segundos) return;
    const t = setTimeout(() => setSegundos(segundos - 1), 1000);
    return () => clearTimeout(t);
  }, [segundos]);

  function ingresar(e) {
    e.preventDefault();
    if (bloqueado) return;
    const u = usuario.trim().toLowerCase();
    const cuenta = cuentas.find((c) => c.u === u);
    const esHuesped = u === HUESPED_DEMO.u && clave === HUESPED_DEMO.clave;
    const claveCuenta = cuenta?.claveTemporal ?? cuenta?.clave ?? CLAVES[u];
    if (esHuesped || (cuenta && claveCuenta === clave)) {
      if (cuenta && !cuenta.a) {
        setError(
          "Esta cuenta está inactiva. Pida al administrador que la active.",
        );
        setClave("");
        return;
      }
      if (cuenta?.claveTemporal) {
        prepararAcceso({ usuario: u, temporal: clave });
        setClave("");
        setError("");
        return;
      }
      onLogin(u);
      return;
    }
    const n = fallos + 1;
    setClave("");
    if (n >= INTENTOS) {
      setFallos(0);
      setError("");
      setSegundos(ESPERA);
    } else {
      setFallos(n);
      setError(
        "Usuario o contraseña incorrectos. Intento " +
          n +
          " de " +
          INTENTOS +
          ".",
      );
    }
  }

  // La clave temporal solo sirve para elegir la contraseña del primer ingreso.
  function configurarClave(e) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    const nueva = datos.get("nueva");
    if (!/^(?=.*[a-zA-Z])(?=.*\d).{8,}$/.test(nueva)) {
      setError("Use al menos 8 caracteres, con una letra y un número.");
      return;
    }
    if (nueva !== datos.get("confirmacion")) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    if (nueva === acceso.temporal) {
      setError("Elija una contraseña distinta de la clave temporal.");
      return;
    }
    if (onConfigurarClave(acceso.usuario, acceso.temporal, nueva)) {
      onLogin(acceso.usuario);
      return;
    }
    prepararAcceso(null);
    setError("El acceso inicial ya no está disponible.");
  }

  const foto = fotoDe("fachada");
  return (
    <main
      className="login-screen"
      style={
        foto
          ? {
              backgroundImage:
                "linear-gradient(rgba(17,17,15,.82),rgba(17,17,15,.82)), url(" +
                foto +
                ")",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }
          : undefined
      }
    >
      <button className="login-back" onClick={onBack}>
        ← Volver al sitio
      </button>
      <section className="login-panel">
        <div className="brand-mark">
          T<span>.</span>
        </div>
        <p className="eyebrow">TAORMINA HOTEL & CASINO</p>
        <h1>{acceso ? "Configure su contraseña" : "Iniciar sesión"}</h1>
        {acceso ? (
          <form onSubmit={configurarClave}>
            <p className="login-intro">
              Use al menos 8 caracteres, con una letra y un número.
            </p>
            <label>
              Nueva contraseña
              <input
                name="nueva"
                type="password"
                autoComplete="new-password"
                required
                maxLength={100}
              />
            </label>
            <label>
              Confirmar contraseña
              <input
                name="confirmacion"
                type="password"
                autoComplete="new-password"
                required
                maxLength={100}
              />
            </label>
            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}
            <button className="gold-button full">Guardar contraseña</button>
          </form>
        ) : (
          <>
            <p className="login-intro">
              Personal del hotel y huéspedes ingresan desde aquí.
            </p>
            <form onSubmit={ingresar}>
              <label>
                Usuario
                <input
                  autoComplete="username"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  disabled={bloqueado}
                  required
                />
              </label>
              <label>
                Contraseña
                <input
                  type="password"
                  autoComplete="current-password"
                  value={clave}
                  onChange={(e) => setClave(e.target.value)}
                  disabled={bloqueado}
                  required
                />
              </label>
              {bloqueado ? (
                <p className="login-error" role="alert">
                  Acceso bloqueado por seguridad. Intente de nuevo en {segundos}{" "}
                  s.
                </p>
              ) : (
                error && (
                  <p className="login-error" role="alert">
                    {error}
                  </p>
                )
              )}
              <button className="gold-button full" disabled={bloqueado}>
                Ingresar
              </button>
            </form>
            <p className="login-security">
              Acceso protegido · Máximo 3 intentos
            </p>
            <details className="demo-access">
              <summary>Credenciales de demostración</summary>
              <p>Administrador: admin / Admin123</p>
              <p>Recepción: recepcion / Recep123</p>
              <p>Mantenimiento: mantenimiento / Mant123</p>
              <p>Huésped: huesped / Huesped123</p>
              <p>La cuenta inventario / Inv123 está inactiva.</p>
            </details>
          </>
        )}
      </section>
    </main>
  );
}
