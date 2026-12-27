import { me } from "./store";
import type { Space } from "../spaces";
export function workspace(
  id: number,
  name: string,
  personal = false,
  teammates: string[] = [],
): Space {
  return {
    id,
    name,
    private: personal,
    members: [me.name, ...teammates].map((name, i) => ({
      userId: i + 1,
      user: { name, id: i + 1 },
      role: ["Owner", "Admin"][i] || "Member",
    })),
  };
}
export function team(
  spaces: Space[],
  path: string,
  input: Record<string, unknown>,
) {
  if (path === "spaces") {
    if (!input.name) return { spaces, invites: [] };
    const space = workspace(
      spaces.length + 1,
      String(input.name).slice(0, 64),
      !!input.private,
    );
    spaces.push(space);
    return space;
  }
  const space = spaces.find((s) => s.id === input.spaceId);
  if (!space) throw Error("Workspace unavailable");
  if (path === "invite") {
    const id = space.members.length + 1;
    space.members.push({
      userId: id,
      user: { id, name: String(input.name).slice(0, 64) },
      role: "Member",
    });
  } else if (path === "role") {
    const member = space.members.find((m) => m.userId === input.userId);
    if (member) member.role = String(input.role);
  }
  return {};
}
