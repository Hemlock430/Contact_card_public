/**
 * Request-body helper for API routes.
 *
 * `await req.json()` throws on an empty or malformed body, which used to
 * turn a client mistake into a 500 ("Internal server error") plus an error
 * log entry on every route that did not wrap the call.
 */

/** Error body returned for an empty, malformed or non-object JSON body. */
export const INVALID_JSON_BODY = {
  ok: false,
  error: "Request body must be a valid JSON object.",
} as const;

/**
 * Parses a JSON request body. Returns null — instead of throwing — when the
 * body is empty, malformed, not JSON, or not a plain object (array, string,
 * number, null). Callers answer with status 400 in that case.
 */
export async function readJsonObject(
  req: Request
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}
