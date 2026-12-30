/** Correo de contacto de Aquelarre: se cambia aquí y se actualiza en toda la web. */
export const CORREO = 'aquelarregamingcol@gmail.com';

/** Invitación permanente al Discord. */
export const DISCORD = 'https://discord.gg/zCHsj9Hzwv';

/** Enlace que abre un correo ya empezado, con asunto y preguntas guía. */
export function escribir(asunto: string, cuerpo = ''): string {
  const datos = [`subject=${encodeURIComponent(asunto)}`];
  if (cuerpo) datos.push(`body=${encodeURIComponent(cuerpo.replace(/\n/g, '\r\n'))}`);
  return `mailto:${CORREO}?${datos.join('&')}`;
}
