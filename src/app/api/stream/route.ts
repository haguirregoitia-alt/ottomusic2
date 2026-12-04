export async function GET(
  request: Request,
  context: { cloudflare?: { env: { MUSIC_BUCKET: R2Bucket } } }
) {
  const bucket = context.cloudflare?.env?.MUSIC_BUCKET;

  if (!bucket) {
    return new Response("MUSIC_BUCKET no disponible", {
      status: 500,
    });
  }

  const object = await bucket.get("Wham-Last-Christmas.mp3");

  if (!object) {
    return new Response("Archivo no encontrado", {
      status: 404,
    });
  }

  return new Response(object.body, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "public, max-age=3600",
    },
  });
}