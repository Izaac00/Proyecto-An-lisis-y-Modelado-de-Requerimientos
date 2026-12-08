// Víctor Emmanuel Chaves García — reglas de negocio del módulo de Facturación.
// Todos los importes se calculan en céntimos enteros; la interfaz usa CRC.
export const METODOS = ["Efectivo", "Tarjeta", "Transferencia", "SINPE Móvil"];
export const ESTADOS = [
  "Borrador",
  "Pendiente",
  "Pago parcial",
  "Pagada",
  "Anulada",
];
export const toCent = (n) => Math.round(Number(n) * 100);
export const fromCent = (n) => n / 100;
export const crc = (n) =>
  new Intl.NumberFormat("es-CR", {
    style: "currency",
    currency: "CRC",
    minimumFractionDigits: 2,
  }).format(fromCent(n));
export const hoy = () => new Date().toLocaleDateString("sv-SE");
export const noches = (a, s) =>
  Math.round((Date.parse(s) - Date.parse(a)) / 86400000);
export const nuevaLinea = () => ({
  descripcion: "",
  cantidad: 1,
  precio: "",
  origen: "",
});
export const nuevaFactura = () => ({
  cliente: "",
  documento: "",
  correo: "",
  reserva: "",
  titular: "",
  lineas: [nuevaLinea()],
  descuento: 0,
  impuesto: 0,
  notas: "",
  anticipo: 0,
});
export const siguienteId = (lista) =>
  "FAC-" +
  String(
    1 + Math.max(0, ...lista.map((f) => Number(f.id.split("-").at(-1)) || 0)),
  ).padStart(4, "0");
export function calcular(f) {
  const subtotal = f.lineas.reduce(
    (s, l) => s + Math.round(Number(l.cantidad) * toCent(l.precio)),
    0,
  );
  const descuento = toCent(f.descuento || 0);
  const base = subtotal - descuento;
  const impuesto = Math.round((base * Number(f.impuesto || 0)) / 100);
  const total = base + impuesto;
  const pagado =
    (f.anticipo || 0) + (f.pagos || []).reduce((s, p) => s + p.monto, 0);
  return {
    subtotal,
    descuento,
    base,
    impuesto,
    total,
    pagado,
    saldo: total - pagado,
  };
}
export function estado(f) {
  if (f.anulada) return "Anulada";
  if (!f.emitida) return "Borrador";
  const { saldo, pagado } = calcular(f);
  return saldo === 0 ? "Pagada" : pagado > 0 ? "Pago parcial" : "Pendiente";
}
const importeValido = (n) =>
  n !== "" &&
  n !== null &&
  Number.isFinite(Number(n)) &&
  Number(n) >= 0 &&
  Number(n) <= 1000000000 &&
  Math.abs(Number(n) * 100 - toCent(n)) < 0.0001;
export function validarFactura(f, lista = [], fuentes = []) {
  if (!f.cliente.trim()) return "Indique el nombre del cliente.";
  if (f.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.correo))
    return "Ingrese un correo válido.";
  if (!f.lineas.length) return "Agregue al menos un concepto.";
  if (
    f.lineas.some(
      (l) =>
        !l.descripcion.trim() ||
        !Number.isSafeInteger(Number(l.cantidad)) ||
        Number(l.cantidad) < 1 ||
        (!l.origen?.startsWith("CAR:") && Number(l.cantidad) > 999) ||
        !importeValido(l.precio) ||
        Number(l.precio) <= 0,
    )
  )
    return "Revise la descripción, la cantidad entera y el precio de cada concepto. Los conceptos manuales admiten hasta 999 unidades.";
  if (!importeValido(f.descuento || 0) || ![0, 13].includes(Number(f.impuesto)))
    return "Revise el descuento y el impuesto de demostración.";
  const t = calcular(f);
  if (
    !Number.isSafeInteger(t.total) ||
    t.total <= 0 ||
    t.descuento > t.subtotal ||
    t.saldo < 0
  )
    return "El total debe ser positivo y no puede ser menor al anticipo o a los pagos registrados.";
  const origenes = f.lineas.map((l) => l.origen).filter(Boolean);
  if (new Set(origenes).size !== origenes.length)
    return "No se puede cobrar dos veces el mismo servicio.";
  if (
    lista.some(
      (x) =>
        x.id !== f.id &&
        !x.anulada &&
        x.lineas.some((l) => l.origen && origenes.includes(l.origen)),
    )
  )
    return "Una reserva o servicio ya está incluido en otra factura vigente.";
  for (const l of f.lineas.filter((l) => l.origen)) {
    const fuente = fuentes.find((x) => x.origen === l.origen);
    if (
      !fuente ||
      (l.origen.startsWith("CAR:") &&
        (fuente.titular !== f.titular ||
          (fuente.reserva || "") !== (f.reserva || ""))) ||
      fuente.cliente !== f.cliente ||
      fuente.cantidad !== Number(l.cantidad) ||
      toCent(fuente.precio) !== toCent(l.precio)
    )
      return "Una reserva o servicio cambió o dejó de estar disponible. Actualice el borrador antes de emitir.";
  }
  const origenAlojamiento = origenes.find((origen) =>
    origen.startsWith("RES:"),
  );
  if (origenAlojamiento) {
    const alojamiento = fuentes.find((x) => x.origen === origenAlojamiento);
    if (
      origenAlojamiento !== "RES:" + f.reserva ||
      f.anticipo !== alojamiento.anticipo ||
      (alojamiento.titular && f.titular !== alojamiento.titular)
    ) {
      return "Actualice la reserva y su anticipo antes de continuar.";
    }
  } else if (
    f.reserva &&
    (f.anticipo || !origenes.some((origen) => origen.startsWith("CAR:")))
  ) {
    return "Los cargos de una estadía solo aplican el anticipo al incluir el hospedaje.";
  }

  return "";
}

