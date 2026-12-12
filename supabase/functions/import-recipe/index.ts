// Supabase Edge Function: import a recipe from a link.
// POST { url } with the signed-in user's token -> { title, servings, ingredients[], method[], links[] }
import { extractRecipe, youtubeId, parseYouTubePage, ingredientsFromText, linksFromText } from './parse.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

async function getText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-NZ,en;q=0.9', 'Cookie': 'CONSENT=YES+1' },
    redirect: 'follow',
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(res.status === 403 || res.status === 429
    ? 'That website blocked the import. Open the recipe and paste the ingredients instead.'
    : `That page couldn't be loaded (error ${res.status}).`);
  const text = await res.text();
  return text.slice(0, 5_000_000);
}

function isPrivateHost(host: string) {
  return /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|::1|\[::1\]|172\.(1[6-9]|2\d|3[01])\.)/i.test(host) || host.endsWith('.internal') || host.endsWith('.local');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    // Only people signed in to the app may use this.
    const auth = req.headers.get('Authorization') || '';
    const apikey = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '';
    const who = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, { headers: { Authorization: auth, apikey } });
    if (!who.ok) return json({ error: 'Please sign in again.' }, 401);

    const body = await req.json().catch(() => ({}));
    let target: URL;
    try { target = new URL(String(body.url || '').trim()); } catch { return json({ error: "That doesn't look like a web link." }, 400); }
    if (!/^https?:$/.test(target.protocol) || isPrivateHost(target.hostname)) return json({ error: 'That link is not supported.' }, 400);

    const vid = youtubeId(target.href);
    if (vid) {
      const html = await getText(`https://www.youtube.com/watch?v=${vid}&hl=en`);
      const { title, description } = parseYouTubePage(html);
      const ingredients = ingredientsFromText(description);
      return json({ title, servings: null, ingredients, method: [], image: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`, source: target.href, found: ingredients.length > 0, links: linksFromText(description), youtube: true });
    }

    const html = await getText(target.href);
    const recipe = extractRecipe(html, target.href);
    return json(recipe);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return json({ error: /timed out|timeout|abort/i.test(msg) ? 'That page took too long to load.' : msg }, 502);
  }
});
