// Acciones que se pueden permitir en cada módulo.
export const MODULOS = {
  mantenimiento: {
    titulo: "Mantenimiento",
    acciones: {
      ver: "Consultar",
      crear: "Reportar daños",
      asignar: "Asignar técnico",
      reparar: "Reparar",
      revisar: "Verificar reparación",
      reabrir: "Reabrir incidentes",
    },
  },
  usuarios: {
    titulo: "Usuarios y roles",
    acciones: {
      ver: "Consultar",
      administrar: "Administrar cuentas y permisos",
    },
  },
  predicciones: { titulo: "Predicciones IA", acciones: { ver: "Consultar" } },
  reportes: {
    titulo: "Reportes",
    acciones: { ver: "Consultar", exportar: "Exportar reportes" },
  },
  reservas: {
    titulo: "Reservas y servicios",
    acciones: { ver: "Acceder al módulo" },
  },
  facturacion: {
    titulo: "Facturación",
    acciones: {
      ver: "Consultar",
      crear: "Crear y editar borradores",
      emitir: "Emitir factura",
      cobrar: "Registrar pagos",
      anular: "Anular o descartar",
      exportar: "Exportar CSV",
      auditar: "Consultar bitácora",
    },
  },
  compras: {
    titulo: "Proveedores y compras",
    acciones: {
      ver: "Consultar",
      gestionar: "Gestionar compras",
      recibir: "Recibir mercadería",
    },
  },
  inventario: { titulo: "Inventario", acciones: { ver: "Consultar" } },
};

// Permisos con los que empieza cada rol en la prueba.
export const PERMISOS_INICIALES = {
  Administrador: Object.fromEntries(
    Object.entries(MODULOS).map(([id, m]) => [id, Object.keys(m.acciones)]),
  ),
  Recepción: {
    facturacion: ["ver", "crear", "emitir", "cobrar"],
    reservas: ["ver"],
    mantenimiento: ["ver", "crear"],
  },
  Mantenimiento: { mantenimiento: ["ver", "crear", "reparar"] },
  Inventario: {
    inventario: ["ver"],
    compras: ["ver", "recibir"],
    mantenimiento: ["ver", "crear"],
  },
};

export function tienePermiso(permisos, cuenta, modulo, accion = "ver") {
  const acciones = permisos[cuenta?.r]?.[modulo] ?? [];
  return Boolean(
    cuenta?.a && acciones.includes("ver") && acciones.includes(accion),
  );
}
