export async function GET() {
  return new Response(
    "R2 listo",
    {
      headers: {
        "Content-Type": "text/plain",
      },
    }
  );
}