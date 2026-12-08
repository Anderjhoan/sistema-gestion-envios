export default function EstadoTabla({ colSpan = 1, titulo, detalle, accion }) {
  return (
    <tr>
      <td colSpan={colSpan}>
        <div className="estado-tabla">
          <strong>{titulo}</strong>
          {detalle && <span className="texto-suave">{detalle}</span>}
          {accion}
        </div>
      </td>
    </tr>
  );
}
