// Título y enlace de cada nota, para que los avisos digan dónde comentaron.
import { notasPublicadas } from '../../../lib/notas';
export async function GET() {
  const notas = Object.fromEntries((await notasPublicadas()).map((n) => [n.id, { titulo: n.titulo, enlace: `/prueba/notas/${n.id}/` }]));
  return Response.json({ 'nota-ejemplo': { titulo: 'Nota de ejemplo', enlace: '/prueba/nota-ejemplo/' }, ...notas });
}
