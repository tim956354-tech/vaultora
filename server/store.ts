import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getStore } from "@netlify/blobs";
const blobs = () => getStore({ name: "vaultora", consistency: "strong" });
const Bucket = process.env.S3_BUCKET!;
const client = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION || "us-east-1",
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_KEY!,
    secretAccessKey: process.env.S3_SECRET!,
  },
});
export async function put(bytes: Buffer, mime: string) {
  const object = crypto.randomUUID();
  if (process.env.NETLIFY_DB_URL) {
    await blobs().set(object, new Uint8Array(bytes).buffer);
    return { object, mime, size: bytes.length };
  }
  await client.send(
    new PutObjectCommand({
      Bucket,
      Key: object,
      Body: bytes,
      ContentType: mime,
    }),
  );
  return { object, mime, size: bytes.length };
}
export async function read(Key: string) {
  if (process.env.NETLIFY_DB_URL) {
    const data = await blobs().get(Key, { type: "arrayBuffer" });
    if (!data) throw Error("File missing");
    return Buffer.from(data);
  }
  const result = await client.send(new GetObjectCommand({ Bucket, Key }));
  return Buffer.from(await result.Body!.transformToByteArray());
}
export async function remove(Key: string) {
  if (process.env.NETLIFY_DB_URL) return blobs().delete(Key);
  await client.send(new DeleteObjectCommand({ Bucket, Key }));
}
