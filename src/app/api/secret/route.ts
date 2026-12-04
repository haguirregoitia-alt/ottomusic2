export async function GET() {
  return Response.json({
    value: process.env.TEST_VALUE ?? "no-encontrada",
  });
}