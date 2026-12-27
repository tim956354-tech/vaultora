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
