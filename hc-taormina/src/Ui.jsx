// Formato de montos, estados y tablas que usan varios módulos.
const colones = new Intl.NumberFormat("es-CR", {
  style: "currency",
  currency: "CRC",
});
export const crc = (valor) => colones.format(valor);

export function Bd({ t }) {
  return <span className="estado">{t}</span>;
}

export function T({ h, rows }) {
  return (
    <div className="tabla-contenedor">
      <table>
        <thead>
          <tr>
            {h.map((titulo, i) => (
              <th key={i} scope="col">
                {titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((fila, i) => (
            <tr key={i}>
              {fila.map((celda, j) => (
                <td key={j}>{celda}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
