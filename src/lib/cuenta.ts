// Sesión de la web con Supabase (login con Discord o con correo). Todo corre en el navegador.
// La clave «publishable» es pública a propósito: lo que protege los datos son las reglas (RLS) de la base.
// OJO: esto solo dice QUIÉN entró. El nivel (bruja, maestra) lo debe comprobar el servidor, nunca esta página.
import type { SupabaseClient, User } from '@supabase/supabase-js';

const URL_BASE = 'https://uzqbgpirtvxwqgrerhnq.supabase.co';
const CLAVE = 'sb_publishable_MxUadoNKCOQF-77ZUfLmHQ_h46SJdQm';
const GUARDADO = 'aql-sesion';

export interface Persona { nick: string; foto: string | null; conDiscord: boolean }

let cliente: Promise<SupabaseClient> | undefined;
let actual: Persona | null = null;
// Mientras se cambia la contraseña ya hay sesión, pero no se anuncia hasta terminar.
let callado = false;
const oyentes = new Set<(p: Persona | null) => void>();

const persona = (u: User): Persona => {
  const m = u.user_metadata ?? {};
  const foto = typeof m.avatar_url === 'string' && m.avatar_url.startsWith('https://') ? m.avatar_url : null;
  return { nick: String(m.nick || m.custom_claims?.global_name || m.full_name || m.name || 'Polilla'), foto, conDiscord: (u.app_metadata?.providers ?? []).includes('discord') };
};

// La librería se descarga solo cuando hace falta, para que la web siga cargando rápido.
const conectar = () => (cliente ??= import('@supabase/supabase-js').then(({ createClient }) => {
  const c = createClient(URL_BASE, CLAVE, { auth: { flowType: 'pkce', storageKey: GUARDADO } });
  c.auth.onAuthStateChange((_evento, sesion) => {
    actual = sesion ? persona(sesion.user) : null;
    if (!callado) oyentes.forEach((f) => f(actual));
  });
  return c;
}).catch((e) => { cliente = undefined; throw e; }));

/** Avisa ahora y cada vez que alguien entra o sale. */
export const alCambiar = (f: (p: Persona | null) => void) => { oyentes.add(f); f(actual); };

/** Retoma la sesión guardada o termina la entrada al volver de Discord. Devuelve true si la entrada falló. */
export async function retomar(): Promise<boolean> {
  const q = new URLSearchParams(location.search);
  const fallo = q.has('error') || new URLSearchParams(location.hash.slice(1)).has('error');
  if (fallo) { history.replaceState(null, '', location.pathname); return true; }
  let guardada = false;
  try { guardada = localStorage.getItem(GUARDADO) !== null; } catch {}
  if (!guardada && !q.has('code')) return false;
  const { data } = await (await conectar()).auth.getSession();
  return q.has('code') && !data.session;
}

/** Va a Discord y vuelve a la misma página. */
export async function entrarConDiscord(volverA = location.pathname) {
  const { error } = await (await conectar()).auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: location.origin + volverA } });
  if (error) throw error;
}

/** Suma el Discord a una cuenta que entró con correo. */
export async function conectarDiscord() {
  const { error } = await (await conectar()).auth.linkIdentity({ provider: 'discord', options: { redirectTo: location.origin + location.pathname } });
  if (error) throw error;
}

// Correo y contraseña. Se confirma con un código y no con un enlace: así sirve aunque abran el correo en otro dispositivo.
export async function crearConCorreo(email: string, password: string) {
  const { error } = await (await conectar()).auth.signUp({ email, password, options: { data: { acepto_politica: new Date().toISOString() } } });
  if (error) throw error;
}
export async function entrarConCorreo(email: string, password: string) {
  const { error } = await (await conectar()).auth.signInWithPassword({ email, password });
  if (error) throw error;
}
export async function confirmarCorreo(email: string, token: string) {
  const { error } = await (await conectar()).auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
}
export async function reenviarCodigo(email: string) {
  const { error } = await (await conectar()).auth.resend({ type: 'signup', email });
  if (error) throw error;
}
export async function pedirClaveNueva(email: string) {
  const { error } = await (await conectar()).auth.resetPasswordForEmail(email);
  if (error) throw error;
}
let codigoUsado = '';
export async function cambiarClave(email: string, token: string, password: string) {
  const c = await conectar();
  callado = true;
  try {
    // El código sirve una sola vez: si falla solo la contraseña, no se vuelve a comprobar.
    if (codigoUsado !== email + token) {
      const { error } = await c.auth.verifyOtp({ email, token, type: 'recovery' });
      if (error) throw error;
      codigoUsado = email + token;
    }
    const { error } = await c.auth.updateUser({ password });
    if (error) throw error;
    codigoUsado = '';
  } finally { callado = false; }
  oyentes.forEach((f) => f(actual));
}

export interface Nivel { nivel: 'polilla' | 'bruja' | 'maestra'; enServidor: boolean }

/** Pregunta al servidor el nivel según el rol de Discord (supabase/functions/nivel). */
export async function miNivel(): Promise<Nivel> {
  const { data, error } = await (await conectar()).functions.invoke<Nivel>('nivel', { method: 'POST' });
  if (error || !data) throw error ?? new Error('sin respuesta');
  return data;
}

