import { useState } from "react";
import { IA } from "./datos";
import { Barra, Filtro, Tabla } from "./servicios/Comun";

// Estas notas explican qué tan precisas son las cifras de ejemplo.
const DETALLES = [
  {
    area: "Alojamiento",
    nota: "El ejemplo incluye un margen de ±6 %. La ocupación real puede variar.",
  },
  {
    area: "Inventario",
    nota: "Consumo aproximado. Intervalo de incertidumbre no disponible.",
  },
  {
    area: "Inventario",
    nota: "El plazo cambia con el ritmo de consumo y las reposiciones. Sin intervalo validado.",
  },
  {
    area: "Inventario",
    nota: "Desviación ilustrativa respecto del consumo habitual. Requiere revisión.",
  },
];

export default function Predicciones() {
  const [area, filtrar] = useState("");
  const filas = IA.map(([indicador, estimacion], i) => ({
    indicador,
    estimacion,
    ...DETALLES[i],
  })).filter((p) => !area || p.area === area);

  return (
    <div className="hotel">
      <section className="card">
        <Barra titulo="Estimaciones del hotel" cantidad={filas.length}>
          <Filtro
            todos="Todas las áreas"
            opciones={["Alojamiento", "Inventario"]}
            valor={area}
            cambiar={filtrar}
          />
        </Barra>
        <p className="nota-predictiva">
          <strong>Cómo interpretar las cifras</strong>
          <br />
          Son estimaciones de demostración. Su precisión depende del historial
          disponible. La tabla indica el margen cuando el ejemplo lo
          proporciona.
        </p>
        <Tabla
          columnas={["Área", "Indicador", "Estimación", "Incertidumbre"]}
          filas={filas.map((p) => [
            p.area,
            p.indicador,
            p.estimacion,
            p.nota || "Medida de incertidumbre no disponible.",
          ])}
        />
      </section>
    </div>
  );
}
