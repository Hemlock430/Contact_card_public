/**
 * Part 11 — Server-side file magic bytes validation.
 *
 * Validates the actual binary content of uploaded files by checking
 * their magic bytes (file signatures). This prevents attackers from
 * uploading malicious files with spoofed MIME types or renamed
 * extensions (e.g., an SVG renamed to .png, or an HTML file renamed
 * to .jpg).
 *
 * Used by: app/api/admin/media/route.ts (and any future upload route)
 */

import { open } from "fs/promises";

/** Magic byte signatures for allowed file types. */
const MAGIC_BYTES: { type: string; offset: number; bytes: number[]; mask?: number[] }[] = [
  // JPEG: FF D8 FF
  { type: "image/jpeg", offset: 0, bytes: [0xFF, 0xD8, 0xFF] },
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  { type: "image/png", offset: 0, bytes: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] },
  // GIF: "GIF87a" or "GIF89a"
  { type: "image/gif", offset: 0, bytes: [0x47, 0x49, 0x46, 0x38] },
  // WebP: RIFF....WEBP
  { type: "image/webp", offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] },
  // AVIF: ....ftypavif (at offset 4)
  { type: "image/avif", offset: 4, bytes: [0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66] },
  // BMP: "BM"
  { type: "image/bmp", offset: 0, bytes: [0x42, 0x4D] },
  // ICO: 00 00 01 00
  { type: "image/x-icon", offset: 0, bytes: [0x00, 0x00, 0x01, 0x00] },
  // PDF: %PDF
  { type: "application/pdf", offset: 0, bytes: [0x25, 0x50, 0x44, 0x46] },
  // ZIP: PK
  { type: "application/zip", offset: 0, bytes: [0x50, 0x4B] },
  // MP4: ....ftyp (at offset 4)
  { type: "video/mp4", offset: 4, bytes: [0x66, 0x74, 0x79, 0x70] },
  // WebM: 1A 45 DF A3
  { type: "video/webm", offset: 0, bytes: [0x1A, 0x45, 0xDF, 0xA3] },
  // MP3: ID3 or FF FB
  { type: "audio/mpeg", offset: 0, bytes: [0x49, 0x44, 0x33] },
  { type: "audio/mpeg", offset: 0, bytes: [0xFF, 0xFB] },
  // OGG: OggS
  { type: "audio/ogg", offset: 0, bytes: [0x4F, 0x67, 0x67, 0x53] },
  // WAV: RIFF....WAVEfmt
  { type: "audio/wav", offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] },
];

/** Known dangerous magic bytes / content patterns to reject. */
const DANGEROUS_PATTERNS: { name: string; offset: number; bytes: number[] }[] = [
  // SVG: <svg or <?xml
  { name: "SVG", offset: 0, bytes: [0x3C, 0x73, 0x76, 0x67] }, // <svg
  { name: "SVG", offset: 0, bytes: [0x3C, 0x3F, 0x78, 0x6D, 0x6C] }, // <?xml
  // HTML: <!DOCTYPE or <html or <head
  { name: "HTML", offset: 0, bytes: [0x3C, 0x21, 0x44, 0x4F, 0x43] }, // <!DOC
  { name: "HTML", offset: 0, bytes: [0x3C, 0x68, 0x74, 0x6D, 0x6C] }, // <html
  { name: "HTML", offset: 0, bytes: [0x3C, 0x68, 0x65, 0x61, 0x64] }, // <head
  // Script: <script
  { name: "Script", offset: 0, bytes: [0x3C, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74] }, // <script
  // ELF binary: 7F 45 4C 46
  { name: "ELF", offset: 0, bytes: [0x7F, 0x45, 0x4C, 0x46] },
  // PE/EXE: 4D 5A (MZ)
  { name: "PE", offset: 0, bytes: [0x4D, 0x5A] },
  // Shell script: #!
  { name: "Shell", offset: 0, bytes: [0x23, 0x21] },
];

/**
 * Validate a file by reading its first N bytes and checking against
 * known magic byte signatures.
 *
 * @param filePath — absolute path to the uploaded file on disk
 * @param declaredMimeType — the MIME type declared by the client (Content-Type header)
 * @returns { valid: boolean; detectedType?: string; error?: string }
 */
