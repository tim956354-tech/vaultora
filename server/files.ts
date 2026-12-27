import multer from "multer";
import { fileTypeFromBuffer } from "file-type";
import { fail } from "./core.ts";
export const upload = multer({
  limits: {
    fileSize: (process.env.NETLIFY_DB_URL ? 3 : 16) * 1024 * 1024,
    fields: 8,
    files: 1,
    fieldSize: 8192,
  },
}).single("file");
export async function inspect(file: Express.Multer.File) {
  const bytes = file.buffer;
  const types: Record<string, string[]> = {
    "image/jpeg": ["jpg", "jpeg"],
    "image/png": ["png"],
    "image/webp": ["webp"],
    "application/pdf": ["pdf"],
    "audio/mpeg": ["mp3"],
    "video/mp4": ["mp4"],
    "audio/wav": ["wav"],
    "text/plain": ["txt"],
  };
  let mime = (await fileTypeFromBuffer(bytes).catch(() => undefined))?.mime;
  if (
    !mime &&
    bytes.length &&
    !bytes.includes(0) &&
    !bytes.toString().includes("�")
  )
    mime = "text/plain";
  const name = file.originalname.replace(/[^a-zA-Z0-9_. -]/g, "_").slice(-120);
  if (
    !mime ||
    file.mimetype !== mime ||
    !types[mime]?.includes(name.split(".").pop()!.toLowerCase()) ||
    !bytes.length
  )
    fail(415, "Choose a matching JPG, PNG, WebP, PDF, TXT, MP3, WAV or MP4");
  return { name, mime, bytes };
}