export interface Perfil {
  nick: string; frase: string; tipo: string; imagen: string; color: string; pais: string; ciudad: string; mostrar_ciudad: boolean;
  juegos: string[]; busca_grupo: boolean; twitch: string; tiktok: string; instagram: string;
}
const CAMPOS = 'nick, frase, tipo, imagen, color, pais, ciudad, mostrar_ciudad, juegos, busca_grupo, twitch, tiktok, instagram';

/** Mi perfil guardado, o null si todavía no lo he creado. */
export async function leerPerfil(): Promise<Perfil | null> {
  const c = await conectar();
  const { data: { session } } = await c.auth.getSession();
  if (!session) throw new Error('sin sesión');
  const { data, error } = await c.from('perfiles').select(CAMPOS).eq('id', session.user.id).maybeSingle<Perfil>();
  if (error) throw error;
  return data;
}

export async function guardarPerfil(perfil: Perfil) {
  const c = await conectar();
  const { data: { session } } = await c.auth.getSession();
  if (!session) throw new Error('sin sesión');
  const { error } = await c.from('perfiles').upsert({ id: session.user.id, ...perfil });
  if (error) throw error;
  // Copia del nick en la cuenta, para saludar en el encabezado sin consultar la base en cada página.
  if (session.user.user_metadata?.nick !== perfil.nick) await c.auth.updateUser({ data: { nick: perfil.nick } });
}

export interface Proyecto {
  id: string; nombre: string; archivado: boolean; estado: 'idea' | 'curso' | 'pausa' | 'listo';
  descripcion: string; inicio: string | null; fin: string | null; objetivo: string | null;
}
export interface Tarea {
  id: string; titulo: string; tipo: 'tarea' | 'evento' | 'publicacion' | 'fecha'; estado: 'pendiente' | 'curso' | 'lista';
  proyecto: string | null; responsable: string; fecha: string | null; notas: string;
  /** Solo publicaciones: el día en que la trabajan. «fecha» es el día en que sale. */
  se_hace: string | null;
  /** La reunión de la que salió, si salió de una. */
  reunion: string | null;
}
export interface Objetivo { id: string; titulo: string; indicador: string; estado: 'pendiente' | 'curso' | 'listo'; inicio: string | null; fin: string | null; meta: number | null; actual: number | null }
export interface Reunion { id: string; titulo: string; fecha: string; asistentes: string[]; hablado: string; decisiones: string }
/** El id es el de la maestra en src/content/autoras. El correo vive solo en la base: este repositorio es público. */
export interface Integrante { id: string; rol: string; correo: string; responsabilidades: string }
export interface Grimorio { proyectos: Proyecto[]; tareas: Tarea[]; objetivos: Objetivo[]; reuniones: Reunion[]; equipo: Integrante[] }

/** El grimorio de las maestras. La base solo responde a quien tenga el rol. */
export async function leerGrimorio(): Promise<Grimorio> {
  const c = await conectar();
  const r = await Promise.all([
    c.from('proyectos').select('id, nombre, archivado, estado, descripcion, inicio, fin, objetivo').order('nombre'),
    c.from('tareas').select('id, titulo, tipo, estado, proyecto, responsable, fecha, se_hace, reunion, notas'),
    c.from('objetivos').select('id, titulo, indicador, estado, inicio, fin, meta, actual').order('creado').order('titulo'),
    c.from('reuniones').select('id, titulo, fecha, asistentes, hablado, decisiones').order('fecha', { ascending: false }),
    c.from('equipo').select('id, rol, correo, responsabilidades'),
  ]);
  const falla = r.find((x) => x.error)?.error;
  if (falla) throw falla;
  const [proyectos, tareas, objetivos, reuniones, equipo] = r.map((x) => x.data);
  return { proyectos, tareas, objetivos, reuniones, equipo } as Grimorio;
}
export async function guardarEn<K extends keyof Grimorio>(tabla: K, fila: Grimorio[K][number]) {
  const { error } = await (await conectar()).from(tabla).upsert(fila);
  if (error) throw error;
}
export async function borrarDe(tabla: keyof Grimorio, id: string) {
  const { error } = await (await conectar()).from(tabla).delete().eq('id', id);
  if (error) throw error;
}

export interface Comentario {
  id: string; raiz: string | null; nick: string; foto: string | null; maestra: boolean; para: string | null;
  texto: string; borrado: boolean; creado: string; mio: boolean | null;
}
export interface Aviso { id: string; tipo: 'respuesta' | 'comentario'; nota: string; nick: string; foto: string | null; maestra: boolean; texto: string; creado: string; nuevo: boolean }
// Comentarios y avisos pasan por funciones de la base (supabase/migrations/20261231_comentarios.sql), que revisan quién es y qué puede hacer.
async function pedir<T>(funcion: string, datos?: Record<string, unknown>): Promise<T> {
  const { data, error } = await (await conectar()).rpc(funcion, datos);
  if (error) throw new Error(error.message);
  return data as T;
}
export const leerComentarios = (nota: string) => pedir<Comentario[]>('leer_comentarios', { de_nota: nota });
export const comentar = (nota: string, texto: string, respondeA: string | null) => pedir<string>('comentar', { en_nota: nota, que: texto, responde_a: respondeA });
export const borrarComentario = (id: string) => pedir<void>('borrar_comentario', { cual: id });
export const misAvisos = () => pedir<Aviso[]>('mis_avisos');
export const avisosVistos = () => pedir<void>('avisos_ya_vistos');

export async function salir() {
  // «local»: cierra solo en este dispositivo.
  const { error } = await (await conectar()).auth.signOut({ scope: 'local' });
  if (error) throw error;
}
