// Datos de prueba preparados por Orlando.
export const USERS = [
  {
    u: "admin",
    p: "Admin123",
    n: "Administrador del sistema",
    r: "Administrador",
  },
  { u: "recepcion", p: "Recep123", n: "Personal de recepción", r: "Usuario" },
];
// c es el código, a el artículo, k la categoría, z el área, x la existencia y m el mínimo.
export const INV = [
  {
    c: "INV-0012",
    a: "Toallas blancas",
    k: "Lencería",
    z: "Habitaciones",
    x: 420,
    m: 150,
  },
  {
    c: "INV-0087",
    a: "Café en grano",
    k: "Alimentos",
    z: "Restaurante",
    x: 18,
    m: 40,
  },
  {
    c: "INV-0231",
    a: "Detergente industrial",
    k: "Limpieza",
    z: "Lavandería",
    x: 25,
    m: 30,
  },
  { c: "INV-0305", a: "Aceite de masaje", k: "Spa", z: "Spa", x: 60, m: 20 },
  {
    c: "INV-0412",
    a: "Bombillos LED",
    k: "Mantenimiento",
    z: "Mantenimiento",
    x: 140,
    m: 50,
  },
  {
    c: "INV-0520",
    a: "Botellas de agua",
    k: "Bebidas",
    z: "Bar",
    x: 35,
    m: 100,
  },
];
export const lowStock = (i) => i.activo !== false && i.x <= i.m;
export const INC0 = [
  {
    id: "INC-001",
    l: "Habitación 204",
    d: "Aire acondicionado no enfría",
    p: "Alta",
    e: "Abierto",
  },
  {
    id: "INC-002",
    l: "Spa",
    d: "Fuga en la regadera 2",
    p: "Media",
    e: "En reparación",
  },
  {
    id: "INC-003",
    l: "Salón de eventos",
    d: "Cambiar lámparas",
    p: "Baja",
    e: "Finalizado",
  },
];
export const USR0 = [
  { u: "admin", n: "Administrador del sistema", r: "Administrador", a: true },
  { u: "recepcion", n: "Personal de recepción", r: "Recepción", a: true },
  {
    u: "mantenimiento",
    n: "Técnico de mantenimiento",
    r: "Mantenimiento",
    a: true,
  },
  { u: "inventario", n: "Encargado de inventario", r: "Inventario", a: false },
].map((cuenta, indice) => ({
  ...cuenta,
  id: "USR-" + String(indice + 1).padStart(4, "0"),
  identificacion: "1-0000-100" + (indice + 1),
  correo: cuenta.u + "@example.com",
}));
export const IA = [
  ["Ocupación prevista, próximos 7 días", "82 % (margen ±6 %)"],
  ["Consumo previsto de toallas, 30 días", "Unas 430 unidades"],
  ["Posible faltante: café en grano", "En unos 6 días"],
  ["Consumo atípico: detergente industrial", "35 % sobre lo habitual"],
];
export const FAC0 = [
  {
    id: "FAC-0001",
    h: "María Soto",
    c: "Hospedaje, 3 noches",
    m: 285000,
    e: "Pagada",
  },
  {
    id: "FAC-0002",
    h: "Andrés Vargas",
    c: "Spa y restaurante",
    m: 96500,
    e: "Pendiente",
  },
  {
    id: "FAC-0003",
    h: "Lucía Mora",
    c: "Alquiler de salón",
    m: 150000,
    e: "Pendiente",
  },
];
export const PROV = [
  { id: "PRV-01", n: "Distribuidora La Central", cat: "Alimentos", dias: 3 },
  { id: "PRV-02", n: "Lencería Hotelera CR", cat: "Lencería", dias: 7 },
  { id: "PRV-03", n: "Química del Valle", cat: "Limpieza", dias: 5 },
];
export const ORD0 = [
  {
    id: "OC-001",
    p: "Lencería Hotelera CR",
    a: "Toallas blancas",
    q: 200,
    e: "Recibida",
  },
];

