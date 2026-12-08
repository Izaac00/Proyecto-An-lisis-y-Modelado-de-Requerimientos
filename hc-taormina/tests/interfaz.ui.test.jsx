import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import Login from "../src/Login";
import { Hotel } from "../src/main";
import { USR0, fecha } from "../src/datos";

function pulsar(nombre, lugar = screen) {
  fireEvent.click(lugar.getByRole("button", { name: nombre, exact: true }));
}

function llenar(etiqueta, valor, lugar = screen) {
  fireEvent.change(lugar.getByLabelText(etiqueta, { exact: true }), {
    target: { value: valor },
  });
}
function cred(u, p) {
  fireEvent.change(screen.getByLabelText("Usuario"), { target: { value: u } });
  fireEvent.change(screen.getByLabelText("Contraseña"), {
    target: { value: p },
  });
  fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
}
function entrar(u, p) {
  render(<Hotel />);
  fireEvent.click(screen.getAllByRole("button", { name: "Iniciar sesión" })[0]);
  cred(u, p);
  return within(screen.getByRole("navigation", { name: "Menú principal" }));
}
describe("Login de Yulian", () => {
  it("válido", () => {
    const cb = vi.fn();
    render(<Login cuentas={USR0} onLogin={cb} />);
    cred("admin", "Admin123");
    expect(cb).toHaveBeenCalledWith("admin");
  });
  it("vacío: campos obligatorios", () => {
    const cb = vi.fn();
    render(<Login cuentas={USR0} onLogin={cb} />);
    expect(screen.getByLabelText("Usuario")).toBeInvalid();
    expect(screen.getByLabelText("Contraseña")).toBeInvalid();
    fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
    expect(cb).not.toHaveBeenCalled();
  });
  it("bloquea tres intentos", () => {
    const cb = vi.fn();
    render(<Login cuentas={USR0} onLogin={cb} />);
    for (let i = 0; i < 3; i++) cred("admin", "incorrecta");
    expect(screen.getByRole("alert")).toHaveTextContent("Acceso bloqueado");
    expect(screen.getByRole("button", { name: "Ingresar" })).toBeDisabled();
    expect(cb).not.toHaveBeenCalled();
  });
  it("rechaza cuenta inactiva", () => {
    const cb = vi.fn();
    render(<Login cuentas={USR0} onLogin={cb} />);
    cred("inventario", "Inv123");
    expect(screen.getByRole("alert")).toHaveTextContent("inactiva");
    expect(cb).not.toHaveBeenCalled();
  });
});
describe("Menú real por rol", () => {
  it("administrador: ocho módulos y dashboard", () => {
    const nav = entrar("admin", "Admin123");
    expect(nav.getAllByRole("button")).toHaveLength(9);
    expect(
      nav.getByRole("button", { name: "Proveedores y compras" }),
    ).toBeVisible();
  });
  it("recepción", () => {
    const nav = entrar("recepcion", "Recep123");
    expect(nav.getByRole("button", { name: "Facturación" })).toBeVisible();
    expect(
      nav.queryByRole("button", { name: "Proveedores y compras" }),
    ).toBeNull();
  });
  it("mantenimiento", () => {
    const nav = entrar("mantenimiento", "Mant123");
    expect(nav.getAllByRole("button")).toHaveLength(2);
    expect(nav.queryByRole("button", { name: "Facturación" })).toBeNull();
  });
  it("huésped", () => {
    const nav = entrar("huesped", "Huesped123");
    expect(nav.getByRole("button", { name: "Mi estadía" })).toBeVisible();
    expect(nav.queryByRole("button", { name: "Facturación" })).toBeNull();
  });
  it("proveedor vacío no se registra", () => {
    const nav = entrar("admin", "Admin123");
    fireEvent.click(nav.getByRole("button", { name: "Proveedores y compras" }));
    expect(screen.getByLabelText("Nombre", { exact: true })).toBeInvalid();
    fireEvent.click(screen.getByRole("button", { name: "Guardar proveedor" }));
    expect(
      screen.queryByText("Registro guardado:", { exact: false }),
    ).toBeNull();
  });
  it("cargo vacío no se registra", () => {
    const nav = entrar("admin", "Admin123");
    pulsar("Facturación", nav);
    pulsar("Cargos internos");
    pulsar("Registrar cargo");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Debe seleccionar una reserva",
    );
    expect(screen.getByLabelText("Reserva con estadía activa")).toBeInvalid();
  });
});

describe("Flujos para la demostración", () => {
  it("factura un cargo de una estadía y registra un pago parcial", () => {
    const nav = entrar("admin", "Admin123");
    pulsar("Facturación", nav);
    pulsar("Cargos internos");
    llenar("Reserva con estadía activa", "RES-005");
    llenar("Servicio del hotel", "SVC-003");
    llenar("Fecha del cargo", fecha(1));
    pulsar("Registrar cargo");
    expect(screen.getByRole("alert")).toHaveTextContent("no sea futura");

    llenar("Fecha del cargo", fecha());
    llenar("Cantidad", "2");
    pulsar("Registrar cargo");
    const cargo = within(screen.getByRole("row", { name: /CAR:0001/ }));
    expect(cargo.getByText(/RES-005 · Habitación 102/)).toBeVisible();
    expect(cargo.getByText("Pendiente")).toBeVisible();
    fireEvent.click(cargo.getByRole("checkbox"));
    pulsar("Facturar cargos seleccionados");
    expect(screen.getByText(/Reserva vinculada: RES-005/)).toBeVisible();
    expect(screen.getByDisplayValue("Traslado al aeropuerto")).toBeVisible();
    pulsar("Guardar borrador");
    pulsar("Emitir factura");
    pulsar("Registrar pago");
    llenar("Monto (₡)", "10000");
    pulsar("Confirmar pago");
    expect(screen.getByText("Pago parcial")).toBeVisible();
  });

  it("conserva las unidades rechazadas en la recepción y solo suma las aceptadas", () => {
    const nav = entrar("admin", "Admin123");
    pulsar("Proveedores y compras", nav);
    pulsar("Cotizaciones");
    llenar("Proveedor", "PRV-01");
    llenar("Producto", "INV-0087");
    llenar("Cantidad", "10");
    llenar("Precio unitario CRC", "6300");
    pulsar("Registrar cotización");
    pulsar("Generar orden");
    llenar("Referencia de entrega", "Guía 41");
    llenar("Cantidad aceptada", "11");
    pulsar("Confirmar recepción");
    expect(screen.getByRole("alert")).toHaveTextContent(
      /excede el saldo pendiente de 10/,
    );

    llenar("Cantidad aceptada", "8");
    llenar("Cantidad rechazada", "2");
    pulsar("Confirmar recepción");
    expect(screen.getByText(/8 de 10 aceptadas · Parcial/)).toBeVisible();
    expect(
      screen.getByText(/8 aceptadas · 2 rechazadas · Guía 41/),
    ).toBeVisible();
    pulsar("Inventario", nav);
    const producto = screen.getByRole("row", { name: /INV-0087/ });
    expect(within(producto).getByText("26")).toBeVisible();
  });
});
