import "dotenv/config";
import { test, expect } from "vitest";
import request from "supertest";
import { app, finish, hash, password, db } from "../server/core.ts";
import "../server/routes.ts";
finish();
test("reject short passwords and randomize salts", async () => {
  expect(password.safeParse("short").success).toBe(false);
  expect(await hash("identical")).not.toBe(await hash("identical"));
});
test("health, missing session, origin and input validation", async () => {
  await request(app).get("/api/health").expect(200);
  await request(app).get("/api/me").expect(401);
  await request(app).post("/api/auth/login").send({}).expect(403);
  await request(app)
    .post("/api/auth/login")
    .set("x-app", "1")
    .set("Origin", "https://other.invalid")
    .send({})
    .expect(403);
  await request(app)
    .post("/api/auth/login")
    .set("x-app", "1")
    .send({})
    .expect(400);
});
const client = () => request.agent(app).set("x-app", "1");
test("isolates items, validates content and revokes capability links", async () => {
  const a = client(),
    b = client();
  for (const c of [a, b])
    await c
      .post("/api/auth/register")
      .send({
        name: "Studio",
        email: crypto.randomUUID() + "@example.test",
        password: crypto.randomUUID(),
      })
      .expect(200);
  const space = (await a.post("/api/spaces").send({ name: "Drive" })).body.id;
  await a
    .post("/api/items")
    .field("spaceId", space)
    .attach("file", Buffer.from("wrong"), "fake.png")
    .expect(415);
  const item = (
    await a
      .post("/api/items")
      .field("spaceId", space)
      .attach("file", Buffer.from("notes"), "file.txt")
      .expect(200)
  ).body;
  await b.get("/api/download/" + item.id).expect(403);
  const path = "/api/items/" + item.id + "/share";
  const { url } = (await a.post(path).send({ hours: 1 }).expect(200)).body;
  await request(app).get(url).expect(200);
  await a.delete(path).expect(200);
  await request(app).get(url).expect(404);
  expect(await db.share.count({ where: { itemId: item.id } })).toBe(0);
});
test("team viewer can inspect but cannot alter files or issue public links", async () => {
  const a = client(),
    b = client(),
    email = crypto.randomUUID() + "@example.test";
  for (const u of [a, b])
    await u
      .post("/api/auth/register")
      .send({
        name: "Viewer",
        email: u === b ? email : crypto.randomUUID() + "@example.test",
        password: crypto.randomUUID(),
      })
      .expect(200);
  const spaceId = (await a.post("/api/spaces").send({ name: "Prints" })).body
    .id;
  const invite = (
    await a.post("/api/invite").send({ role: "Viewer", spaceId, email })
  ).body;
  await b.post("/api/accept").send({ id: invite.id }).expect(200);
  const folder = (await a.post("/api/items").send({ name: "Proofs", spaceId }))
    .body.id;
  const target = "/api/items/" + folder;
  await b.get("/api/library/" + spaceId).expect(200);
  await b.patch(target).send({ trashed: true }).expect(403);
  await b
    .post(target + "/share")
    .send({ hours: 3 })
    .expect(403);
  const child = (
    await a.post("/api/items").send({ spaceId, name: "Final", parent: folder })
  ).body.id;
  await a.patch(target).send({ parent: child }).expect(400);
  await a.patch(target).send({ trashed: true }).expect(400);
  const file = (
    await a
      .post("/api/items")
      .field("spaceId", spaceId)
      .attach("file", Buffer.from("copy"), "draft.txt")
  ).body.id;
  const { url } = (
    await a.post("/api/items/" + file + "/share").send({ hours: 3 })
  ).body;
  await db.share.updateMany({
    where: { itemId: file },
    data: { expires: new Date(0) },
  });
  await request(app).get(url).expect(404);
});
