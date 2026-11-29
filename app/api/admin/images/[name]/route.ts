import { NextResponse } from "next/server";
import { apiAdmin } from "@/lib/api-auth";
import { rename, unlink } from "fs/promises";
import { existsSync, statSync } from "fs";
import path from "path";
import { IMAGE_NAME_PATTERN, makeSafeImageBaseName, uploadsDir } from "@/lib/image-upload";
import { db } from "@/lib/db";
import { readJsonObject, INVALID_JSON_BODY } from "@/lib/api-body";

/**
 * PATCH /api/admin/images/<name>   body: { name: "new-name" }
 *
 * Renames an image. The file extension never changes. The new name is made
 * safe (letters, numbers, "-", "_", "." only; spaces become "-"). Every place
 * that links to the old file — contact-card photos/logos/QR icons, the admin
 * profile photo, the global logo and the saved default-card template — is
 * updated to the new link, so nothing shows a broken image after a rename.
 * Refuses a name that is already taken.
 */
/** Replaces `from` with `to` in every string of a JSON value (used for the default-card template). */
function replaceInJson(value: unknown, from: string, to: string): unknown {
  if (typeof value === "string") return value === from ? to : value;
  if (Array.isArray(value)) return value.map((v) => replaceInJson(v, from, to));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replaceInJson(v, from, to)]));
  }
  return value;
}

export async function PATCH(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { error } = await apiAdmin(req); if (error) return error;
  try {
    const { name } = await params;
    const ext = path.extname(name).toLowerCase();
    if (!IMAGE_NAME_PATTERN.test(name) || name.startsWith(".") || !DELETABLE_EXTENSIONS.has(ext)) {
      return NextResponse.json({ ok: false, error: "Not an uploaded image" }, { status: 400 });
    }

    const body = await readJsonObject(req);
    if (!body) return NextResponse.json(INVALID_JSON_BODY, { status: 400 });
    const wanted = typeof body.name === "string" ? body.name : "";

    const base = makeSafeImageBaseName(wanted, ext);
    if (!base) {
      return NextResponse.json(
        { ok: false, error: "Please type a name using letters or numbers." },
        { status: 400 }
      );
    }
    const newName = `${base}${ext}`;
    if (newName === name) {
      return NextResponse.json({ ok: true, image: { name, url: `/uploads/${name}` } });
    }

    const dir = uploadsDir();
    const from = path.join(dir, name);
    const to = path.join(dir, newName);
    if (path.basename(to) !== newName || path.basename(from) !== name) {
      return NextResponse.json({ ok: false, error: "Not an uploaded image" }, { status: 400 });
    }

    // Is it a database image (the normal case) or an older file-based one?
    const dbRow = await db.uploadedImage.findUnique({ where: { name }, select: { size: true, updatedAt: true } }).catch(() => null);
    const nameTaken = async () =>
      existsSync(to) ||
      existsSync(path.join(process.cwd(), "public", "uploads", newName)) ||
      !!(await db.uploadedImage.findUnique({ where: { name: newName }, select: { name: true } }).catch(() => null));

    let size = 0;
    let modified = new Date().toISOString();
    let undoRename: () => Promise<void>;

    if (dbRow) {
      if (await nameTaken()) {
        return NextResponse.json(
          { ok: false, error: `The name "${newName}" is already used by another image. Choose a different name.` },
          { status: 409 }
        );
      }
      await db.uploadedImage.update({ where: { name }, data: { name: newName } });
      size = dbRow.size;
      modified = dbRow.updatedAt.toISOString();
      undoRename = async () => {
        await db.uploadedImage.update({ where: { name: newName }, data: { name } }).catch(() => {});
      };
    } else {
      const stat = statSync(from, { throwIfNoEntry: false });
      if (!stat || !stat.isFile()) {
        return NextResponse.json({ ok: false, error: "Image not found" }, { status: 404 });
      }
      if (await nameTaken()) {
        return NextResponse.json(
          { ok: false, error: `The name "${newName}" is already used by another image. Choose a different name.` },
          { status: 409 }
        );
      }
      await rename(from, to);
      size = stat.size;
      modified = stat.mtime.toISOString();
      undoRename = async () => {
        await rename(to, from).catch(() => {});
      };
    }

    // Keep every link to this image working.
    const oldUrl = `/uploads/${name}`;
    const newUrl = `/uploads/${newName}`;
    try {
      await db.contactCard.updateMany({ where: { avatar: oldUrl }, data: { avatar: newUrl } });
      await db.contactCard.updateMany({ where: { cardLogoUrl: oldUrl }, data: { cardLogoUrl: newUrl } });
      await db.contactCard.updateMany({ where: { qrCenterIconUrl: oldUrl }, data: { qrCenterIconUrl: newUrl } });
      await db.adminUser.updateMany({ where: { profileImage: oldUrl }, data: { profileImage: newUrl } });
      await db.siteSettings.updateMany({ where: { studioLogoUrl: oldUrl }, data: { studioLogoUrl: newUrl } });
      const settings = await db.siteSettings.findMany({ select: { id: true, defaultCard: true } });
      for (const s of settings) {
        if (!s.defaultCard || !s.defaultCard.includes(oldUrl)) continue;
        let next = s.defaultCard;
        try {
          next = JSON.stringify(replaceInJson(JSON.parse(s.defaultCard), oldUrl, newUrl));
        } catch {
          next = s.defaultCard.split(oldUrl).join(newUrl);
        }
        await db.siteSettings.update({ where: { id: s.id }, data: { defaultCard: next } });
      }
    } catch (dbErr) {
      // The file is already renamed — put it back so nothing is left half-done.
      console.error("[images:rename] updating links failed, reverting", dbErr);
      await undoRename();
      return NextResponse.json({ ok: false, error: "Could not rename the image. Nothing was changed." }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      image: { name: newName, url: newUrl, size, modified },
    });
  } catch (err) {
    console.error("[images:rename]", err);
    return NextResponse.json({ ok: false, error: "Could not rename the image" }, { status: 500 });
  }
}