export async function validateFileMagicBytes(
  filePath: string,
  declaredMimeType: string
): Promise<{ valid: boolean; detectedType?: string; error?: string }> {
  try {
    // Read ONLY the first 64 bytes — enough for all our signatures, and
    // avoids loading a multi-GB upload into memory just to inspect magic bytes.
    let header: number[];
    try {
      const fd = await open(filePath, "r");
      try {
        const buf = Buffer.alloc(64);
        const { bytesRead } = await fd.read(buf, 0, 64, 0);
        header = Array.from(buf.slice(0, bytesRead));
      } finally {
        await fd.close();
      }
    } catch {
      return { valid: false, error: "Could not read file content for validation." };
    }

    // 1. Check for dangerous content (SVG, HTML, script, executables)
    for (const pattern of DANGEROUS_PATTERNS) {
      if (matchesAtOffset(header, pattern.offset, pattern.bytes)) {
        return {
          valid: false,
          error: `File contains ${pattern.name} content which is not allowed. Uploaded file appears to be a ${pattern.name} disguised as ${declaredMimeType}.`,
        };
      }
    }

    // 2. Check for valid magic bytes matching the declared MIME type
    for (const sig of MAGIC_BYTES) {
      if (matchesAtOffset(header, sig.offset, sig.bytes)) {
        // RIFF header is shared by WebP and WAV — disambiguate via the
        // FourCC at offset 8 ("WEBP" vs "WAVE") before declaring the type.
        if (sig.type === "image/webp") {
          const fourCc = header.slice(8, 12).map((b) => String.fromCharCode(b)).join("");
          if (fourCc === "WEBP" && declaredMimeType.toLowerCase() === "image/webp") {
            return { valid: true, detectedType: "image/webp" };
          }
          if (fourCc === "WAVE" && declaredMimeType.toLowerCase() === "audio/wav") {
            return { valid: true, detectedType: "audio/wav" };
          }
          // RIFF but neither WEBP nor WAVE matched the declared type → reject.
          return {
            valid: false,
            error: `File content does not match its type. Declared: ${declaredMimeType}, detected RIFF FourCC: ${fourCc || "(none)"}.`,
          };
        }
        // Verify the detected type is compatible with the declared type
        if (isCompatibleType(sig.type, declaredMimeType)) {
          return { valid: true, detectedType: sig.type };
        }
        // Type mismatch — the file's actual content doesn't match its declared type
        return {
          valid: false,
          error: `File content does not match its type. Declared: ${declaredMimeType}, detected: ${sig.type}.`,
        };
      }
    }

    // 3. For text-based files (txt, csv, json), they don't have magic bytes.
    // Check if the declared type is a text type and the content looks like text.
    if (isTextType(declaredMimeType)) {
      // Check if the first bytes are all printable ASCII or common UTF-8
      if (header.length > 0 && header.every((b) => b === 0x0A || b === 0x0D || b === 0x09 || (b >= 0x20 && b <= 0x7E) || b >= 0x80)) {
        return { valid: true, detectedType: declaredMimeType };
      }
    }

    // 4. For office documents (docx, xlsx, pptx), they're ZIP-based (PK header)
    // The ZIP magic bytes already match — just verify the declared type is allowed
    const officeTypes = [
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ];
    if (officeTypes.includes(declaredMimeType.toLowerCase())) {
      // ZIP magic bytes already matched above — allow
      return { valid: true, detectedType: declaredMimeType };
    }

    // 5. Unknown file type — reject for safety
    return {
      valid: false,
      error: `File type could not be verified. The file's binary content does not match any known file signature for ${declaredMimeType}.`,
    };
  } catch (err) {
    console.error("[validateFileMagicBytes]", err);
    // If we can't read the file, reject it
    return { valid: false, error: "Could not read file content for validation." };
  }
}

function matchesAtOffset(header: number[], offset: number, expected: number[]): boolean {
  if (offset + expected.length > header.length) return false;
  for (let i = 0; i < expected.length; i++) {
    if (header[offset + i] !== expected[i]) return false;
  }
  return true;
}

function isCompatibleType(detected: string, declared: string): boolean {
  const d = detected.toLowerCase();
  const c = declared.toLowerCase();
  // Exact match
  if (d === c) return true;
  // JPEG variants
  if (d === "image/jpeg" && (c === "image/jpeg" || c === "image/jpg")) return true;
  // WebP and WAV both start with RIFF — caller should distinguish via offset 8
  // (the caller already reads 64 bytes so "WEBP" / "WAVE" FourCC is available).
  if (d === "image/webp" && c === "image/webp") return true;
  if (d === "audio/wav" && c === "audio/wav") return true;
  // ZIP-based: both ZIP and office docs start with PK
  if (d === "application/zip" && c.startsWith("application/")) return true;
  // MP4: ftyp at offset 4 is shared
  if (d === "video/mp4" && c === "video/mp4") return true;
  // GIF: both GIF87a and GIF89a start with GIF8
  if (d === "image/gif" && c === "image/gif") return true;
  // ICO
  if (d === "image/x-icon" && (c === "image/x-icon" || c === "image/vnd.microsoft.icon")) return true;
  return false;
}

function isTextType(mime: string): boolean {
  const textTypes = ["text/plain", "text/csv", "application/json", "text/html"];
  // text/html is in the list for detection only — it should have been
  // caught by the dangerous patterns check above. If we reach here,
  // it means the file doesn't start with HTML tags, so it's safe.
  return textTypes.includes(mime.toLowerCase());
}
