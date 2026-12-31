import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Autoras y eventos se editan desde Pages CMS (ver .pages.yml).
// Las notas se escriben en WordPress.com y se leen en src/lib/notas.ts.

const autoras = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/autoras' }),
  schema: z.object({
    nombre: z.string(),
    usuario: z.string().optional().nullable(),
    rol: z.string().optional().nullable(),
    foto: z.string().optional().nullable(),
    enlace: z.string().optional().nullable(),
    // Reverso de la carta en Nosotras. Sin esto, la carta no se voltea.
    reverso: z.array(z.object({ t: z.string(), d: z.string() })).optional().nullable(),
  }),
});

// Eventos, torneos y activaciones: alimentan el álbum de «Lo que hemos hecho» y cada uno tiene su página.
const eventos = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/eventos' }),
  schema: z.object({
    nombre: z.string(),
    fecha: z.coerce.date(),
    soloAnio: z.boolean().optional().default(false),
    cifra: z.string().optional().nullable(),
    cifraTexto: z.string().optional().nullable(),
    tipo: z.enum(['Evento', 'Torneo', 'Activación', 'Charla', 'Contenido']),
    lugar: z.string().optional().nullable(),
    ciudad: z.string().optional().nullable(),
    resumen: z.string().optional().nullable(),
    portada: z.string().optional().nullable(),
    fotos: z.array(z.string()).optional().nullable(),
    // Lo que vuelve especial una página de evento (modelo: vct-americas-2024). Todo es opcional: lo que falte no sale.
    cabecera: z.string().optional().nullable(), // foto horizontal grande, arriba, con el nombre encima
    con: z.array(z.string()).optional().nullable(), // con quién se hizo
    momentosTitulo: z.string().optional().nullable(),
    momentos: z.array(z.object({ titulo: z.string(), texto: z.string(), media: z.string(), alt: z.string() })).optional().nullable(), // media: foto .webp o clip .mp4 mudo con su .webp al lado
    // id: video de YouTube (lo que va después de «v=»). archivo: video corto subido a public/media/cortos, con su portada .webp al lado.
    videos: z.array(z.object({ id: z.string().regex(/^[\w-]{11}$/).optional().nullable(), archivo: z.string().endsWith('.mp4').optional().nullable(), titulo: z.string(), vertical: z.boolean().optional() }).refine((v) => v.id || v.archivo, 'Falta el código de YouTube o el archivo')).optional().nullable(),
    destacado: z.number().optional().nullable(), // 1, 2, 3: el puesto en que abre «Lo que hemos hecho». Vacío: va con los demás.
    borrador: z.boolean().optional().default(false),
  }),
});

// Cartas del mercadillo de «Comunidad»: creadoras, cosplayers y tiendas. Solo salen las aprobadas.
const cartas = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/cartas' }),
  schema: z.object({
    nick: z.string(),
    clase: z.enum(['Creadora', 'Cosplayer', 'Tienda']),
    hace: z.string().optional().nullable(),
    ciudad: z.string().optional().nullable(),
    pais: z.string().optional().nullable(),
    foto: z.string().optional().nullable(),
    enlace: z.string().optional().nullable(),
    productos: z.array(z.object({ nombre: z.string(), precio: z.string().optional().nullable(), foto: z.string().optional().nullable() })).optional().nullable(),
    brujaDelMes: z.boolean().optional().default(false),
    aprobada: z.boolean().optional().default(false),
  }),
});

export const collections = { autoras, eventos, cartas };
