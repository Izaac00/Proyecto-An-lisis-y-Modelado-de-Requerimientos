import { test } from "node:test";
import assert from "node:assert/strict";
import {
  nuevaFactura,
  validarFactura,
  calcular,
} from "../src/facturacion/modelo.js";
const cargos = [
  {
    origen: "CAR:0001",
    cliente: "María",
    titular: "HUE-001",
    descripcion: "Restaurante",
    cantidad: 1,
    precio: 5000,
  },
  {
    origen: "CAR:0002",
    cliente: "María",
    titular: "HUE-001",
    descripcion: "Lavandería",
    cantidad: 2,
    precio: 1000,
  },
];
const f = {
  ...nuevaFactura(),
  cliente: "María",
  titular: "HUE-001",
  lineas: cargos,
};
test("agrupa cargos independientes", () => {
  assert.equal(validarFactura(f, [], cargos), "");
  assert.equal(calcular(f).total, 700000);
});
test("cargo reservado por borrador no se duplica", () => {
  assert.notEqual(validarFactura(f, [{ ...f, id: "FAC-0001" }], cargos), "");
});
test("cargo liberado al anular", () => {
  assert.equal(
    validarFactura(
      f,
      [{ ...f, id: "FAC-0001", anulada: "2026-12-07" }],
      cargos,
    ),
    "",
  );
});

test("un cargo de estadía conserva su reserva aunque se facture sin el hospedaje", () => {
  const cargo = { ...cargos[0], reserva: "RES-005" };
  const factura = { ...f, reserva: cargo.reserva, lineas: [cargo] };

  assert.equal(validarFactura(factura, [], [cargo]), "");
  assert.ok(validarFactura({ ...factura, reserva: "RES-006" }, [], [cargo]));
  assert.ok(validarFactura({ ...factura, anticipo: 10 }, [], [cargo]));
});
