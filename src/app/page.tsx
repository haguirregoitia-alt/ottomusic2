export default function Home() {
  return (
    <main className="min-h-screen bg-black text-white flex flex-col items-center justify-center">
      <h1 className="text-6xl font-bold">
        Ottomusic
      </h1>

      <audio
        controls
        className="mt-10"
        src="/api/track/1"
      />

    </main>
  );
}