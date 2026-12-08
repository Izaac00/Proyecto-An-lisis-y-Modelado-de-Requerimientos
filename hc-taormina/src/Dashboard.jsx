import { INV, fecha, lowStock } from "./datos";
import { leer, mostrarFecha } from "./servicios/Comun";

// Parte de Yulian. Cada indicador aparece solo si el rol tiene permiso sobre ese módulo.
export default function Dashboard({
  cuenta,
  res,
  setRes,
  incidentes,
  cuentas,
  puede,
}) {
  const hoy = fecha();
  const activas = res.filter((r) => ["Confirmada", "En estadía"].includes(r.e));
  const llegadas = res.filter(
    (r) => r.a === hoy && r.e === "Confirmada",
  ).length;
  const abiertas = incidentes.filter((i) => i.e !== "Finalizado").length;
  const bajos = leer(setRes, "inventario", { productos: INV }).productos.filter(
    lowStock,
  ).length;
  const proximas = res
    .filter((r) => r.e === "Confirmada" && r.a >= hoy)
    .sort((x, y) => x.a.localeCompare(y.a))
    .slice(0, 4);

  const metricas = [];
  if (puede("reservas"))
    metricas.push(
      [
        "Reservas activas",
        activas.length,
        "Alojamiento confirmado o en curso",
        "▣",
      ],
      ["Llegadas hoy", llegadas, "Huéspedes programados para hoy", "↘"],
    );
  if (puede("mantenimiento"))
    metricas.push([
      "Incidencias abiertas",
      abiertas,
      "Requieren seguimiento",
      "⚒",
    ]);
  if (puede("inventario"))
    metricas.push([
      "Alertas de inventario",
      bajos,
      "Productos en el nivel mínimo o por debajo",
      "▦",
    ]);
  if (puede("usuarios"))
    metricas.push([
      "Cuentas activas",
      cuentas.filter((c) => c.a).length,
      "Personal con acceso al sistema",
      "♙",
    ]);

  return (
    <section className="dashboard">
      <div className="welcome-banner">
        <div>
          <span className="eyebrow">RESUMEN GENERAL</span>
          <h2>Bienvenido, {cuenta?.n?.split(" ")[0] || "al equipo"}.</h2>
          <p>
            Este es el estado actual de las operaciones que su rol puede
            consultar.
          </p>
        </div>
        <div className="welcome-seal">
          T<span>✦</span>
        </div>
      </div>
      {metricas.length > 0 ? (
        <div className="metric-grid">
          {metricas.map(([titulo, valor, nota, icono]) => (
            <article className="metric-card" key={titulo}>
              <div className="metric-head">
                <span>{titulo}</span>
                <span className="metric-icon" aria-hidden="true">
                  {icono}
                </span>
              </div>
              <strong>{valor}</strong>
              <small>{nota}</small>
            </article>
          ))}
        </div>
      ) : (
        <p className="muted-text">Su rol no tiene indicadores disponibles.</p>
      )}
      {puede("reservas") && (
        <section className="surface-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">LLEGADAS</span>
              <h3>Próximas llegadas</h3>
            </div>
          </div>
          {proximas.map((r) => (
            <div className="activity-row" key={r.id}>
              <div className="activity-symbol" aria-hidden="true">
                ▣
              </div>
              <div>
                <strong>{r.g}</strong>
                <small>
                  {r.id} · {r.t}
                  {r.numero ? " · Habitación " + r.numero : ""} ·{" "}
                  {mostrarFecha(r.a)}
                </small>
              </div>
              <span className="state-pill">{r.e}</span>
            </div>
          ))}
          {!proximas.length && (
            <p className="muted-text">No hay llegadas programadas.</p>
          )}
        </section>
      )}
    </section>
  );
}
