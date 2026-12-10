
"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Track = {
  id: number;
  title: string;
  artist: string;
  album?: string | null;
  file_key: string;
};

type RepeatMode = "off" | "all" | "one";

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";

  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);

  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

export default function Home() {
  const router = useRouter();
  const [authChecking, setAuthChecking] = useState(true);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [queue, setQueue] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [currentIndex, setCurrentIndex] = useState(-1);

  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [playbackError, setPlaybackError] = useState("");

  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>("off");
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [showQueue, setShowQueue] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Comprobar sesión antes de mostrar el dashboard
useEffect(() => {
  async function checkSession() {
    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok || !data.authenticated) {
        router.replace("/login");
        return;
      }

      setAuthChecking(false);
    } catch {
      router.replace("/login");
    }
  }

  checkSession();
}, [router]);

  const currentTrack =
    currentIndex >= 0 ? tracks[currentIndex] : null;

  const currentQueuePosition = currentTrack
    ? queue.indexOf(currentTrack.id)
    : -1;

  const filteredTracks = tracks.filter((track) => {
    const text = `${track.title} ${track.artist} ${track.album || ""}`
      .toLowerCase();

    return text.includes(search.toLowerCase().trim());
  });

  // Cargar biblioteca musical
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
        setQueue(data.map((track: Track) => track.id));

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

  // Aplicar volumen
  useEffect(() => {
    const audio = audioRef.current;

    if (!audio) return;

    audio.volume = volume;
    audio.muted = isMuted;
  }, [volume, isMuted]);

  // Cambiar canción
  useEffect(() => {
    const audio = audioRef.current;

    if (!audio || !currentTrack) return;

    setPlaybackError("");
    audio.load();

    audio.play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));

  }, [currentIndex]);

  function playTrack(index: number) {
    if (index < 0 || index >= tracks.length) return;

    setCurrentIndex(index);
    setCurrentTime(0);
    setDuration(0);
    setPlaybackError("");
  }

  function playTrackById(id: number) {
    const index = tracks.findIndex((track) => track.id === id);

    if (index !== -1) {
      playTrack(index);
    }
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
        setPlaybackError("");
      } catch {
        setIsPlaying(false);
        setPlaybackError("No se ha podido iniciar la reproducción.");
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }

  // Elegir una canción aleatoria
  function playRandomTrack() {
    const available = queue.filter((id) => id !== currentTrack?.id);

    if (available.length === 0) {
      if (currentTrack) {
        const audio = audioRef.current;
        if (audio) {
          audio.currentTime = 0;
          audio.play().catch(() => setIsPlaying(false));
        }
      }
      return;
    }

    const randomId = available[
      Math.floor(Math.random() * available.length)
    ];

    playTrackById(randomId);
  }

  // Siguiente canción manual
  function nextTrack() {
    if (queue.length === 0) return;

    if (shuffle) {
      playRandomTrack();
      return;
    }

    const nextPosition = currentQueuePosition < 0
      ? 0
      : (currentQueuePosition + 1) % queue.length;

    playTrackById(queue[nextPosition]);
  }

  // Canción anterior
  function previousTrack() {
    if (queue.length === 0) return;

    const audio = audioRef.current;

    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }

    const previousPosition = currentQueuePosition <= 0
      ? queue.length - 1
      : currentQueuePosition - 1;

    playTrackById(queue[previousPosition]);
  }

  // Al terminar una canción
  function handleEnded() {
    if (repeatMode === "one") {
      const audio = audioRef.current;

      if (audio) {
        audio.currentTime = 0;
        audio.play().catch(() => setIsPlaying(false));
      }

      return;
    }

    if (shuffle) {
      playRandomTrack();
      return;
    }

    const nextPosition = currentQueuePosition + 1;

    if (nextPosition < queue.length) {
      playTrackById(queue[nextPosition]);
      return;
    }

    if (repeatMode === "all" && queue.length > 0) {
      playTrackById(queue[0]);
      return;
    }

    setIsPlaying(false);
  }

  // Cambiar modo de repetición
  function changeRepeatMode() {
    setRepeatMode((current) => {
      if (current === "off") return "all";
      if (current === "all") return "one";
      return "off";
    });
  }

  // Cambiar posición de una canción en la cola
  function moveQueueItem(index: number, direction: number) {
    const newIndex = index + direction;

    if (newIndex < 0 || newIndex >= queue.length) return;

    setQueue((current) => {
      const updated = [...current];

      [updated[index], updated[newIndex]] =
        [updated[newIndex], updated[index]];

      return updated;
    });
  }

  function handleSeek(value: string) {
    const audio = audioRef.current;
    const time = Number(value);

    if (!audio) return;

    audio.currentTime = time;
    setCurrentTime(time);
  }

  function toggleMute() {
    setIsMuted((current) => !current);
  }

  const queueTracks = queue
    .map((id) => tracks.find((track) => track.id === id))
    .filter((track): track is Track => Boolean(track));

   if (authChecking) {
  return (
    <div className="loading">
      Comprobando sesión...
    </div>
  );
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

        <button
          className="nav-button"
          onClick={() => setShowQueue(!showQueue)}
        >
          <span>☷</span>
          Cola de reproducción
        </button>

        <button
          className="nav-button"
          onClick={() => window.location.href = "/familia"}
        >
          <span>♙</span>
          Gestión familiar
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
            {showQueue
              ? "Cola de reproducción"
              : search
                ? "Resultados de búsqueda"
                : "Todas las canciones"}
          </h2>

          <span className="track-count">
            {showQueue
              ? queueTracks.length
              : filteredTracks.length} canciones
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

        {!loading && !error && showQueue && (
          <div style={{
            display: "flex",
            flexDirection: "column",
            gap: "10px",
            marginBottom: "30px"
          }}>
            {queueTracks.map((track, index) => {
              const active = currentTrack?.id === track.id;

              return (
                <div
                  key={track.id}
                  className={`track-row ${active ? "is-playing" : ""}`}
                >
                  <div className="track-number">
                    {active && isPlaying ? "♫" : index + 1}
                  </div>

                  <div className="track-info">
                    <div className="track-name">
                      {track.title}
                    </div>

                    <div className="track-artist">
                      {track.artist}
                    </div>
                  </div>

                  <div style={{
                    display: "flex",
                    gap: "5px",
                    alignItems: "center"
                  }}>
                    <button
                      className="control-button"
                      title="Subir en la cola"
                      disabled={index === 0}
                      onClick={() => moveQueueItem(index, -1)}
                    >
                      ↑
                    </button>

                    <button
                      className="control-button"
                      title="Bajar en la cola"
                      disabled={index === queueTracks.length - 1}
                      onClick={() => moveQueueItem(index, 1)}
                    >
                      ↓
                    </button>

                    <button
                      className="play-button"
                      onClick={() => playTrackById(track.id)}
                    >
                      ▶ Reproducir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!loading && !error && !showQueue && filteredTracks.length === 0 && (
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

        {!loading && !error && !showQueue && filteredTracks.length > 0 && (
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
        onEnded={handleEnded}
        onError={() => {
          setIsPlaying(false);
          setPlaybackError(
            "No se ha podido reproducir esta canción. Comprueba su archivo en R2."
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

          {playbackError && (
            <span style={{ color: "#ff7777", fontSize: "11px" }}>
              {playbackError}
            </span>
          )}
        </div>

        <div className="player-controls">

          
          <button
            type="button"
            className="control-button"
            onClick={() => setShuffle((current) => !current)}
            title={shuffle ? "Desactivar reproducción aleatoria" : "Activar reproducción aleatoria"}
            aria-label="Reproducción aleatoria"
            aria-pressed={shuffle}
            style={{
              color: shuffle ? "#65d6a5" : "#888",
              background: shuffle ? "rgba(101, 214, 165, 0.18)" : "transparent",
              border: shuffle ? "1px solid #65d6a5" : "1px solid transparent",
              borderRadius: "8px",
              opacity: 1,
              cursor: "pointer"
            }}
          >
            🔀
          </button>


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

          
          <button
            type="button"
            className="control-button"
            onClick={changeRepeatMode}
            title={
              repeatMode === "off"
                ? "Activar repetición"
                : repeatMode === "all"
                  ? "Repetir toda la cola"
                  : "Repetir canción"
            }
            aria-label="Modo de repetición"
            aria-pressed={repeatMode !== "off"}
            style={{
              color: repeatMode !== "off" ? "#65d6a5" : "#888",
              background: repeatMode !== "off" ? "rgba(101, 214, 165, 0.18)" : "transparent",
              border: repeatMode !== "off" ? "1px solid #65d6a5" : "1px solid transparent",
              borderRadius: "8px",
              opacity: 1,
              cursor: "pointer"
            }}
          >
            {repeatMode === "one" ? "🔂" : "🔁"}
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

        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          minWidth: "110px"
        }}>
          <button
            className="control-button"
            onClick={toggleMute}
            title={isMuted ? "Activar sonido" : "Silenciar"}
          >
            {isMuted || volume === 0 ? "🔇" : "🔊"}
          </button>

          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={volume}
            onChange={(event) => {
              setVolume(Number(event.target.value));
              setIsMuted(false);
            }}
            aria-label="Volumen"
            style={{ width: "85px", accentColor: "#65d6a5" }}
          />
        </div>

        <button
          className="control-button"
          onClick={() => setShowQueue(!showQueue)}
          title="Mostrar cola de reproducción"
          style={{
            color: showQueue ? "#65d6a5" : "inherit"
          }}
        >
          ☷
        </button>

      </footer>

    </main>
  );
}
