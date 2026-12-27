import { useState, useRef, useEffect } from "react";
import { api, refresh, logout, toast, type User } from "./api";
import { useSpaces } from "./spaces";
import { useQuery } from "@tanstack/react-query";
import {
  Cloud,
  FolderPlus,
  Star,
  Trash2,
  Link2,
  Clock,
  Upload,
  Search,
  LayoutGrid,
  List,
  FileText,
  MoreVertical,
  Users,
  LogOut,
  Menu,
  X,
  Download,
  ChevronRight,
  Plus,
} from "lucide-react";
type Version = {
  url?: string;
  id: number;
  mime: string;
  size: number;
  time: string;
};
type Entry = {
  id: number;
  parent: number | null;
  name: string;
  kind: string;
  url: string;
  tags: string[];
  category: string;
  stars: unknown[];
  versions: Version[];
  trashed: boolean;
  updated: string;
};
type Library = {
  items: Entry[];
  log: { id: number; actor: string; action: string; time: string }[];
};
const size = (n: number) =>
  n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";
const date = (d: string) =>
  new Date(d).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const tabs = ["All files", "Favorites", "Trash", "Activity", "People"];
const icons = [Cloud, Star, Trash2, Clock, Users];
function download(i: Entry) {
  return i.versions[0]?.url || "/api/download/" + i.id;
}
function Preview({ item: i, large = false }: { item: Entry; large?: boolean }) {
  const mime = i.versions[0]?.mime || "",
    url = i.versions[0]?.url || download(i) + "?preview=1";
  if (i.kind === "folder")
    return (
      <svg viewBox="0 0 64 50" className="folder" aria-hidden="true">
        <path d="M2 9Q2 4 7 4H24L32 11H57Q62 11 62 16V43H2Z" fill="#367ce5" />
        <rect x="6" y="13" width="52" height="26" rx="2" fill="white" />
        <path d="M1 18H63L60 43Q60 47 55 47H9Q4 47 4 43Z" fill="#81baff" />
      </svg>
    );
  if (i.kind === "link") return <Link2 />;
  if (mime.startsWith("image/"))
    return <img width="720" height="440" alt={i.name} src={url} />;
  if (large) {
    if (mime === "application/pdf") return <iframe src={url} title={i.name} />;
    if (mime.startsWith("audio/")) return <audio controls src={url} />;
    if (mime.startsWith("video/")) return <video controls src={url} />;
  }
  return (
    <span className="paper">
      <FileText />
      {mime.split("/")[1]?.toUpperCase()}
    </span>
  );
}
export default function Workspace({ me }: { me: User }) {
  const { space, data, role, start, select, create, invitations, invite } =
    useSpaces(me);
  const [mode, tab] = useState(0),
    [list, toggle] = useState(false),
    [parent, go] = useState<number | null>(null),
    [key, focus] = useState(0),
    [query, search] = useState(""),
    [filter, kind] = useState(""),
    [menu, nav] = useState(false),
    [progress, set] = useState<number>(),
    [link, share] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const result = useQuery({
    queryKey: ["library", space?.id],
    enabled: !!space,
    queryFn: () => api<Library>("library/" + space!.id),
    refetchInterval: 15000,
  });
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        focus(0);
        nav(false);
      }
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  if (!space) return start;
  const spaceId = space.id,
    items = result.data?.items || [],
    item = items.find((i) => i.id === key),
    write = role !== "Viewer";
  const folders = items.filter((i) => i.kind === "folder" && !i.trashed);
  const path: Entry[] = [];
  let here = folders.find((i) => i.id === parent);
  while (here && !path.includes(here)) {
    path.unshift(here);
    here = folders.find((i) => i.id === here!.parent);
  }
  const shown = items
    .filter(
      (i) =>
        i.trashed === (mode === 2) &&
        (mode === 1
          ? !!i.stars.length
          : mode === 2 || query || i.parent === parent) &&
        (!filter ||
          i.kind === filter ||
          i.versions[0]?.mime.startsWith(filter)) &&
        [i.name, i.category, ...i.tags]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.kind === "folder") - Number(a.kind === "folder") ||
        a.name.localeCompare(b.name),
    );
  const usage = items
    .flatMap((i) => i.versions)
    .reduce((n, v) => n + v.size, 0);
  function visit(m = 0, id: number | null = null) {
    go(id);
    tab(m);
    search("");
    kind("");
    focus(0);
    nav(false);
  }
  function inspect(i: Entry) {
    share("");
    focus(i.id);
  }
  async function mutate(url: string, data: unknown, method = "POST") {
    await api(url, data, method);
    await refresh();
  }
  function patch(data: unknown) {
    return mutate("items/" + key, data, "PATCH");
  }
  async function add(url = false) {
    const name = prompt(url ? "Bookmark name" : "New folder")?.trim();
    if (!name) return;
    const address = url ? prompt("Website URL") : undefined;
    if (url && !address) return;
    await mutate("items", { name, url: address, parent, spaceId });
  }
  async function upload(files: FileList | null, replace?: number) {
    if (!write || !files || progress !== undefined) return;
    const queue = Array.from(files);
    if (
      import.meta.env.MODE === "cloud" &&
      queue.some((f) => f.size >= 3 * 1024 * 1024)
    ) {
      toast("Choose files smaller than 3 MB each.");
      return;
    }
    set(0);
    try {
      for (const file of queue) {
        const body = new FormData();
        body.set("spaceId", String(spaceId));
        if (parent) body.set("parent", String(parent));
        if (replace) body.set("replace", String(replace));
        body.set("file", file);
        if (import.meta.env.MODE === "pages") {
          await api("items", body);
          set(Math.round(((queue.indexOf(file) + 1) * 100) / queue.length));
          continue;
        }
        await new Promise<void>((ok, bad) => {
          const req = new XMLHttpRequest();
          req.open("POST", "/api/items");
          req.setRequestHeader("x-app", "1");
          req.upload.onprogress = (e) => {
            if (e.lengthComputable) set(Math.round((e.loaded / e.total) * 100));
          };
          req.responseType = "json";
          req.onload = () =>
            req.status === 200
              ? ok()
              : bad(Error(req.response?.error || "Upload failed"));
          req.onerror = () => bad(Error("Network unavailable"));
          req.send(body);
        });
      }
      toast("Upload complete");
    } finally {
      set(undefined);
      await refresh();
    }
  }
  return (
    <div
      className="drive"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void upload(e.dataTransfer.files);
      }}
    >
      <a href="#files" className="skip">
        Skip to files
      </a>
      <aside className={menu ? "show" : ""}>
        <h2>
          <img
            width="34"
            height="34"
            alt=""
            src={import.meta.env.BASE_URL + "logo.svg"}
          />
          Vaultora
          <button
            className="mobile"
            aria-label="Close navigation"
            onClick={() => nav(false)}
          >
            <X />
          </button>
        </h2>
        <select
          aria-label="Drive"
          value={space.id}
          onChange={(e) => {
            select(+e.target.value);
            visit();
          }}
        >
          {data?.spaces.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {invitations}
        {tabs.map((t, i) => {
          const Icon = icons[i];
          return (
            <button
              key={t}
              className={mode === i ? "selected" : ""}
              onClick={() => visit(i)}
            >
              <Icon />
              {t}
            </button>
          );
        })}
        <button onClick={() => create()}>
          <Plus />
          Team space
        </button>
        <button onClick={() => create(true)}>
          <Plus />
          Personal drive
        </button>
        <div className="grow" />
        <p>
          <Cloud /> {size(usage)} in file versions
        </p>
        {import.meta.env.MODE !== "pages" && (
          <button onClick={logout}>
            <LogOut />
            Sign out
          </button>
        )}
      </aside>
      <main id="files">
        <header>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => nav(true)}
          >
            <Menu />
          </button>
          <label>
            <Search />
            <input
              type="search"
              aria-label="Search files"
              placeholder="Search files and tags…"
              value={query}
              onChange={(e) => {
                if (mode > 2) visit();
                search(e.target.value);
              }}
            />
          </label>
          <span>{me.name}</span>
          <b>{me.name.charAt(0)}</b>
        </header>
        <section className="space">
          <div className="crumbs">
            <button onClick={() => visit(mode)}>{tabs[mode]}</button>
            {path.map((i) => (
              <button key={i.id} onClick={() => visit(0, i.id)}>
                <ChevronRight />
                {i.name}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 mb-6">
            <h1 className="mr-auto">{path.at(-1)?.name || tabs[mode]}</h1>
            {write && mode === 0 && (
              <>
                <button onClick={() => add()} aria-label="New folder">
                  <FolderPlus />
                  Folder
                </button>
                <button onClick={() => add(true)} aria-label="Add link">
                  <Link2 />
                  Link
                </button>
                <input
                  type="file"
                  ref={picker}
                  hidden
                  multiple
                  aria-label="Select files"
                  onChange={(e) => {
                    void upload(e.target.files);
                    e.target.value = "";
                  }}
                />
                <button
                  className="primary"
                  disabled={progress !== undefined}
                  onClick={() => picker.current?.click()}
                >
                  <Upload /> Upload
                </button>
              </>
            )}
          </div>
          {progress !== undefined && (
            <progress className="w-full" max={100} value={progress} />
          )}
          {mode === 4 ? (
            <section>
              {role !== "Viewer" && role !== "Member" && !space.private && (
                <button className="primary" onClick={invite}>
                  {import.meta.env.MODE === "pages"
                    ? "Add teammate"
                    : "Invite teammate"}
                </button>
              )}
              {space.members.map((m) => (
                <div className="line" key={m.userId}>
                  {m.user.name}{" "}
                  {role === "Owner" && m.role !== "Owner" ? (
                    <select
                      aria-label={"Access for " + m.user.name}
                      value={m.role}
                      onChange={(e) =>
                        mutate(
                          "role",
                          { spaceId, userId: m.userId, role: e.target.value },
                          "PATCH",
                        )
                      }
                    >
                      <option>Viewer</option>
                      <option>Member</option>
                      <option>Admin</option>
                    </select>
                  ) : (
                    m.role
                  )}
                </div>
              ))}
            </section>
          ) : mode === 3 ? (
            <section>
              {result.data?.log.map((l) => (
                <p key={l.id} className="line">
                  {l.actor} · {l.action} <small>{date(l.time)}</small>
                </p>
              ))}
              {!result.data?.log.length && "No activity yet"}
            </section>
          ) : (
            <>
              <div className="flex items-center gap-2 mb-4">
                <select
                  aria-label="Filter files"
                  value={filter}
                  onChange={(e) => kind(e.target.value)}
                >
                  <option value="">All types</option>
                  {[
                    "folder",
                    "file",
                    "link",
                    "image",
                    "application/pdf",
                    "audio",
                    "video",
                  ].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <small className="mr-auto">{shown.length} items</small>
                <button
                  aria-label="Grid view"
                  aria-pressed={!list}
                  onClick={() => toggle(false)}
                >
                  <LayoutGrid />
                </button>
                <button
                  aria-label="List view"
                  aria-pressed={list}
                  onClick={() => toggle(true)}
                >
                  <List />
                </button>
              </div>
              {result.error ? (
                <button onClick={() => refresh()}>Retry loading</button>
              ) : result.isPending ? (
                <div className="skeleton">Reading files…</div>
              ) : !shown.length ? (
                <p className="empty">
                  {mode === 0 && !query && !filter && write
                    ? "Drop files here or choose Upload"
                    : "No items here"}
                </p>
              ) : null}
              <div className={list ? "rows" : "tiles"}>
                {shown.map((i) => (
                  <article
                    key={i.id}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      inspect(i);
                    }}
                  >
                    <button
                      className="entry"
                      onClick={() =>
                        i.kind === "folder" && !i.trashed
                          ? visit(0, i.id)
                          : inspect(i)
                      }
                    >
                      <span className="preview">
                        <Preview item={i} />
                      </span>
                      <span className="caption">
                        <strong>{i.name}</strong>
                        <small>
                          {i.stars.length > 0 && "★ "}
                          {i.versions.length
                            ? size(i.versions[0].size)
                            : i.kind}{" "}
                          · {date(i.updated)}
                        </small>
                      </span>
                    </button>
                    <button
                      aria-label={"Options for " + i.name}
                      onClick={() => inspect(i)}
                    >
                      <MoreVertical />
                    </button>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      </main>
      {item && (
        <section className="properties">
          <button
            className="float-right"
            aria-label="Close properties"
            onClick={() => focus(0)}
          >
            <X />
          </button>
          <h2>{item.name}</h2>
          {!item.trashed && (
            <>
              <div className="large">
                <Preview item={item} large />
              </div>
              <div className="flex gap-1 flex-wrap">
                {item.kind === "file" && (
                  <a
                    className="primary flex items-center gap-2"
                    href={download(item)}
                    download={item.name}
                  >
                    <Download />
                    Download
                  </a>
                )}
                {item.url && (
                  <a
                    className="primary"
                    target="_blank"
                    rel="noreferrer"
                    href={item.url}
                  >
                    Open website
                  </a>
                )}
                <button
                  aria-label="Favorite"
                  aria-pressed={!!item.stars.length}
                  onClick={() => mutate("items/" + key + "/star", {})}
                >
                  <Star />
                </button>
                {write && (
                  <>
                    <button
                      onClick={() => {
                        const name = prompt("Rename", item.name);
                        if (name) void patch({ name });
                      }}
                    >
                      Rename
                    </button>
                    <button
                      onClick={() => {
                        if (confirm("Move to trash?"))
                          void patch({ trashed: true }).then(() => focus(0));
                      }}
                    >
                      Trash
                    </button>
                  </>
                )}
              </div>
              {write && (
                <>
                  <label>
                    Move to
                    <select
                      value={item.parent || ""}
                      onChange={(e) =>
                        patch({ parent: Number(e.target.value) || null })
                      }
                    >
                      <option value="">All files</option>
                      {folders
                        .filter((i) => i.id !== key)
                        .map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <button
                    onClick={() => {
                      const tags = prompt(
                        "Tags separated by commas",
                        item.tags.join(", "),
                      );
                      if (tags !== null)
                        void patch({
                          tags: tags
                            .split(",")
                            .map((t) => t.trim())
                            .filter(Boolean),
                        });
                    }}
                  >
                    Edit tags
                  </button>
                  <button
                    onClick={() => {
                      const category = prompt("Category", item.category);
                      if (category !== null) void patch({ category });
                    }}
                  >
                    Edit category
                  </button>
                </>
              )}
              <p>
                {item.category} {item.tags.map((t) => "#" + t).join(" ")}
              </p>
              {item.kind === "file" && (
                <>
                  <h3>Versions</h3>
                  {write && (
                    <label>
                      Upload new version
                      <input
                        type="file"
                        onChange={(e) => {
                          void upload(e.target.files, key);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  )}
                  {item.versions.map((v, i) => (
                    <div key={v.id} className="line">
                      <a
                        download={item.name}
                        href={v.url || download(item) + "?version=" + v.id}
                      >
                        v{item.versions.length - i} · {size(v.size)}
                      </a>
                      {i > 0 && write && (
                        <button
                          onClick={() =>
                            mutate("items/" + key + "/restore", {
                              version: v.id,
                            })
                          }
                        >
                          Restore version
                        </button>
                      )}
                    </div>
                  ))}
                  {write && import.meta.env.MODE !== "pages" && (
                    <>
                      {" "}
                      <button
                        onClick={async () => {
                          const hours = Number(
                            prompt("Link lifetime in hours, up to 168", "24"),
                          );
                          if (hours)
                            share(
                              location.origin +
                                (
                                  await api<{ url: string }>(
                                    "items/" + key + "/share",
                                    { hours },
                                  )
                                ).url,
                            );
                        }}
                      >
                        Create expiring link
                      </button>
                      <button
                        onClick={async () => {
                          if (confirm("Revoke all shared links?")) {
                            await mutate(
                              "items/" + key + "/share",
                              {},
                              "DELETE",
                            );
                            share("");
                            toast("Links revoked");
                          }
                        }}
                      >
                        Revoke links
                      </button>
                      {link && (
                        <input
                          readOnly
                          aria-label="Share link"
                          onFocus={(e) => e.target.select()}
                          value={link}
                        />
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
          {item.trashed && write && (
            <button
              onClick={() =>
                patch({ trashed: false, parent: null }).then(() => focus(0))
              }
            >
              Restore to all files
            </button>
          )}
        </section>
      )}
    </div>
  );
}