export function fecha(dias = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}

export const HABITACIONES = [
  { numero: "101", tipo: "Deluxe" },
  { numero: "102", tipo: "Deluxe" },
  { numero: "103", tipo: "Deluxe" },
  { numero: "201", tipo: "Premium" },
  { numero: "202", tipo: "Premium" },
  { numero: "204", tipo: "Premium", bloqueada: true },
  { numero: "301", tipo: "Junior Suite" },
  { numero: "302", tipo: "Junior Suite" },
  { numero: "401", tipo: "Master Suite" },
  { numero: "501", tipo: "Royal Suite" },
];

export const HUESPEDES = [
  { nombre: "María Soto", correo: "maria@example.com", telefono: "8888 1001" },
  {
    nombre: "Andrés Vargas",
    correo: "andres@example.com",
    telefono: "8888 1002",
  },
  { nombre: "Lucía Mora", correo: "lucia@example.com", telefono: "8888 1003" },
  { nombre: "Diego Rojas", correo: "diego@example.com", telefono: "8888 1004" },
];

export const RES0 = [
  {
    id: "RES-001",
    g: "María Soto",
    numero: "101",
    t: "Deluxe",
    a: fecha(1),
    s: fecha(4),
    e: "Confirmada",
  },
  {
    id: "RES-002",
    g: "Andrés Vargas",
    numero: "301",
    t: "Junior Suite",
    a: fecha(2),
    s: fecha(3),
    e: "Confirmada",
  },
  {
    id: "RES-003",
    g: "Lucía Mora",
    numero: "401",
    t: "Master Suite",
    a: fecha(3),
    s: fecha(8),
    e: "Confirmada",
  },
  {
    id: "RES-004",
    g: "Diego Rojas",
    numero: "501",
    t: "Royal Suite",
    a: fecha(5),
    s: fecha(7),
    e: "Cancelada",
  },
  // Esta estadía permite practicar el registro de un cargo al abrir el sistema.
  {
    id: "RES-005",
    g: "María Soto",
    titular: "HUE-001",
    numero: "102",
    t: "Deluxe",
    a: fecha(-1),
    s: fecha(1),
    e: "En estadía",
    llegada: fecha(-1) + "T15:00",
  },
];

export const TRATAMIENTOS = [
  { nombre: "Masaje de espalda", minutos: 35 },
  { nombre: "Masaje facial", minutos: 50 },
];
export const HORARIO = { cupos: 2, inicio: "09:00", fin: "18:00" };
export const CITAS = [
  {
    id: "SPA-001",
    nombre: "María Soto",
    dia: fecha(1),
    hora: "10:00",
    servicios: ["Masaje facial"],
    minutos: 50,
    estado: "Confirmada",
  },
  {
    id: "SPA-002",
    nombre: "Daniela Castro",
    dia: fecha(1),
    hora: "10:00",
    servicios: ["Masaje de espalda"],
    minutos: 35,
    estado: "Confirmada",
  },
  {
    id: "SPA-003",
    nombre: "Andrés Vargas",
    dia: fecha(-1),
    hora: "14:00",
    servicios: ["Masaje facial"],
    minutos: 50,
    estado: "Finalizada",
  },
  {
    id: "SPA-004",
    nombre: "Lucía Mora",
    dia: fecha(),
    hora: "15:30",
    servicios: ["Masaje de espalda"],
    minutos: 35,
    estado: "Confirmada",
  },
];
export const ESPACIOS = [
  { nombre: "Salón Taormina", capacidad: 80 },
  { nombre: "Terraza", capacidad: 40 },
  { nombre: "Sala ejecutiva", capacidad: 16 },
];
export const EVENTOS = [
  {
    id: "EVT-001",
    nombre: "Lucía Mora",
    correo: "lucia@example.com",
    referencia: "RES-003",
    evento: "Desayuno empresarial",
    dia: fecha(3),
    hora: "08:00",
    fin: "11:00",
    espacios: ["Salón Taormina"],
    personas: 45,
    extras: "Proyector, café y repostería",
    estado: "Programado",
  },
];
export const VIAJES = [
  {
    id: "TRA-001",
    referencia: "RES-001",
    nombre: "María Soto",
    dia: fecha(1),
    hora: "12:00",
    origen: "Aeropuerto Juan Santamaría",
    destino: "Hotel Taormina",
    personas: 2,
    estado: "Pendiente",
  },
];

