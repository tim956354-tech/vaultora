import "dotenv/config";
import { hash, password, demo, db } from "./core.ts";
import { put } from "./store.ts";
import PDFDocument from "pdfkit";
import { PNG } from "pngjs";
if (!demo) throw Error("Local fixtures only");
function print(index: number) {
  const png = new PNG({ width: 720, height: 440 });
  const colors = [
    ["e8ebff", "8399f2", "353c84", "e59771"],
    ["ffe8d5", "f47948", "bd452b", "fff5d3"],
    ["d2f0f3", "50bca5", "075958", "ffcb71"],
  ][index];
  for (let y = 0; y < 440; y++)
    for (let x = 0; x < 720; x++) {
      const c =
        y > 380 + 68 * Math.sin(x / 130 + index)
          ? 2
          : y > 260 + 82 * Math.sin(x / 149 + index)
            ? 1
            : (x - 480 + index * 115) ** 2 + (y - 140) ** 2 < 8700
              ? 3
              : 0;
      const value = parseInt(colors[c], 16),
        i = 4 * (y * 720 + x);
      png.data.set([value >> 16, (value >> 8) & 255, value & 255, 255], i);
    }
  return PNG.sync.write(png);
}
async function brief() {
  const doc = new PDFDocument(),
    data: Buffer[] = [];
  doc.on("data", (c) => data.push(c));
  const done = new Promise<Buffer>((ok) =>
    doc.on("end", () => ok(Buffer.concat(data))),
  );
  doc
    .fontSize(32)
    .text("Coastal field notes")
    .moveDown()
    .fontSize(14)
    .text(
      "Deliver three original landscape prints for the spring exhibition. Use recycled uncoated paper. Review a physical proof in daylight before ordering the edition of 40.",
    )
    .moveDown()
    .text("Final review on Friday with the studio team.");
  doc.end();
  return done;
}
if (!(await db.user.count({ where: { email: "alex@example.test" } }))) {
  const hashValue = await hash(password.parse(process.env.DEMO_PASSWORD));
  const files = await Promise.all([
    put(print(0), "image/png"),
    put(print(1), "image/png"),
    put(print(2), "image/png"),
    put(await brief(), "application/pdf"),
    put(
      Buffer.from("Print run\n40 copies per landscape\nPaper weight 250 gsm\n"),
      "text/plain",
    ),
  ]);
  await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: "Alex Morgan",
        email: "alex@example.test",
        hash: hashValue,
      },
    });
    const members = { create: { userId: user.id, role: "Owner" } };
    const { id: spaceId } = await tx.space.create({
      data: { name: "Coastline Studio", members },
    });
    await tx.space.create({
      data: { name: "Personal drive", private: true, members },
    });
    for (const name of ["Brand assets", "Client handoff", "Print production"])
      await tx.item.create({ data: { spaceId, name, kind: "folder" } });
    for (const [index, name] of [
      "Blue hour.png",
      "Salt flats.png",
      "Tidal pool.png",
      "Creative brief.pdf",
      "Production notes.txt",
    ].entries()) {
      await tx.item.create({
        data: {
          spaceId,
          name,
          kind: "file",
          category: index < 3 ? "Illustration" : "Production",
          tags: ["spring"],
          versions: { create: files[index] },
          stars: index === 2 ? { create: { userId: user.id } } : undefined,
        },
      });
    }
    await tx.activity.create({
      data: {
        spaceId,
        actor: user.name,
        action: "Added the spring collection",
      },
    });
  });
}
await db.$disconnect();
