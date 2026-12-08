// Parte de Yulian. Estructura interna con menú lateral. Sirve al personal y al huésped:
// la lista de opciones ("items") la define quien lo usa, según el rol.
const ICONOS = {
  dashboard: "⌂",
  mantenimiento: "⚒",
  usuarios: "♙",
  predicciones: "✧",
  reportes: "▤",
  reservas: "▣",
  inventario: "▦",
  facturacion: "₡",
};

export default function Shell({
  cuenta,
  items,
  vista,
  navegar,
  salir,
  etiqueta,
  estado,
  children,
}) {
  const actual = items.find((i) => i.id === vista);
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <span>TAORMINA</span>
          <small>HOTEL & CASINO</small>
        </div>
        <div className="sidebar-label">MENÚ PRINCIPAL</div>
        <nav aria-label="Menú principal">
          {items.map((it) => (
            <button
              key={it.id}
              className={vista === it.id ? "side-link active" : "side-link"}
              aria-current={vista === it.id ? "page" : undefined}
              onClick={() => navegar(it.id)}
            >
              <span className="side-icon" aria-hidden="true">
                {it.icono || ICONOS[it.id] || "•"}
              </span>
              {it.titulo}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile-avatar">{(cuenta?.n || "U").slice(0, 1)}</div>
          <div className="profile-copy">
            <strong>{cuenta?.n}</strong>
            <small>{cuenta?.r}</small>
          </div>
          <button
            className="logout-button"
            onClick={salir}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            ↪
          </button>
        </div>
      </aside>
      <main className="app-main">
        <header className="app-topbar">
          <div>
            <span className="eyebrow">{etiqueta}</span>
            <h1>{actual?.titulo || "Panel"}</h1>
          </div>
          <div className="topbar-status">
            <span className="status-dot" /> {estado}{" "}
            <span className="topbar-divider" /> {cuenta?.r}
          </div>
        </header>
        <div className="app-content">{children}</div>
      </main>
    </div>
  );
}
