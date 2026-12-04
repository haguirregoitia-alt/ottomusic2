export async function GET() {
  return Response.json({
    env: Object.keys(process.env).filter(
      k =>
        k.includes("BUCKET") ||
        k.includes("R2") ||
        k.includes("MUSIC")
    ),
  });
}