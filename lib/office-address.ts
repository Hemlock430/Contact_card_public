/**
 * The office address column also carries an optional Google Maps link, stored
 * as the LAST line of the text when it is an http(s) URL. Keeping it in the
 * same column means no database change is needed.
 */
const URL_LINE = /^https?:\/\/\S+$/i;

export function splitOfficeAddress(raw: string | null | undefined): { address: string; mapsUrl: string } {
  const lines = (raw ?? "").split("\n");
  let mapsUrl = "";
  while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();
  if (lines.length && URL_LINE.test(lines[lines.length - 1].trim())) {
    mapsUrl = lines.pop()!.trim();
  }
  return { address: lines.join("\n"), mapsUrl };
}

export function joinOfficeAddress(address: string, mapsUrl: string): string {
  const url = mapsUrl.trim();
  return url ? `${address}\n${url}` : address;
}
