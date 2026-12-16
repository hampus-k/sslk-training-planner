// Hämtar videobeskrivningar via YouTube Data API v3 (officiellt API, kräver en API-nyckel
// i inställningen YOUTUBE_API_KEY). Används av admin för att fylla i tomma övningsbeskrivningar.

const MAX_LEN = 1000; // samma gräns som övningens beskrivning

/** Gör YouTube-texten lagom för appen: bort med hashtagg-rader och extra tomrader, högst 1000 tecken. */
export function cleanDescription(raw: string): string {
  let s = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => !/^(\s*#[\p{L}\p{N}_]+)+\s*$/u.test(l)) // rader med bara #taggar
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (s.length > MAX_LEN) {
    const cut = s.slice(0, MAX_LEN - 1);
    const at = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf(' '));
    s = `${(at > MAX_LEN * 0.6 ? cut.slice(0, at) : cut).trimEnd()}…`;
  }
  return s;
}

type FetchFn = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** id → beskrivning (bara videor som finns och är åtkomliga). Högst 50 id per anrop till YouTube. */
export async function fetchDescriptions(ids: string[], key: string, fetchFn: FetchFn = fetch): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${batch.map(encodeURIComponent).join(',')}&key=${encodeURIComponent(key)}`;
    const res = await fetchFn(url);
    if (!res.ok) throw new Error(res.status === 400 || res.status === 403 ? 'YouTube nekade anropet – kontrollera API-nyckeln' : `YouTube svarade ${res.status}`);
    const data = (await res.json()) as { items?: { id: string; snippet?: { description?: string } }[] };
    for (const it of data.items ?? []) out.set(it.id, it.snippet?.description ?? '');
  }
  return out;
}
