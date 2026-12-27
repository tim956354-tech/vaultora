import { me, now, transaction, checkFile, fileUrl } from "./store";
import { team, workspace } from "./team";
type Version = {
  id: number;
  mime: string;
  size: number;
  time: string;
  data?: File;
  url?: string;
};
function entry(
  id: number,
  spaceId: number,
  name: string,
  kind: string,
  parent: number | null = null,
) {
  return {
    id,
    spaceId,
    name,
    kind,
    parent,
    tags: [] as string[],
    stars: [] as number[],
    versions: [] as Version[],
    category: "",
    url: "",
    trashed: false,
    updated: now(),
  };
}
function seed() {
  const spaces = [
    workspace(1, "Coastline Studio", false, ["Mira Chen", "Noah Ellis"]),
    workspace(2, "Personal drive", true),
  ];
  const items = ["Brand assets", "Client handoff", "Print production"].map(
    (name, i) => entry(i + 1, 1, name, "folder"),
  );
  const samples = [
    "Blue hour.png",
    "Salt flats.png",
    "Tidal pool.png",
    "Creative brief.pdf",
    "Production notes.txt",
  ];
  samples.forEach((name, i) => {
    const item = entry(i + 4, 1, name, "file");
    const file = [
      "sample-0.png",
      "sample-1.png",
      "sample-2.png",
      "brief.pdf",
      "notes.txt",
    ][i];
    item.versions = [
      {
        id: i + 1,
        time: now(),
        size: [6021, 5520, 6428, 1516, 56][i],
        mime: i < 3 ? "image/png" : i === 3 ? "application/pdf" : "text/plain",
        url: import.meta.env.BASE_URL + file,
      },
    ];
    item.category = i < 3 ? "Illustration" : "Production";
    item.tags = ["spring"];
    if (i === 2) item.stars = [1];
    items.push(item);
  });
  return {
    spaces,
    items,
    version: 6,
    log: [
      {
        id: 1,
        spaceId: 1,
        actor: me.name,
        action: "Added the spring collection",
        time: now(),
      },
    ],
  };
}
export async function request(path: string, body: unknown, method: string) {
  if (path === "me") return me;
  const input: Record<string, unknown> =
    body instanceof FormData
      ? Object.fromEntries(body)
      : (Object.assign({}, body || {}) as Record<string, unknown>);
  const [resource, key, action] = path.split("/"),
    id = Number(key || input.replace);
  return transaction(
    seed,
    (state) => {
      if (["spaces", "invite", "role"].includes(path))
        return team(state.spaces, path, input);
      if (resource === "library") {
        return {
          items: state.items
            .filter((i) => i.spaceId === id)
            .map((i) => ({
              ...i,
              versions: i.versions.map(({ data, ...v }) => ({
                ...v,
                url: data ? fileUrl(v.id, data) : v.url,
              })),
            })),
          log: state.log.filter((l) => l.spaceId === id),
        };
      }
      const file = input.file instanceof File ? input.file : undefined;
      if (file) checkFile(file);
      const item = id
        ? state.items.find((i) => i.id === id)
        : entry(
            state.items.length + 1,
            Number(input.spaceId),
            file?.name || String(input.name),
            file ? "file" : input.url ? "link" : "folder",
            Number(input.parent) || null,
          );
      if (!item || resource !== "items") throw Error("Item unavailable");
      let verb = id ? "Updated" : "Added";
      if (!id) {
        if (input.url) {
          const address = new URL(String(input.url));
          if (!["http:", "https:"].includes(address.protocol))
            throw Error("Use an HTTP or HTTPS link");
          item.url = address.href;
        }
        state.items.push(item);
      }
      if (file) {
        if (item.versions.length && file.type !== item.versions[0].mime)
          throw Error("Use the same type as the original");
        item.versions.unshift({
          id: state.version++,
          time: now(),
          mime: file.type,
          size: file.size,
          data: file,
        });
      } else if (action === "star") {
        item.stars = item.stars.length ? [] : [1];
        verb = item.stars.length ? "Starred" : "Unstarred";
      } else if (action === "restore") {
        const version = item.versions.find((v) => v.id === input.version);
        if (!version) throw Error("Version unavailable");
        item.versions.unshift({ ...version, id: state.version++, time: now() });
        verb = "Restored a version of";
      } else if (method === "PATCH") {
        if ("parent" in input) {
          const parent = Number(input.parent) || null;
          let folder = parent;
          while (folder) {
            if (folder === item.id)
              throw Error("A folder cannot contain itself");
            const next = state.items.find(
              (i) =>
                i.id === folder &&
                i.kind === "folder" &&
                i.spaceId === item.spaceId &&
                !i.trashed,
            );
            if (!next) throw Error("Folder unavailable");
            folder = next.parent;
          }
          item.parent = parent;
        }
        if (input.name) item.name = String(input.name);
        if (Array.isArray(input.tags)) item.tags = input.tags.map(String);
        if (typeof input.category === "string") item.category = input.category;
        if (typeof input.trashed === "boolean") {
          item.trashed = input.trashed;
          verb = item.trashed ? "Moved to trash" : "Restored";
        }
      }
      item.updated = now();
      state.log.unshift({
        spaceId: item.spaceId,
        id: state.log.length + 1,
        actor: me.name,
        action: verb + " " + item.name,
        time: now(),
      });
      return { id: item.id };
    },
    method !== "GET",
  );
}
