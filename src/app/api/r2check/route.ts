import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function GET() {
  const ctx = getCloudflareContext();

  return Response.json({
    bucketDisponible: !!ctx.env.MUSIC_BUCKET,
  });
}