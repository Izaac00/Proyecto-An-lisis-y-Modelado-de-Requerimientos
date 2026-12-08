import { useState } from "react";
import { HUESPEDES } from "./datos";
import { useDatos, Bitacora, anotar } from "./servicios/Comun";
import Spa from "./servicios/Spa";
import Servicios from "./servicios/Servicios";
import Huespedes from "./servicios/Huespedes";
import Alojamiento from "./servicios/Alojamiento";

const secciones = {
  Habitaciones: "M3 19V5m0 11h18v3m0-3v-4a3 3 0 0 0-3-3h-7v7M3 12h8M5 9h3",
  Huéspedes:
    "M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a4 4 0 0 1 0 7m2 4q4 1 4 6",
  Spa: "M12 20Q2 20 2 9q10 1 10 11Zm0 0Q22 20 22 9q-10 1-10 11ZM7 10q1-4 5-8 4 4 5 8",
  Eventos: "M3 6h18v15H3ZM7 3v6m10-6v6M3 11h18m-14 5h3m4 0h3",
  Transporte: "M3 17h18v-6l-3-6H6l-3 6Zm0-6h18M6 14h2m8 0h2M5 17v3m14-3v3",
};

export default function Reservas({ res, setRes, admin }) {
  const [vista, elegirSeccion] = useState("Habitaciones");
  const [personas, guardarHuespedes] = useDatos(setRes, "personas", HUESPEDES);
  // Todas las secciones escriben en la misma bitácora de reservas.
  const autor = admin ? "admin" : "recepcion";
  const log = (id, accion, detalle, canal = autor) =>
    anotar(setRes, "HRS", canal, id, accion, detalle);
  const props = { res, setRes, admin, personas, sesion: setRes, log };
  return (
    <div className="hotel">
      <nav className="pestanas" aria-label="Reservas y servicios">
        {Object.entries(secciones).map(([nombre, dibujo]) => (
          <button
            key={nombre}
            aria-pressed={vista === nombre}
            onClick={() => elegirSeccion(nombre)}
          >
            <svg
              aria-hidden="true"
              width="19"
              height="19"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            >
              <path d={dibujo} />
            </svg>
            {nombre}
          </button>
        ))}
        {admin && (
          <button
            aria-pressed={vista === "Bitácora"}
            onClick={() => elegirSeccion("Bitácora")}
          >
            Bitácora
          </button>
        )}
      </nav>
      <datalist id="personasHotel">
        {personas.map((p) => (
          <option value={p.nombre} key={p.id}>
            {p.id}
          </option>
        ))}
      </datalist>
      {vista === "Habitaciones" && (
        <Alojamiento {...props} guardarPersonas={guardarHuespedes} />
      )}
      {vista === "Huéspedes" && (
        <Huespedes {...props} guardar={guardarHuespedes} />
      )}
      {vista === "Spa" && <Spa {...props} />}
      {["Eventos", "Transporte"].includes(vista) && (
        <Servicios key={vista} vista={vista} {...props} />
      )}
      {admin && vista === "Bitácora" && (
        <Bitacora sesion={setRes} modulo="HRS" />
      )}
    </div>
  );
}
