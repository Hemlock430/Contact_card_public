/**
 * Safe, value-free checks of a DATABASE_URL — used by /api/health so a bad
 * address can be diagnosed without ever revealing the user, password, host
 * or database name. Returns plain-language problems only.
 */
export function checkDatabaseUrl(raw: string): string[] {
  const problems: string[] = [];
  const url = raw || "";
  if (!url) return ["DATABASE_URL is empty or not set"];

  if (url !== url.trim()) problems.push("the value has a space or line break at the start or end");
  if (/\s/.test(url.trim())) problems.push("the value contains a space or line break inside it");
  if (/^DATABASE_URL\s*=/.test(url.trim())) problems.push('the value starts with "DATABASE_URL=" — paste only the mysql://… part');
  if (/^["'].*["']$/.test(url.trim())) problems.push("the value is wrapped in quote marks — remove them");
  if (!/^mysql:\/\//.test(url.trim())) {
    problems.push("the value does not start with mysql://");
    return problems;
  }

  const placeholders = ["DB_USER", "DB_PASSWORD", "DB_NAME", "DB_HOST", "YOUR_PASSWORD", "YOUR_NEW_PASSWORD", "REPLACE", "HERE"];
  for (const word of placeholders) {
    if (url.includes(word)) problems.push(`a placeholder word is still in the address: ${word}`);
  }

  const body = url.trim().slice("mysql://".length);
  const at = body.lastIndexOf("@");
  if (at < 0) {
    problems.push("there is no @ between the password and the host");
    return problems;
  }
  const credentials = body.slice(0, at);
  const rest = body.slice(at + 1);

  const colon = credentials.indexOf(":");
  if (colon < 0) {
    problems.push("there is no : between the username and the password");
  } else {
    const user = credentials.slice(0, colon);
    const password = credentials.slice(colon + 1);
    if (!/^u\d{6,}_[A-Za-z0-9]+$/.test(user)) {
      problems.push(
        /^u\d{6,}$/.test(user)
          ? "the username is incomplete — it looks like only the u123456789 part; Hostinger usernames end with _name, e.g. u123456789_name"
          : "the username does not look like a Hostinger username (u123456789_name)"
      );
    }
    if (!password) problems.push("the password part is empty");
    // Characters that must be percent-encoded inside a password.
    const withoutEncoded = password.replace(/%[0-9A-Fa-f]{2}/g, "");
    const bad = Array.from(new Set(withoutEncoded.match(/[#?\/@:\[\]{}<>\\^`|"' ]/g) || []));
    if (bad.length) {
      problems.push(`the password contains characters that must be written in encoded form: ${bad.join(" ")}  (# = %23, } = %7D, / = %2F, ? = %3F, @ = %40, : = %3A)`);
    }
    if (/%(?![0-9A-Fa-f]{2})/.test(password)) {
      problems.push("the password contains a % that is not part of an encoded character (a real % must be written %25)");
    }
  }

  const slash = rest.indexOf("/");
  if (slash < 0) {
    problems.push("there is no /databasename after the host and port");
    return problems;
  }
  const hostPort = rest.slice(0, slash);
  const dbAndQuery = rest.slice(slash + 1);
  const [host, port] = hostPort.split(":");
  if (!host) problems.push("the host is missing");
  if (/^(localhost|127\.0\.0\.1)$/i.test(host || "")) {
    problems.push("the host is localhost / 127.0.0.1 (works only if the database is on the same server as the app)");
  }
  if (port === undefined) problems.push("no port given — add :3306 after the host");
  else if (!/^\d+$/.test(port)) problems.push("the port is not a number");
  else if (port !== "3306") problems.push(`the port is ${port} (Hostinger MySQL normally uses 3306)`);

  const dbName = dbAndQuery.split("?")[0];
  if (!dbName) problems.push("the database name is missing after the /");
  else if (!/^u\d{6,}_[A-Za-z0-9_]+$/.test(dbName)) {
    problems.push("the database name does not look like a Hostinger database (u123456789_name)");
  }
  return problems;
}
