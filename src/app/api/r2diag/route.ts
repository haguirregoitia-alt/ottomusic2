export async function GET() {
  try {
    const env = (globalThis as any).process?.env || {};

    return Response.json({
      ok: true,
      keys: Object.keys(env).filter(
        (k) =>
          k.includes("MUSIC") ||
          k.includes("R2") ||
          k.includes("BUCKET")
      ),
    });
  } catch (error) {
    return Response.json({
      ok: false,
      error: String(error),
    });
  }
}