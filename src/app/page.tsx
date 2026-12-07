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
      .then((r) => r.json())
      .then((data) => setTracks(data));
  }, []);

  return (
    <main className="min-h-screen bg-black text-white p-8">
      <h1 className="text-5xl font-bold mb-8">
        Ottomusic
      </h1>

      <audio
        className="w-full mb-8"
        controls
        src={currentTrack}
      />

      <div className="space-y-4">
        {tracks.map((track) => (
          <div
            key={track.id}
            className="border border-gray-700 p-4 rounded"
          >
            <h2 className="font-bold">
              {track.title}
            </h2>

            <p className="text-gray-400">
              {track.artist}
            </p>

            <button
              className="mt-2 px-4 py-2 bg-blue-600 rounded"
              onClick={() =>
                setCurrentTrack(
                  `https://stream.kilored.es/${track.file_key}`
                )
              }
            >
              Reproducir
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}