export function estadoCargo(origen, facturas) {
  const factura = facturas.find(
    (f) => !f.anulada && f.lineas.some((linea) => linea.origen === origen),
  );
  if (!factura) return "Pendiente";
  return factura.emitida ? "Facturado" : "En borrador";
}
export function validarPago(f, p) {
  if (!["Pendiente", "Pago parcial"].includes(estado(f)))
    return "Solo puede registrar pagos en facturas emitidas con saldo.";
  if (!importeValido(p.monto) || toCent(p.monto) <= 0)
    return "Ingrese un monto positivo con máximo dos decimales.";
  if (toCent(p.monto) > calcular(f).saldo)
    return "El pago no puede superar el saldo pendiente.";
  if (!METODOS.includes(p.metodo)) return "Seleccione un método de pago.";
  if (p.metodo !== "Efectivo" && !p.referencia.trim())
    return "Indique la referencia de la transacción.";
  if (
    p.referencia.trim() &&
    f.pagos.some(
      (x) =>
        x.referencia &&
        x.metodo === p.metodo &&
        x.referencia.toLowerCase() === p.referencia.trim().toLowerCase(),
    )
  )
    return "Esta referencia ya fue registrada en la factura.";
  return "";
}
export function validarAnulacion(f, motivo) {
  if (!f.emitida || f.anulada)
    return "Solo se pueden anular facturas emitidas vigentes.";
  if (calcular(f).pagado > 0)
    return "No se puede anular una factura con pagos o anticipos; requiere un proceso de devolución fuera de este prototipo.";
  if (motivo.trim().length < 5)
    return "Indique un motivo de al menos cinco caracteres.";
  return "";
}
export function fuentesFacturables(res, citas) {
  return [
    ...res
      .filter(
        (r) =>
          ["Confirmada", "En estadía", "Finalizada"].includes(r.e) &&
          noches(r.a, r.s) > 0 &&
          Number(r.precio) > 0,
      )
      .map((r) => ({
        origen: `RES:${r.id}`,
        cliente: r.g,
        titular: r.titular,
        descripcion: `Hospedaje · ${r.t} · habitación ${r.numero} · ${r.id}`,
        cantidad: noches(r.a, r.s),
        precio: Number(r.precio),
        anticipo: toCent(r.pagado || 0),
        reserva: r.id,
      })),
    ...citas
      .filter(
        (c) =>
          c.estado === "Finalizada" &&
          c.moneda === "CRC" &&
          Number(c.total) > 0,
      )
      .map((c) => ({
        origen: `SPA:${c.id}`,
        cliente: c.nombre,
        correo: c.correo,
        descripcion: `Spa · ${(c.servicios || []).join(", ")} · ${c.id}`,
        cantidad: 1,
        precio: Number(c.total),
        anticipo: 0,
      })),
  ];
}
export const csvCelda = (v) => {
  const s = String(v ?? "");
  return (
    '"' +
    (/^\s*[=+@-]|^[\t\r\n]/.test(s) ? "'" + s : s).replaceAll('"', '""') +
    '"'
  );
};
export function csvFacturas(lista) {
  return [
    [
      "Factura",
      "Cliente",
      "Reserva",
      "Fecha emisión",
      "Estado",
      "Moneda",
      "Subtotal",
      "Descuento",
      "Impuesto",
      "Total",
      "Pagado",
      "Saldo",
    ],
    ...lista.map((f) => {
      const t = calcular(f);
      return [
        f.id,
        f.cliente,
        f.reserva,
        f.emitida || "",
        estado(f),
        "CRC",
        ...[
          t.subtotal,
          t.descuento,
          t.impuesto,
          t.total,
          t.pagado,
          f.anulada ? 0 : t.saldo,
        ].map((x) => fromCent(x).toFixed(2)),
      ];
    }),
  ]
    .map((row) => row.map(csvCelda).join(","))
    .join("\r\n");
}
