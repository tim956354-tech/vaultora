import { useQuery } from "@tanstack/react-query";
import { api, logout, refresh, toast, type User } from "./api";
import { useSearchParams } from "react-router-dom";
export type Space = {
  id: number;
  name: string;
  private: boolean;
  members: {
    role: string;
    userId: number;
    user: { name: string; id: number };
  }[];
};
type Data = { spaces: Space[]; invites: { id: number; space: Space }[] };
export function useSpaces(me: User) {
  const [params, set] = useSearchParams();
  const { data, error } = useQuery({
    queryKey: ["spaces"],
    queryFn: () => api<Data>("spaces"),
    refetchInterval: 9000,
  });
  const space =
    data?.spaces.find((s) => s.id === Number(params.get("space"))) ||
    data?.spaces[0];
  const role = space?.members.find((m) => m.userId === me.id)?.role;
  function select(id: number) {
    set({ space: String(id) });
  }
  async function create(personal = false) {
    const name = prompt("Workspace name")?.trim();
    if (!name) return;
    const s = await api<Space>("spaces", { name, private: personal });
    await refresh();
    select(s.id);
  }
  async function invite() {
    if (import.meta.env.MODE === "pages") {
      const name = prompt("Add a local demo teammate by name")?.trim();
      if (name) {
        await api("invite", { name, spaceId: space?.id });
        await refresh();
        toast("Added to this browser demo");
      }
      return;
    }
    const email = prompt("Invite by account email")?.trim();
    if (email) {
      const access = prompt("Choose Viewer or Member", "Viewer");
      if (!access) return;
      await api("invite", { email, spaceId: space?.id, role: access });
      toast("Invitation ready in their account");
    }
  }
  const invitations = data?.invites.map((i) => (
    <button
      key={i.id}
      onClick={async () => {
        await api("accept", { id: i.id });
        await refresh();
        select(i.space.id);
      }}
    >
      Join {i.space.name}
    </button>
  ));
  const start = error ? (
    <button onClick={() => refresh()}>Retry connection</button>
  ) : !data ? (
    <div className="skeleton">Loading workspaces…</div>
  ) : (
    <main className="gate">
      <section>
        <h1>Your spaces</h1>
        {invitations}
        <button className="primary" onClick={() => create()}>
          New workspace
        </button>
        {document.title === "Vaultora" && (
          <button onClick={() => create(true)}>Personal drive</button>
        )}
        <button onClick={logout}>Sign out</button>
      </section>
    </main>
  );
  return { data, space, role, select, create, invite, invitations, start };
}