/**
 * DELETE /api/admin/images/<name> — permanently removes one image.
 *
 * The file is deleted from the server's storage/uploads directory for real.
 * Images are referenced by URL (not copied per card), so every card that
 * still points at this file will show a broken image afterwards — that is
 * the intended behaviour of a direct delete.
 * Auth-protected (session + CSRF origin check).
 */

const DELETABLE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg"]);

/** After a delete, empty every field that still pointed at the removed image. */
async function clearImageLinks(url: string) {
  try {
    await db.contactCard.updateMany({ where: { avatar: url }, data: { avatar: "" } });
    await db.contactCard.updateMany({ where: { cardLogoUrl: url }, data: { cardLogoUrl: "" } });
    await db.contactCard.updateMany({ where: { qrCenterIconUrl: url }, data: { qrCenterIconUrl: "" } });
    await db.adminUser.updateMany({ where: { profileImage: url }, data: { profileImage: "" } });
    await db.siteSettings.updateMany({ where: { studioLogoUrl: url }, data: { studioLogoUrl: null } });
    const settings = await db.siteSettings.findMany({ select: { id: true, defaultCard: true } });
    for (const s of settings) {
      if (!s.defaultCard || !s.defaultCard.includes(url)) continue;
      let next = s.defaultCard;
      try {
        next = JSON.stringify(replaceInJson(JSON.parse(s.defaultCard), url, ""));
      } catch {
        next = s.defaultCard.split(url).join("");
      }
      await db.siteSettings.update({ where: { id: s.id }, data: { defaultCard: next } });
    }
  } catch (err) {
    console.error("[images:delete] clearing links failed", err);
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { error } = await apiAdmin(req); if (error) return error;
  try {
    const { name } = await params;

    // Flat, safe file names only — same rule as the /uploads/[...path]
    // serving route: no slashes, no "..", no hidden files.
    const ext = path.extname(name).toLowerCase();
    if (!IMAGE_NAME_PATTERN.test(name) || name.startsWith(".") || !DELETABLE_EXTENSIONS.has(ext)) {
      return NextResponse.json({ ok: false, error: "Not an uploaded image" }, { status: 400 });
    }

    // Database images (the normal case) are deleted from the database.
    const removed = await db.uploadedImage.deleteMany({ where: { name } }).catch(() => ({ count: 0 }));
    if (removed.count > 0) {
      await clearImageLinks(`/uploads/${name}`);
      return NextResponse.json({ ok: true });
    }

    // Older file-based images.
    const target = path.join(uploadsDir(), name);
    if (path.basename(target) !== name) {
      return NextResponse.json({ ok: false, error: "Not an uploaded image" }, { status: 400 });
    }

    // throwIfNoEntry: false → statSync returns undefined instead of throwing,
    // so a missing file is a clean 404.
    const stat = statSync(target, { throwIfNoEntry: false });
    if (!stat || !stat.isFile()) {
      return NextResponse.json({ ok: false, error: "Image not found" }, { status: 404 });
    }

    await unlink(target);
    await clearImageLinks(`/uploads/${name}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[images:delete]", err);
    return NextResponse.json({ ok: false, error: "Could not delete the image" }, { status: 500 });
  }
}
