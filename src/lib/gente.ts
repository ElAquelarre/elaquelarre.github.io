// Piezas que comparten los comentarios de las notas y los avisos de la campanita.
export const crear = (etiqueta: string, clase = '', texto = '') => { const e = document.createElement(etiqueta); if (clase) e.className = clase; e.textContent = texto; return e; };

/** Foto de quien firma, o su inicial. */
export function cara(nick: string, foto: string | null) {
  const c = crear('span', 'cara', nick.replace(/[^\p{L}\p{N}]/gu, '').charAt(0).toUpperCase() || '?');
  c.setAttribute('aria-hidden', 'true');
  if (foto) { const i = document.createElement('img'); i.alt = ''; i.referrerPolicy = 'no-referrer'; i.onload = () => c.replaceChildren(i); i.src = foto; }
  return c;
}

const relativo = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
/** «hace 2 horas», «ayer»… Al tocarla o pasar el mouse sale la fecha completa. */
export function hace(fecha: string) {
  const d = new Date(fecha), s = Math.min(0, (d.getTime() - Date.now()) / 1000);
  const t = crear('time', 'hace-t') as HTMLTimeElement;
  t.dateTime = fecha;
  t.title = d.toLocaleString('es', { dateStyle: 'full', timeStyle: 'short' });
  const [n, u] = s > -60 ? [0, 'minute'] : s > -3600 ? [s / 60, 'minute'] : s > -86400 ? [s / 3600, 'hour'] : s > -86400 * 30 ? [s / 86400, 'day'] : [0, ''];
  t.textContent = u === '' ? d.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : n === 0 ? 'ahora' : relativo.format(Math.ceil(n as number), u as Intl.RelativeTimeFormatUnit);
  return t;
}
