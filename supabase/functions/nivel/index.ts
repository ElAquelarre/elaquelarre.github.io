// Función «nivel» de Supabase: dice si quien inició sesión es polilla, bruja o maestra,
// según su rol en el Discord de Aquelarre. Necesita el secreto DISCORD_BOT_TOKEN.
// También lo anota en la tabla «niveles», que es la que abre El caldero a las maestras.
// En Supabase va con «Verify JWT» apagado: la sesión se comprueba aquí mismo.
const SERVIDOR = '1087051710054273114';
const MAESTRA = '1087239291014488105';
const VERIFICADA = '1087250784443445301';
const ORIGENES = ['https://aquelarregg.com', 'https://www.aquelarregg.com', 'http://127.0.0.1:4321'];

// Escribe con la llave del servidor, que Supabase ya le da a la función.
async function anotar(id: string, nivel: string) {
  const llave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default;
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/niveles?on_conflict=id`, {
    method: 'POST',
    headers: { apikey: llave, ...(llave.startsWith('eyJ') ? { authorization: `Bearer ${llave}` } : {}), 'content-type': 'application/json', prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ id, nivel, revisado: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(`niveles ${r.status} ${await r.text()}`);
}

Deno.serve(async (req: Request) => {
  const origen = req.headers.get('origin') ?? '';
  const cabeceras = {
    'Access-Control-Allow-Origin': ORIGENES.includes(origen) ? origen : ORIGENES[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  const responder = (estado: number, datos: unknown) => new Response(JSON.stringify(datos), { status: estado, headers: cabeceras });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cabeceras });

  try {
    // 1. ¿Quién es? Lo confirma Supabase con su sesión.
    const sesion = req.headers.get('authorization') ?? '';
    const apikey = req.headers.get('apikey') ?? '';
    if (!sesion || !apikey) return responder(401, { error: 'sin_sesion' });
    const u = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, { headers: { authorization: sesion, apikey } });
    if (!u.ok) return responder(401, { error: 'sin_sesion' });
    const usuaria = await u.json();

    // 2. Su Discord. Sale de «identities» y no de «user_metadata», que cada quien puede editar.
    const discord = usuaria.identities?.find((i: { provider: string }) => i.provider === 'discord')?.id;
    if (!/^\d+$/.test(discord ?? '')) { await anotar(usuaria.id, 'polilla'); return responder(200, { nivel: 'polilla', enServidor: false }); }

    // 3. Sus roles, preguntados por el bot.
    const token = Deno.env.get('DISCORD_BOT_TOKEN');
    if (!token) return responder(500, { error: 'falta_token' });
    const m = await fetch(`https://discord.com/api/v10/guilds/${SERVIDOR}/members/${discord}`, { headers: { authorization: `Bot ${token.trim()}` } });
    const datos = await m.json();
    if (m.status === 404 && datos.code === 10007) { await anotar(usuaria.id, 'polilla'); return responder(200, { nivel: 'polilla', enServidor: false }); }
    if (!m.ok) {
      console.error('Discord', m.status, datos.code, datos.message);
      const error = m.status === 401 ? 'token_malo' : m.status === 403 || m.status === 404 ? 'bot_fuera' : 'discord';
      return responder(502, { error });
    }
    const roles: string[] = datos.roles ?? [];
    const nivel = roles.includes(MAESTRA) ? 'maestra' : roles.includes(VERIFICADA) ? 'bruja' : 'polilla';
    await anotar(usuaria.id, nivel);
    return responder(200, { nivel, enServidor: true });
  } catch (e) {
    console.error(e);
    return responder(500, { error: 'fallo' });
  }
});
