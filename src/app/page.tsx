export default function Home() {
  return (
    <main className="min-h-screen bg-black text-white flex flex-col items-center justify-center">
      <h1 className="text-6xl font-bold">
        Ottomusic
      </h1>

      <p className="mt-4 text-gray-400">
        Tu biblioteca musical privada
      </p>

      <div className="mt-10">
        <audio
          controls
          preload="metadata"
          src="https://stream.kilored.es"
        />
      </div>
    </main>
  );
}
