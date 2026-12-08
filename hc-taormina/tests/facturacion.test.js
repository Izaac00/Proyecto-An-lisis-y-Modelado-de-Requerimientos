import test from "node:test";
import assert from "node:assert/strict";
import {
  nuevaFactura,
  calcular,
  estado,
  validarFactura,
  validarPago,
  validarAnulacion,
  fuentesFacturables,
  siguienteId,
  csvFacturas,
  toCent,
} from "../src/facturacion/modelo.js";
const base = () => ({
  ...nuevaFactura(),
  id: "FAC-0001",
  cliente: "Cliente de prueba",
  lineas: [
    { descripcion: "Alojamiento", cantidad: 3, precio: 95000, origen: "" },
  ],
  pagos: [],
});
const emitida = () => ({ ...base(), emitida: "2026-12-07" });
test("cálculo de descuento, impuesto y anticipo en céntimos", () => {
  const f = {
    ...base(),
    descuento: 5000,
    impuesto: 13,
    anticipo: toCent(95000),
  };
  assert.deepEqual(calcular(f), {
    subtotal: 28500000,
    descuento: 500000,
    base: 28000000,
    impuesto: 3640000,
    total: 31640000,
    pagado: 9500000,
    saldo: 22140000,
  });
});
test("redondeo de importes decimales", () => {
  const f = {
    ...base(),
    lineas: [{ descripcion: "x", cantidad: 3, precio: 0.1 }],
    impuesto: 13,
  };
  assert.equal(calcular(f).total, 34);
});
test("borrador válido e inválidos: cliente, cantidad, precio, descuento", () => {
  assert.equal(validarFactura(base()), "");
  assert.ok(validarFactura({ ...base(), cliente: " " }));
  assert.ok(
    validarFactura({
      ...base(),
      lineas: [{ descripcion: "x", cantidad: 1.2, precio: 1 }],
    }),
  );
  assert.ok(
    validarFactura({
      ...base(),
      lineas: [{ descripcion: "x", cantidad: 1, precio: 0.001 }],
    }),
  );
  assert.ok(validarFactura({ ...base(), descuento: 300000 }));
  assert.ok(validarFactura({ ...base(), anticipo: 999999999 }));
});
test("estados y pagos parciales/completos", () => {
  const f = emitida();
  assert.equal(estado(base()), "Borrador");
  assert.equal(estado(f), "Pendiente");
  assert.equal(estado({ ...f, pagos: [{ monto: 10000000 }] }), "Pago parcial");
  assert.equal(estado({ ...f, pagos: [{ monto: 28500000 }] }), "Pagada");
  assert.equal(estado({ ...f, anulada: "2026-12-07" }), "Anulada");
});
test("pago inválido: exceso, cero, referencia y borrador", () => {
  const p = { monto: 100, metodo: "Efectivo", referencia: "" };
  assert.equal(validarPago(emitida(), p), "");
  assert.ok(validarPago(emitida(), { ...p, monto: 285001 }));
  assert.ok(validarPago(emitida(), { ...p, monto: 0 }));
  assert.ok(validarPago(emitida(), { ...p, metodo: "Transferencia" }));
  assert.ok(validarPago(base(), p));
  assert.ok(
    validarPago(
      {
        ...emitida(),
        pagos: [{ monto: 100, metodo: "Tarjeta", referencia: "ABC" }],
      },
      { ...p, metodo: "Tarjeta", referencia: "abc" },
    ),
  );
});
test("anulación exige motivo y factura sin pagos", () => {
  assert.equal(validarAnulacion(emitida(), "Error de emisión"), "");
  assert.ok(validarAnulacion(emitida(), "x"));
  assert.ok(
    validarAnulacion({ ...emitida(), anticipo: 100 }, "Error de emisión"),
  );
  assert.ok(validarAnulacion(base(), "Error de emisión"));
});
test("fuentes compartidas: noches, anticipo, spa finalizado, no canceladas", () => {
  const r = {
    id: "RES-001",
    g: "María",
    a: "2026-12-07",
    s: "2026-12-10",
    e: "Confirmada",
    precio: 95000,
    pagado: 95000,
  };
  const c = {
    id: "SPA-001",
    nombre: "María",
    estado: "Finalizada",
    moneda: "CRC",
    total: 35000,
    servicios: ["Masaje"],
  };
  const s = fuentesFacturables(
    [r, { ...r, id: "RES-002", e: "Cancelada" }],
    [c, { ...c, id: "SPA-002", estado: "Confirmada" }],
  );
  assert.equal(s.length, 2);
  assert.equal(s[0].cantidad, 3);
  assert.equal(s[0].anticipo, 9500000);
  assert.equal(s[1].precio, 35000);
});
test("evita doble facturación, fuente modificada y anticipo incorrecto", () => {
  const s = {
    origen: "RES:RES-001",
    cliente: "Cliente de prueba",
    cantidad: 3,
    precio: 95000,
    anticipo: 100,
  };
  const f = {
    ...base(),
    reserva: "RES-001",
    anticipo: 100,
    lineas: [{ ...base().lineas[0], origen: s.origen }],
  };
  assert.equal(validarFactura(f, [], [s]), "");
  assert.ok(validarFactura(f, [{ ...f, id: "FAC-0002" }], [s]));
  assert.equal(
    validarFactura(f, [{ ...f, id: "FAC-0002", anulada: "2026-12-07" }], [s]),
    "",
  );
  assert.ok(validarFactura(f, [], [{ ...s, precio: 100 }]));
  assert.ok(validarFactura({ ...f, anticipo: 0 }, [], [s]));
});
test("consecutivo no reutiliza anuladas; CSV neutraliza fórmulas", () => {
  assert.equal(siguienteId([{ id: "FAC-0005", anulada: true }]), "FAC-0006");
  assert.ok(csvFacturas([{ ...base(), cliente: "=1+1" }]).includes('"\'=1+1"'));
});
