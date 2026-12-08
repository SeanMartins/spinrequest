// Cerca su YouTube la versione karaoke (con testo) di un brano.
// GET /api/karaoke?title=...&artist=...  →  { results: [{ id, title, channel, thumb, score }] }
// Serve la variabile d'ambiente YT_API_KEY su Vercel (YouTube Data API v3).
// Senza chiave risponde 503 con { error: 'no-key' } e la regia propone di incollare il link a mano.
// Ogni ricerca costa 100 unità della quota giornaliera (10.000 gratis = 100 ricerche al giorno):
// la regia salva il risultato sulla richiesta, così lo stesso brano non viene cercato due volte.
export const config = { runtime: 'edge' };

// s-maxage: la rete di Vercel tiene la risposta 7 giorni, così la stessa ricerca non consuma quota YouTube
const JSON_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400' };

// Canali karaoke affidabili (testo a schermo, base fedele): spingono in alto il risultato.
const GOOD_CHANNELS = [
  'sing king', 'karafun', 'stingray karaoke', 'karaoke version', 'zoom karaoke', 'cc karaoke',
  'musisoft karaoke', 'karaoke italiano', 'basi karaoke', 'base karaoke', 'karaoke hits', 'singstar',
  'lugn', 'party tyme karaoke', 'sunfly karaoke', 'karaoke sing', 'the karaoke channel', 'kj',
];

function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&amp;/g, '&');
}

function score(item, title, artist) {
  const t = norm(item.title);
  const ch = norm(item.channel);
  let s = 0;
  if (/karaoke/.test(t)) s += 40;
  if (/(con testo|with lyrics|lyrics|testo)/.test(t)) s += 8;
  if (/(instrumental|strumentale|base musicale|backing track)/.test(t)) s += 10;
  if (GOOD_CHANNELS.some((c) => ch.includes(c))) s += 30;
  if (/karaoke/.test(ch)) s += 15;
  // Il titolo del brano deve esserci per intero: evita altri brani dello stesso artista
  const nt = norm(title).replace(/\s*\(.*?\)\s*/g, ' ').trim();
  if (nt && t.includes(nt)) s += 20; else s -= 25;
  norm(title).split(/\s+/).filter((w) => w.length > 2).forEach((w) => { if (t.includes(w)) s += 4; });
  norm(artist).split(/\s+/).filter((w) => w.length > 2).forEach((w) => { if (t.includes(w)) s += 3; });
  // Versioni da evitare: cantato originale, live, reazioni, tutorial, cori o tonalità cambiate.
  if (/(reaction|tutorial|lesson|live at|en vivo|dal vivo|cover by|shorts|#shorts)/.test(t)) s -= 40;
  if (/(duet|duetto|male key|female key|lower key|higher key|\+\d|-\d semitone)/.test(t)) s -= 6;
  if (/(official video|official music video|video ufficiale)/.test(t) && !/karaoke/.test(t)) s -= 30;
  return s;
}

export default async function handler(req) {
  const url = new URL(req.url);
  const title = (url.searchParams.get('title') || '').slice(0, 200).trim();
  const artist = (url.searchParams.get('artist') || '').slice(0, 200).trim();
  if (!title) return new Response(JSON.stringify({ results: [] }), { headers: JSON_HEADERS });

  const key = process.env.YT_API_KEY;
  if (!key) {
    return new Response(JSON.stringify({ results: [], error: 'no-key' }), {
      status: 503, headers: { 'Content-Type': 'application/json' },
    });
  }

  const q = `${title} ${artist} karaoke`.trim();
  const api = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10'
    + '&videoEmbeddable=true&videoSyndicated=true&safeSearch=none'
    + `&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`;
  try {
    const res = await fetch(api);
    const data = await res.json();
    if (!res.ok) {
      const reason = data?.error?.errors?.[0]?.reason || 'youtube-error';
      return new Response(JSON.stringify({ results: [], error: reason }), {
        status: reason === 'quotaExceeded' ? 429 : 502, headers: { 'Content-Type': 'application/json' },
      });
    }
    const results = (data.items || [])
      .filter((it) => it.id && it.id.videoId)
      .map((it) => ({
        id: it.id.videoId,
        title: (it.snippet.title || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'"),
        channel: it.snippet.channelTitle || '',
        thumb: it.snippet.thumbnails?.medium?.url || it.snippet.thumbnails?.default?.url || '',
      }))
      .map((it) => ({ ...it, score: score(it, title, artist) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    return new Response(JSON.stringify({ results }), { headers: JSON_HEADERS });
  } catch (e) {
    return new Response(JSON.stringify({ results: [], error: 'network' }), {
      status: 502, headers: { 'Content-Type': 'application/json' },
    });
  }
}
