import { db, api, id, fail, label, email } from "./core.ts";
import { z } from "zod";
export const teamRoles = z.enum(["Admin", "Member", "Viewer"]);
export async function member(spaceId: number, userId: number, manage = false) {
  const m = await db.member.findUnique({
    where: { spaceId_userId: { spaceId, userId } },
    include: { space: true },
  });
  if (
    !m ||
    (manage && (["Member", "Viewer"].includes(m.role) || m.space.private))
  )
    fail();
  return m;
}
api.get("/spaces", async (_, s) => {
  const { id: userId, email } = s.locals.user;
  const [spaces, invites] = await Promise.all([
    db.space.findMany({
      where: { members: { some: { userId } } },
      orderBy: { id: "asc" },
      include: {
        members: {
          include: { user: { select: { name: true, id: true } } },
          orderBy: { userId: "asc" },
        },
      },
    }),
    db.invite.findMany({ where: { email }, include: { space: true } }),
  ]);
  s.json({ spaces, invites });
});
api.post("/spaces", async (r, s) => {
  const name = label.parse(r.body.name);
  const space = await db.space.create({
    data: {
      name,
      private: z.boolean().default(false).parse(r.body.private),
      members: { create: { role: "Owner", userId: s.locals.user.id } },
    },
  });
  s.json(space);
});
api.post("/invite", async (r, s) => {
  const data = z
    .object({ email, spaceId: id, role: teamRoles.default("Member") })
    .parse(r.body);
  const m = await member(data.spaceId, s.locals.user.id, true);
  if (
    process.env.NETLIFY_DB_URL &&
    !(await db.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    }))
  )
    fail(400, "Ask your teammate to register before sending an invitation");
  if (m.role !== "Owner" && data.role === "Admin") fail();
  if (
    await db.member.count({
      where: { spaceId: data.spaceId, user: { email: data.email } },
    })
  )
    fail(409);
  s.json(await db.invite.create({ data }));
});
api.post("/accept", async (r, s) => {
  const key = id.parse(r.body.id);
  await db.$transaction(async (tx) => {
    const invite = await tx.invite.findFirst({
      where: { id: key, email: s.locals.user.email },
    });
    if (!invite) fail();
    await tx.invite.delete({ where: { id: key } });
    await tx.member.create({
      data: {
        spaceId: invite.spaceId,
        role: invite.role,
        userId: s.locals.user.id,
      },
    });
  });
  s.json({ ok: true });
});
api.patch("/role", async (r, s) => {
  const { spaceId, userId, role } = z
    .object({ spaceId: id, userId: id, role: teamRoles })
    .parse(r.body);
  if (
    (await member(spaceId, s.locals.user.id, true)).role !== "Owner" ||
    userId === s.locals.user.id
  )
    fail();
  s.json(
    await db.member.update({
      where: { spaceId_userId: { spaceId, userId } },
      data: { role },
    }),
  );
});
