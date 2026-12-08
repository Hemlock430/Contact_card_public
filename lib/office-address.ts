/**
 * The office address column also carries an optional Google Maps link, stored
 * as the LAST line of the text when it is an http(s) URL. Keeping it in the
 * same column means no database change is needed.
 */
const URL_LINE = /^https?:\/\/\S+$/i;

export function isMapsUrl(text: string): boolean {
  return URL_LINE.test(text.trim());
}

export function splitOfficeAddress(raw: string | null | undefined): { address: string; mapsUrl: string } {
  const text = raw ?? "";
  const lines = text.split("\n");
  let last = lines.length - 1;
  while (last >= 0 && lines[last].trim() === "") last--;
  // Without a link, return the text untouched so Enter works while typing.
  if (last < 0 || !isMapsUrl(lines[last])) return { address: text, mapsUrl: "" };
  return { address: lines.slice(0, last).join("\n"), mapsUrl: lines[last].trim() };
}

export function joinOfficeAddress(address: string, mapsUrl: string): string {
  const url = mapsUrl.trim();
  return url ? `${address}\n${url}` : address;
}
