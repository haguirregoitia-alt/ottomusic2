
"use client";

import { useEffect, useRef, useState } from "react";

type Track = {
  id: number;
  title: string;
  artist: string;
  album?: string | null;
  file_key: string;
};

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";

  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);

  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

export default function Home() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [search, setSearch] = useState("");
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const audioRef = useRef<HTMLAudioElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const currentTrack =
    currentIndex >= 0 ? tracks[currentIndex] : null;

  const filteredTracks = tracks.filter((track) => {
    const text = `${track.title} ${track.artist} ${track.album || ""}`
      .toLowerCase();

    return text.includes(search.toLowerCase().trim());
  });

  useEffect(() => {
    async function loadTracks() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch("https://api.kilored.es");

        if (!response.ok) {
          throw new Error(`Error del servidor: ${response.status}`);
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("La API no ha devuelto una lista de canciones.");
        }

        setTracks(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "No se han podido cargar las canciones."
        );
      } finally {
        setLoading(false);
      }
    }

    loadTracks();
  }, []);

  useEffect(() => {
    const audio = audioRef.current;

    if (!audio || !currentTrack) return;

    audio.load();

    audio.play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  }, [currentIndex, currentTrack]);

  function playTrack(index: number) {
    if (index < 0 || index >= tracks.length) return;

    setCurrentIndex(index);
    setCurrentTime(0);
    setDuration(0);
  }

  async function togglePlayback() {
    const audio = audioRef.current;

    if (!audio) return;

    if (!currentTrack) {
      if (tracks.length > 0) {
        playTrack(0);
      }
      return;
    }

    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }

  function nextTrack() {
    if (tracks.length === 0) return;

    const nextIndex =
      currentIndex < 0
        ? 0
        : (currentIndex + 1) % tracks.length;

    playTrack(nextIndex);
  }

  function previousTrack() {
    if (tracks.length === 0) return;

    const previousIndex =
      currentIndex <= 0
        ? tracks.length - 1
        : currentIndex - 1;

    playTrack(previousIndex);
  }

  function handleSeek(value: string) {
    const audio = audioRef.current;
    const time = Number(value);

    if (!audio) return;

    audio.currentTime = time;
    setCurrentTime(time);
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          Otto<span>Music</span>
        </div>

        <div className="nav-title">MENÚ PRINCIPAL</div>

        <button
          className="nav-button active"
          onClick={() => setSearch("")}
        >
          <span>⌂</span>
          Inicio
        </button>

        <button
          className="nav-button"
          onClick={() => searchRef.current?.focus()}
        >
          <span>⌕</span>
          Buscar música
        </button>

        <div className="nav-title">TU MÚSICA</div>

        <button
          className="nav-button"
          onClick={() => setSearch("")}
        >
          <span>♫</span>
          Todas las canciones
        </button>
      </aside>

      <section className="main-content">
        <header className="top-header">
          <div>
            <div className="welcome-label">
              TU ESPACIO MUSICAL
            </div>

            <h1 className="page-title">
              Descubre tu música
            </h1>
          </div>

          <div className="search-box">
            <span>⌕</span>

            <input
              ref={searchRef}
              type="search"
              placeholder="Buscar canción, artista o álbum..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </header>

        <section className="hero">
          <div className="hero-label">
            OttoMusic
          </div>

          <h2>
            Toda tu música.
            <br />
            En un solo lugar.
          </h2>

          <p>
            Busca, descubre y reproduce tu colección musical.
          </p>
        </section>

        <div className="section-heading">
          <h2>
            {search ? "Resultados de búsqueda" : "Todas las canciones"}
          </h2>

          <span className="track-count">
            {filteredTracks.length} canciones
          </span>
        </div>

        {loading && (
          <div className="loading">
            Cargando tu biblioteca musical...
          </div>
        )}

        {!loading && error && (
          <div className="error-message">
            {error}
            <br />
            <br />
            Comprueba que la API de OttoMusic está disponible.
          </div>
        )}

        {!loading && !error && filteredTracks.length === 0 && (
          <div className="empty-state">
            <strong>
              {search
                ? "No encontramos esa canción"
                : "Tu biblioteca está vacía"}
            </strong>

            {search
              ? "Prueba con otro título o artista."
              : "Cuando tengas canciones en D1 aparecerán aquí."}
          </div>
        )}

        {!loading && !error && filteredTracks.length > 0 && (
          <div className="track-list">
            {filteredTracks.map((track) => {
              const originalIndex = tracks.findIndex(
                (item) => item.id === track.id
              );

              const active = currentTrack?.id === track.id;

              return (
                <div
                  key={track.id}
                  className={`track-row ${active ? "is-playing" : ""}`}
                >
                  <div className="track-number">
                    {active && isPlaying ? "♫" : track.id}
                  </div>

                  <div className="track-info">
                    <div className="track-name">
                      {track.title}
                    </div>

                    <div className="track-artist">
                      {track.artist}
                      {track.album ? ` · ${track.album}` : ""}
                    </div>
                  </div>

                  <button
                    className="play-button"
                    onClick={() => {
                      if (active) {
                        togglePlayback();
                      } else {
                        playTrack(originalIndex);
                      }
                    }}
                  >
                    {active && isPlaying ? "Pausar" : "▶ Reproducir"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <audio
        ref={audioRef}
        src={
          currentTrack
            ? `https://stream.kilored.es/${encodeURIComponent(currentTrack.file_key)}`
            : undefined
        }
        preload="metadata"
        onLoadedMetadata={(event) => {
          setDuration(event.currentTarget.duration || 0);
        }}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={nextTrack}
        onError={() => {
          setIsPlaying(false);
          setError(
            "No se ha podido reproducir este archivo. Comprueba su clave en R2."
          );
        }}
      />

      <footer className="player-bar">
        <div className="player-track">
          <strong>
            {currentTrack?.title || "Selecciona una canción"}
          </strong>

          <span>
            {currentTrack?.artist || "OttoMusic"}
          </span>
        </div>

        <div className="player-controls">
          <button
            className="control-button"
            onClick={previousTrack}
            disabled={tracks.length === 0}
            aria-label="Canción anterior"
          >
            ↶
          </button>

          <button
            className="main-play-button"
            onClick={togglePlayback}
            disabled={tracks.length === 0}
            aria-label={isPlaying ? "Pausar" : "Reproducir"}
          >
            {isPlaying ? "Ⅱ" : "▶"}
          </button>

          <button
            className="control-button"
            onClick={nextTrack}
            disabled={tracks.length === 0}
            aria-label="Siguiente canción"
          >
            ↷
          </button>
        </div>

        <div className="progress-area">
          <span>{formatTime(currentTime)}</span>

          <input
            type="range"
            min="0"
            max={duration || 0}
            step="1"
            value={Math.min(currentTime, duration || 0)}
            onChange={(event) => handleSeek(event.target.value)}
            disabled={!currentTrack || !duration}
            aria-label="Posición de reproducción"
          />

          <span>{formatTime(duration)}</span>
        </div>
      </footer>
    </main>
  );
}
