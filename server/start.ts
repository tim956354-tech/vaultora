import "dotenv/config";
import { app, db, origin, finish } from "./core.ts";
import "./routes.ts";
finish();
const server = app.listen(
  Number(process.env.PORT),
  process.env.BIND || "127.0.0.1",
  () => console.info(JSON.stringify({ ready: origin })),
);
function stop() {
  server.close(async () => {
    await db.$disconnect();
    process.exit(0);
  });
  setTimeout(() => server.closeAllConnections(), 2000).unref();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
