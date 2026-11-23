import { getCollection } from 'astro:content';

// Las notas se escriben en WordPress.com (aquelarrenotas.wordpress.com) y la web las lee
// al construirse, con la API pública. Ese WordPress está oculto de Google: solo cuenta aquelarregg.com.
// La web se reconstruye cada hora (ver .github/workflows/deploy.yml) para recoger notas nuevas.
const SITIO_WP = 'aquelarrenotas.wordpress.com';
const API = `https://public-api.wordpress.com/rest/v1.1/sites/${SITIO_WP}/posts`;
const CAMPOS = 'ID,slug,title,date,modified,excerpt,content,featured_image,categories,tags,author,sticky';
const SIN_CATEGORIA = new Set(['uncategorized', 'sin-categoria']);

export interface AutoraNota {
  nombre: string;
  usuario?: string | null;
  foto?: string | null;
}

export interface Nota {
  id: string; // slug de WordPress, va en la URL
  titulo: string;
  fecha: Date;
  modificada: Date;
  categoria?: string;
  etiquetas: string[];
  resumen?: string;
  portada?: string;
  destacada: boolean; // «Fijar en la parte superior del blog» en WordPress
  html: string;
  autora: AutoraNota;
}

interface PostWP {
  ID: number;
  slug: string;
  title: string;
  date: string;
  modified: string;
  excerpt: string;
  content: string;
  featured_image: string;
  categories: Record<string, { name: string; slug: string }>;
  tags: Record<string, { name: string; slug: string }>;
  author: { name: string; login: string; avatar_URL: string };
  sticky: boolean;
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', laquo: '«', raquo: '»' };

/** Quita etiquetas HTML y decodifica entidades (&#8217;, &amp;…) de títulos y resúmenes de WordPress. */
export function textoPlano(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

async function traerTodas(): Promise<PostWP[]> {
  const posts: PostWP[] = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${API}?number=100&page=${page}&status=publish&fields=${CAMPOS}`);
    // Si WordPress falla, que falle la construcción: así sigue publicada la versión anterior
    // en vez de una web sin notas.
    if (!res.ok) throw new Error(`No se pudieron leer las notas de WordPress (${res.status})`);
    const data = (await res.json()) as { found: number; posts: PostWP[] };
    posts.push(...data.posts);
    if (data.posts.length === 0 || posts.length >= data.found) return posts;
  }
}

let cache: Promise<Nota[]> | undefined;

/** Notas publicadas en WordPress, de la más nueva a la más vieja. */
export function notasPublicadas(): Promise<Nota[]> {
  cache ??= (async () => {
    const [posts, autoras] = await Promise.all([traerTodas(), getCollection('autoras')]);
    // Si el nombre en WordPress coincide con una autora de Pages CMS, se usan su foto y su nick de la web.
    const buscarAutora = (nombre: string) =>
      autoras.find((a) => a.data.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());

    return posts
      .map((p): Nota => {
        const categoria = Object.values(p.categories ?? {}).find((c) => !SIN_CATEGORIA.has(c.slug))?.name;
        const resumen = textoPlano(p.excerpt ?? '');
        const local = buscarAutora(p.author.name);
        return {
          id: p.slug,
          titulo: textoPlano(p.title),
          fecha: new Date(p.date),
          modificada: new Date(p.modified),
          categoria: categoria ? textoPlano(categoria) : undefined,
          etiquetas: Object.values(p.tags ?? {}).map((t) => textoPlano(t.name)),
          resumen: resumen || undefined,
          portada: p.featured_image || undefined,
          destacada: p.sticky,
          html: p.content,
          autora: {
            nombre: local?.data.nombre ?? p.author.name,
            usuario: local?.data.usuario,
            foto: local?.data.foto || p.author.avatar_URL?.replace(/\?.*$/, '?s=96&d=mp') || null,
          },
        };
      })
      .sort((a, b) => b.fecha.getTime() - a.fecha.getTime());
  })();
  return cache;
}

export function fechaBonita(d: Date): string {
  return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function iniciales(nombre: string): string {
  return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}

/** Minutos de lectura aproximados (unas 200 palabras por minuto). */
export function minutosLectura(nota: Nota): number {
  const palabras = textoPlano(nota.html).split(' ').filter(Boolean).length;
  return Math.max(1, Math.round(palabras / 200));
}

/** La nota destacada: la más nueva fijada arriba en WordPress o, si no hay, la más nueva. */
export function elegirDestacada(notas: Nota[]): Nota | undefined {
  return notas.find((n) => n.destacada) ?? notas[0];
}

/** Notas para «Sigue leyendo»: primero las de la misma categoría, luego las más nuevas. */
export function relacionadas(nota: Nota, todas: Nota[], cuantas = 3): Nota[] {
  const otras = todas.filter((n) => n.id !== nota.id);
  const misma = otras.filter((n) => nota.categoria && n.categoria === nota.categoria);
  const resto = otras.filter((n) => !misma.includes(n));
  return [...misma, ...resto].slice(0, cuantas);
}
