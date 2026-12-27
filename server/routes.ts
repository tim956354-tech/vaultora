import { db, id, api, fail, label } from "./core.ts";
import { member } from "./spaces.ts";
import { upload, inspect } from "./files.ts";
import { put, read, remove } from "./store.ts";
import { z } from "zod";
import type { Response } from "express";
import { createHash, randomBytes } from "node:crypto";
async function rights(spaceId: number, s: Response, write = false) {
  const m = await member(spaceId, s.locals.user.id);
  if (write && m.role === "Viewer") fail();
  return m;
}
async function item(key: unknown, s: Response, write = false) {
  const value = await db.item.findUniqueOrThrow({
    where: { id: id.parse(key) },
  });
  await rights(value.spaceId, s, write);
  return value;
}
function record(spaceId: number, s: Response, action: string) {
  return db.activity.create({
    data: { spaceId, actor: s.locals.user.name, action },
  });
}
const versions = {
  orderBy: { id: "desc" as const },
  select: { size: true, time: true, id: true, mime: true },
};
api.get("/library/:space", async (r, s) => {
  const spaceId = id.parse(r.params.space);
  await rights(spaceId, s);
  const [items, log] = await Promise.all([
    db.item.findMany({
      where: { spaceId },
      include: { versions, stars: { where: { userId: s.locals.user.id } } },
      orderBy: [{ kind: "desc" }, { updated: "desc" }],
    }),
    db.activity.findMany({
      where: { spaceId },
      orderBy: { id: "desc" },
      take: 50,
    }),
  ]);
  s.json({ items, log });
});
async function checkParent(spaceId: number, parent?: number | null) {
  if (
    parent &&
    !(await db.item.count({
      where: { id: parent, spaceId, kind: "folder", trashed: false },
    }))
  )
    fail(400, "Choose an active folder");
}
api.post("/items", upload, async (r, s) => {
  const { spaceId, parent, name, url, replace } = z
    .object({
      spaceId: id,
      parent: id.optional(),
      name: label.optional(),
      url: z
        .url({ protocol: /^https?$/ })
        .max(2000)
        .optional(),
      replace: id.optional(),
    })
    .parse(r.body);
  await rights(spaceId, s, true);
  await checkParent(spaceId, parent);
  if (replace) {
    const old = await item(replace, s, true);
    if (
      old.spaceId !== spaceId ||
      old.trashed ||
      old.kind !== "file" ||
      !r.file
    )
      fail();
  }
  const f = r.file && (await inspect(r.file));
  const title = f?.name || label.parse(name);
  if (replace && f) {
    const last = await db.version.findFirstOrThrow({
      where: { itemId: replace },
      orderBy: { id: "desc" },
    });
    if (last.mime !== f.mime)
      fail(415, "Choose the same file type as the original");
  }
  const version = f && (await put(f.bytes, f.mime));
  try {
    const saved = replace
      ? await db.item.update({
          where: { id: replace },
          data: { versions: { create: version }, updated: new Date() },
        })
      : await db.item.create({
          data: {
            spaceId,
            parent,
            name: title,
            kind: f ? "file" : url ? "link" : "folder",
            url: f ? null : url,
            versions: version ? { create: version } : undefined,
          },
        });
    await record(
      spaceId,
      s,
      (replace ? "Version uploaded for " : "Created ") + saved.name,
    ).catch(() => console.warn("Audit unavailable"));
    s.json({ id: saved.id, name: saved.name, kind: saved.kind });
  } catch (e) {
    if (version) await remove(version.object);
    throw e;
  }
});
async function download(
  s: Response,
  itemId: number,
  version?: number,
  preview = false,
) {
  const i = await db.item.findFirstOrThrow({
    where: { id: itemId, trashed: false, kind: "file" },
  });
  const v = await db.version.findFirstOrThrow({
    where: { itemId, id: version },
    orderBy: { id: "desc" },
  });
  s.set(
    "Content-Disposition",
    (preview ? "inline" : "attachment") +
      '; filename="' +
      i.name.replace(/[^\w .-]/g, "_") +
      '"',
  )
    .type(v.mime)
    .send(await read(v.object));
}
api.get("/download/:key", async (r, s) => {
  const i = await item(r.params.key, s);
  await download(
    s,
    i.id,
    id.optional().parse(r.query.version),
    r.query.preview === "1",
  );
});
api.patch("/items/:key", async (r, s) => {
  const i = await item(r.params.key, s, true);
  const data = z
    .object({
      name: label.optional(),
      category: label.or(z.literal("")).optional(),
      tags: z.array(label).max(15).optional(),
      parent: id.nullable().optional(),
      trashed: z.boolean().optional(),
    })
    .strict()
    .parse(r.body);
  if (
    i.kind === "folder" &&
    data.trashed &&
    (await db.item.count({ where: { parent: i.id, trashed: false } }))
  )
    fail(400, "Move the contents first");
  await checkParent(i.spaceId, data.parent);
  await db.$transaction(async (tx) => {
    if (data.parent) {
      await tx.$queryRaw`SELECT id FROM "Space" WHERE id=${i.spaceId} FOR UPDATE`;
      let next: number | null = data.parent;
      while (next) {
        if (next === i.id) fail(400, "A folder cannot contain itself");
        const folder: { parent: number | null } =
          await tx.item.findFirstOrThrow({
            where: {
              id: next,
              spaceId: i.spaceId,
              kind: "folder",
              trashed: false,
            },
          });
        next = folder.parent;
      }
    }
    await tx.item.update({ where: { id: i.id }, data });
    if (data.trashed) await tx.share.deleteMany({ where: { itemId: i.id } });
  });
  await record(
    i.spaceId,
    s,
    (data.trashed
      ? "Trashed "
      : data.trashed === false
        ? "Restored "
        : "Updated ") + i.name,
  );
  s.json({ ok: true });
});
api.post("/items/:key/star", async (r, s) => {
  const i = await item(r.params.key, s);
  const data = { userId: s.locals.user.id, itemId: i.id };
  if (!(await db.star.deleteMany({ where: data })).count)
    await db.star.create({ data });
  s.json({ ok: true });
});
api.post("/items/:key/restore", async (r, s) => {
  const i = await item(r.params.key, s, true);
  const v = await db.version.findFirstOrThrow({
    where: { itemId: i.id, id: id.parse(r.body.version) },
  });
  const { object, size, mime } = v;
  await db.item.update({
    where: { id: i.id },
    data: { updated: new Date(), versions: { create: { object, size, mime } } },
  });
  await record(i.spaceId, s, "Restored version of " + i.name);
  s.json({ ok: true });
});
const tokenHash = (text: string) =>
  createHash("sha256").update(text).digest("hex");
api.post("/items/:key/share", async (r, s) => {
  const i = await item(r.params.key, s, true);
  if (i.kind !== "file" || i.trashed) fail();
  const hours = z.number().positive().max(168).parse(r.body.hours);
  const secret = randomBytes(24).toString("hex");
  await db.share.create({
    data: {
      digest: tokenHash(secret),
      itemId: i.id,
      expires: new Date(Date.now() + hours * 3600000),
    },
  });
  await record(i.spaceId, s, "Shared " + i.name);
  s.json({ url: "/api/public/" + secret });
});
api.delete("/items/:key/share", async (r, s) => {
  const i = await item(r.params.key, s, true);
  await db.share.deleteMany({ where: { itemId: i.id } });
  await record(i.spaceId, s, "Revoked links for " + i.name);
  s.json({ ok: true });
});
api.get("/public/:token", async (r, s) => {
  const share = await db.share.findUnique({
    where: { digest: tokenHash(r.params.token) },
  });
  if (!share || share.expires <= new Date()) fail(404);
  await download(s, share.itemId);
});
