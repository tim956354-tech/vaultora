import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Prisma } from "../generated/client.ts";
import express, { type Request, type ErrorRequestHandler } from "express";
import { parseCookie } from "cookie";
import { argon2, randomBytes, createHash, timingSafeEqual } from "node:crypto";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { resolve } from "node:path";

export const cloud = Boolean(process.env.NETLIFY_DB_URL);
export const db = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.NETLIFY_DB_URL || process.env.DATABASE_URL,
    max: cloud ? 2 : 10,
    idleTimeoutMillis: cloud ? 3000 : 10000,
  }),
});
export const app = express(),
  api = express.Router(),
  origin = cloud ? new URL(process.env.URL!).origin : process.env.ORIGIN!;
export const demo =
  !cloud &&
  process.env.DEMO === "true" &&
  /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
export function fail(status = 403, message = "Access denied"): never {
  throw Object.assign(new Error(message), { status });
}
export const id = z.coerce.number().int().positive().max(2147483647);
export const label = z.string().trim().min(1).max(64);
export const email = z.email().max(254).toLowerCase();
export const userFields = { id: true, name: true, email: true, role: true };
declare module "express-serve-static-core" {
  interface Locals {
    user: { id: number; name: string; email: string; role: string };
  }
}
export const password = z.string().min(12).max(128);
export async function hash(p: string, s = randomBytes(16).toString("hex")) {
  const key = await new Promise<Buffer>((ok, bad) =>
    argon2(
      "argon2id",
      {
        message: p,
        nonce: s,
        memory: 32768,
        passes: 3,
        parallelism: 1,
        tagLength: 32,
      },
      (e, v) => (e ? bad(e) : ok(v)),
    ),
  );
  return s + "." + key.toString("hex");
}
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const cookieName = "vaultora-sid" + new URL(origin).port;
const sessionKey = (r: Request) =>
  digest(parseCookie(r.headers.cookie || "")[cookieName] || "");
app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "object-src": ["'none'"],
        "frame-src": ["'self'", "blob:"],
        "media-src": ["'self'", "blob:"],
        "img-src": ["'self'", "data:", "blob:"],
        "upgrade-insecure-requests": null,
      },
    },
  }),
);
app.use("/api", api);
api.use(
  (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    res.on("finish", () =>
      console.info(
        JSON.stringify({
          method: req.method,
          status: res.statusCode,
          route: req.route?.path ?? "api",
        }),
      ),
    );
    if (req.headers.origin && req.headers.origin !== origin) fail();
    if (!["GET", "HEAD"].includes(req.method) && req.headers["x-app"] !== "1")
      fail(403, "Invalid request origin");
    next();
  },
  rateLimit({ windowMs: 60000, limit: 1500 }),
  express.json({ limit: "64kb" }),
);
api.get("/health", async (_, s) => {
  await db.$queryRaw`SELECT 1`;
  s.json({ ok: true });
});
api.use((r, _, next) => {
  if (
    ["POST", "PATCH", "PUT"].includes(r.method) &&
    !r.is("multipart/form-data") &&
    (!r.body || typeof r.body !== "object" || Array.isArray(r.body))
  )
    fail(400, "Send an object");
  next();
});
api.get("/config", (_, s) => s.json({ demo }));
api.post(
  "/auth/:mode",
  rateLimit({ limit: 25, windowMs: 60000 }),
  async (r, s) => {
    const mode = z.enum(["login", "register", "demo"]).parse(r.params.mode);
    let user;
    if (mode === "demo") {
      if (!demo) fail();
      user = await db.user.findUnique({
        where: { email: "alex@example.test" },
      });
    } else {
      const body = z
        .object({ email, password, name: label.optional() })
        .parse(r.body);
      if (mode === "register") {
        user = await db.user.create({
          data: {
            email: body.email,
            hash: await hash(body.password),
            name: label.parse(body.name),
          },
        });
      } else {
        user = await db.user.findUnique({ where: { email: body.email } });
        const value = await hash(body.password, user?.hash.split(".")[0]);
        if (
          !user ||
          !timingSafeEqual(Buffer.from(value), Buffer.from(user.hash))
        )
          fail(401, "Check your email and password");
      }
    }
    if (!user) fail();
    const token = randomBytes(32).toString("hex"),
      maxAge = 86400000;
    await db.session.create({
      data: {
        digest: digest(token),
        userId: user.id,
        expires: new Date(Date.now() + maxAge),
      },
    });
    s.cookie(cookieName, token, {
      httpOnly: true,
      secure: origin.startsWith("https:"),
      sameSite: "strict",
      maxAge,
      path: "/",
    }).json({ ok: true });
  },
);
api.use(async (r, s, next) => {
  if (r.method === "GET" && r.path.startsWith("/public/")) return next();
  const session = await db.session.findUnique({
    where: { digest: sessionKey(r) },
    include: { user: { select: userFields } },
  });
  if (!session || session.expires <= new Date()) fail(401, "Sign in again");
  s.locals.user = session.user;
  next();
});
api.get("/me", (_, s) => s.json(s.locals.user));
api.post("/logout", async (r, s) => {
  await db.session.deleteMany({ where: { digest: sessionKey(r) } });
  s.clearCookie(cookieName);
  s.json({ ok: true });
});
api.patch("/profile", async (r, s) => {
  s.json(
    await db.user.update({
      where: { id: s.locals.user.id },
      data: { name: label.parse(r.body.name) },
      select: userFields,
    }),
  );
});
export function finish() {
  api.use(() => fail(404, "Not found"));
  app.use(express.static("dist"));
  app.get("/{*path}", (_, s) => s.sendFile(resolve("dist/index.html")));
  const errors: ErrorRequestHandler = (e, _r, s, next) => {
    if (s.headersSent) return next(e);
    const validation = e instanceof z.ZodError;
    const status = validation
      ? 400
      : e instanceof Prisma.PrismaClientKnownRequestError
        ? e.code === "P2025"
          ? 404
          : 409
        : e.name === "MulterError"
          ? 413
          : e.status || 500;
    if (status >= 500)
      console.error(JSON.stringify({ error: e.name, code: e.code }));
    s.status(status).json({
      error: validation
        ? e.issues[0].message
        : status === 409
          ? "Record already exists or changed"
          : status === 404
            ? "Not found"
            : status === 413
              ? "Upload too large"
              : status >= 500
                ? "Server error"
                : e.type
                  ? "Invalid input"
                  : e.message,
    });
  };
  app.use(errors);
}
