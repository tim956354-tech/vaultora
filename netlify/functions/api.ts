import serverless from "serverless-http";

export const config = { path: "/api/*" };

async function initialize() {
  const { app, finish } = await import("../../server/core.ts");
  await import("../../server/routes.ts");
  finish();
  return serverless(app, { binary: true });
}
let ready: ReturnType<typeof initialize> | undefined;
type Context = { ip: string; site: { url: string }; requestId: string };
type Result = {
  statusCode: number;
  headers: Record<string, string>;
  cookies?: string[];
  isBase64Encoded: boolean;
  body: string;
};

export default async function handler(request: Request, context: Context) {
  const url = new URL(request.url);
  if (!process.env.NETLIFY_DB_URL)
    return Response.json({ error: "Database unavailable" }, { status: 503 });
  process.env.URL ||= context.site.url;
  if (!url.pathname.startsWith("/api/"))
    return new Response(null, { status: 404 });
  const invoke = await (ready ??= initialize());
  const headers = new Headers(request.headers);
  for (const name of ["forwarded", "x-forwarded-for", "transfer-encoding"])
    headers.delete(name);
  const body = Buffer.from(await request.arrayBuffer());
  headers.set("content-length", String(body.length));
  const out = (await invoke(
    {
      version: "2.0",
      rawPath: url.pathname,
      rawQueryString: url.search.slice(1),
      headers: Object.fromEntries(headers),
      body,
      requestContext: {
        requestId: context.requestId,
        http: { method: request.method, sourceIp: context.ip },
      },
    },
    {},
  )) as Result;
  const responseHeaders = new Headers(out.headers);
  for (const name of ["connection", "transfer-encoding", "content-length"])
    responseHeaders.delete(name);
  for (const value of out.cookies || [])
    responseHeaders.append("set-cookie", value);
  const empty =
    request.method === "HEAD" || [204, 205, 304].includes(out.statusCode);
  const payload = empty
    ? null
    : out.isBase64Encoded
      ? new Uint8Array(Buffer.from(out.body, "base64"))
      : out.body;
  return new Response(payload, {
    status: out.statusCode,
    headers: responseHeaders,
  });
}