// Tarifas de ejemplo por tipo de habitación.
export const TARIFAS = {
  Deluxe: 95000,
  Premium: 120000,
  "Junior Suite": 150000,
  "Master Suite": 195000,
  "Royal Suite": 260000,
};
HABITACIONES.forEach((h) =>
  Object.assign(h, {
    capacidad: h.tipo === "Deluxe" ? 2 : h.tipo === "Premium" ? 3 : 4,
    habilitada: true,
    estado: h.bloqueada
      ? "Fuera de servicio"
      : RES0.some((r) => r.numero === h.numero && r.e === "En estadía")
        ? "Ocupada"
        : "Lista",
    motivo: h.bloqueada ? "Reparación de aire acondicionado" : "",
    hasta: h.bloqueada ? fecha(3) : "",
  }),
);
HUESPEDES.forEach((p, i) =>
  Object.assign(p, {
    id: "HUE-00" + (i + 1),
    tipo: "Cédula nacional",
    pais: "Costa Rica",
    documento: "1-0000-000" + (i + 1),
    telefono: p.telefono.replace(" ", "-"),
  }),
);
RES0.forEach((r, i) =>
  Object.assign(r, {
    titular: r.titular || HUESPEDES[i].id,
    personas: 1,
    acompanantes: [],
    canal: "Recepción",
    tarifa: "Flexible",
    precio: TARIFAS[r.t],
    pagado: i === 0 ? 95000 : 0,
  }),
);
TRATAMIENTOS.forEach((s, i) =>
  Object.assign(s, {
    id: "SER-00" + (i + 1),
    precio: i ? 35000 : 25000,
    moneda: "CRC",
    activo: true,
    descripcion: i
      ? "Cuidado facial y relajación"
      : "Masaje relajante de espalda",
  }),
);
CITAS.forEach((c, i) =>
  Object.assign(c, {
    personas: 1,
    canal: "Presencial",
    correo:
      HUESPEDES.find((h) => h.nombre === c.nombre)?.correo ||
      "daniela@example.com",
    telefono: "8888-100" + (i + 1),
    total: c.minutos === 50 ? 35000 : 25000,
    moneda: "CRC",
    referencia: i === 0 ? "RES-001" : "",
  }),
);
INV.forEach((p, i) =>
  Object.assign(p, {
    activo: true,
    unidad: ["Unidad", "kg", "Litro", "Frasco", "Unidad", "Unidad"][i],
    costo: [4200, 6300, 2300, 8000, 1100, 500][i],
  }),
);
export const VEHICULOS = [
  { nombre: "Sedán 01", plazas: 4 },
  { nombre: "Microbús 02", plazas: 12 },
];
export const EQUIPOS = [
  { nombre: "Proyector", cantidad: 2 },
  { nombre: "Micrófono", cantidad: 6 },
  { nombre: "Pantalla", cantidad: 3 },
];

// Estas estimaciones son de ejemplo y se muestran en Inventario.
export const PROYECCIONES = {
  "INV-0012": { rotacion: "Media", mes: 430, dias: 29 },
  "INV-0087": { rotacion: "Alta", mes: 90, dias: 6 },
  "INV-0231": { rotacion: "Alta", mes: 45, dias: 17, atipico: true },
  "INV-0305": { rotacion: "Baja", mes: 12, dias: 150 },
};
