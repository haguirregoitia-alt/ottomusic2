"use client";

import { useEffect, useState } from "react";

type Track = {
  id: number;
  title: string;
  artist: string;
  file_key: string;
};

export default function Home() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [currentTrack, setCurrentTrack] = useState("");

  useEffect(() => {
    fetch("https://api.kilored.es")
      .then((response) => response.json())
      .then((data) => setTracks(data))
      .catch((error) =>
        console.error("Error cargando catálogo:", error)
      );
  }, []);

  return (
    <main className="min-h-screen bg-black text-white p-8">
      <h1 className="text-5xl font-bold mb-8">
        Ottomusic
      </h1>

      <audio
        className="w-full mb-10"
        controls
        src={currentTrack}
      />

      <div className="space-y-4">
        {tracks.map((track) => (
          <div
            key={track.id}
            className="border border-gray-700 rounded-lg p-4 flex justify-between items-center"
          >
            <div>
              <h2 className="font-semibold text-lg">
                {track.title}
              </h2>

              <p className="text-gray-400">
                {track.artist}
              </p>
            </div>

            <button
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded"
              onClick={() => {
                setCurrentTrack(
                  `https://stream.kilored.es/${track.file_key}`
                );
              }}
            >
              Reproducir
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}