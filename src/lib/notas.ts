import { getCollection, type CollectionEntry } from 'astro:content';

export type Nota = CollectionEntry<'notas'>;
export type Autora = CollectionEntry<'autoras'>;

/** Notas publicadas (sin borradores), de la más nueva a la más vieja. */
export async function notasPublicadas(): Promise<Nota[]> {
  const todas = await getCollection('notas', (n) => !n.data.borrador);
  return todas.sort((a, b) => b.data.fecha.getTime() - a.data.fecha.getTime());
}

/** Busca la autora a partir del valor que guarda Pages CMS (ruta o nombre de archivo). */
export async function autoraDe(nota: Nota): Promise<Autora | undefined> {
  const ref = nota.data.autora;
  if (!ref) return undefined;
  const id = ref.split('/').pop()!.replace(/\.md$/, '');
  const autoras = await getCollection('autoras');
  return autoras.find((a) => a.id === id);
}

export function fechaBonita(d: Date): string {
  return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function iniciales(nombre: string): string {
  return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}

/** Minutos de lectura aproximados (unas 200 palabras por minuto), sin contar etiquetas HTML. */
export function minutosLectura(nota: Nota): number {
  const texto = (nota.body ?? '').replace(/<[^>]+>/g, ' ').replace(/[#*_>`\[\]()!-]/g, ' ');
  const palabras = texto.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(palabras / 200));
}

/** La nota destacada: la más nueva marcada como destacada en el CMS o, si no hay, la más nueva. */
export function elegirDestacada(notas: Nota[]): Nota | undefined {
  return notas.find((n) => n.data.destacada) ?? notas[0];
}

/** Notas para «Sigue leyendo»: primero las de la misma categoría, luego las más nuevas. */
export function relacionadas(nota: Nota, todas: Nota[], cuantas = 3): Nota[] {
  const otras = todas.filter((n) => n.id !== nota.id);
  const misma = otras.filter((n) => nota.data.categoria && n.data.categoria === nota.data.categoria);
  const resto = otras.filter((n) => !misma.includes(n));
  return [...misma, ...resto].slice(0, cuantas);
}
