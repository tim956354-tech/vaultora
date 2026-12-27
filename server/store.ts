import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import "dotenv/config";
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
  const result = await client.send(new GetObjectCommand({ Bucket, Key }));
  return Buffer.from(await result.Body!.transformToByteArray());
}
export async function remove(Key: string) {
  await client.send(new DeleteObjectCommand({ Bucket, Key }));
}
