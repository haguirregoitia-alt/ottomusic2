
"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  saveOfflineTrack,
  getOfflineTrack,
  saveOfflinePlaylist,
  getAllOfflinePlaylists,
  deleteOfflinePlaylist,
    type OfflinePlaylist,
} from "@/lib/offline-storage";

type Track = {
  id: number;
  title: string;
  artist: string;
  album?: string | null;
  cover?: string | null;
  file_key: string;
};

type Lyrics = {
  trackName: string;
  artistName: string;
  albumName: string | null;
  duration: number;
  plainLyrics: string | null;
  syncedLyrics: string | null;
  hasWordSync: boolean;
};


type Playlist = {
  id: number;
  name: string;
  description?: string | null;
  visibility: "private" | "family";
  track_count: number;
  preview_covers?: (string | null)[];
};


type RepeatMode = "off" | "all" | "one";

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "0:00";

  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);

  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

type LyricsLine = {
  time: number;
  text: string;
};

function parseSyncedLyrics(syncedLyrics: string): LyricsLine[] {
  return syncedLyrics
    .split("\n")
    .map((line) => {
      const match = line.match(/^\[(\d+):(\d{2})(?:\.(\d+))?\](.*)$/);

      if (!match) return null;

      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fraction = match[3] || "0";

      const time =
        minutes * 60 +
        seconds +
        Number(`0.${fraction}`);

      return {
        time,
        text: match[4].trim()
      };
    })
    .filter((line): line is LyricsLine => line !== null);
}

export default function Home() {
  const router = useRouter();
  const [authChecking, setAuthChecking] = useState(true);
  const [isOnline, setIsOnline] = useState(
  typeof navigator !== "undefined" ? navigator.onLine : true
);
useEffect(() => {
  function handleOnline() {
    setIsOnline(true);
  }

  function handleOffline() {
    setIsOnline(false);
    setShowDownloads(true);
    setError("");
  }

  window.addEventListener("online", handleOnline);
  window.addEventListener("offline", handleOffline);

  return () => {
    window.removeEventListener("online", handleOnline);
    window.removeEventListener("offline", handleOffline);
  };
}, []);
  const [activeProfileId, setActiveProfileId] = useState<number | null>(null);
  const [downloadingPlaylistId, setDownloadingPlaylistId] = useState<number | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
    // IMPORTACIÓN DE PLAYLISTS DE SPOTIFY
  const [spotifyConnected, setSpotifyConnected] = useState(false);
  const [spotifyDisplayName, setSpotifyDisplayName] = useState("");
  const [spotifyPlaylistUrl, setSpotifyPlaylistUrl] = useState("");
  const [spotifyImporting, setSpotifyImporting] = useState(false);
  const [spotifyMessage, setSpotifyMessage] = useState("");
  const [spotifyError, setSpotifyError] = useState("");
  const [offlinePlaylists, setOfflinePlaylists] = useState<OfflinePlaylist[]>([]);
const [showDownloads, setShowDownloads] = useState(false);
  const [trackToAdd, setTrackToAdd] = useState<Track | null>(null);
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const [queue, setQueue] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [libraryTracks, setLibraryTracks] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [offlinePlaylistMode, setOfflinePlaylistMode] = useState(false);

  const [showLyrics, setShowLyrics] = useState(false);
  const [lyrics, setLyrics] = useState<Lyrics | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsError, setLyricsError] = useState("");

  const [activeLyricsLine, setActiveLyricsLine] = useState(0);
  const lyricsContainerRef = useRef<HTMLDivElement>(null);
  const lyricsLineRefs = useRef<(HTMLDivElement | null)[]>([]);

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
  const [offlineAudioUrl, setOfflineAudioUrl] = useState<string | undefined>(undefined);
  const previewAudioRef = useRef<HTMLAudioElement>(null);
  const radioLoadingRef = useRef(false);
  const smartRadioEnabledRef = useRef(false);
  const shuffledPlayedRef = useRef<number[]>([]);

  const previousPlaybackRef = useRef<{
    currentTime: number;
    wasPlaying: boolean;
  } | null>(null);

  const [previewTrack, setPreviewTrack] = useState<Track | null>(null);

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

if (data.activeProfileId == null) {
  router.replace("/seleccionar-perfil");
  return;
}

setActiveProfileId(Number(data.activeProfileId));
localStorage.setItem(
  "ottomusic_last_profile_id",
  String(data.activeProfileId)
);
setAuthChecking(false);
        } catch {
      const savedProfileId = localStorage.getItem(
        "ottomusic_last_profile_id"
      );

      if (savedProfileId) {
        setActiveProfileId(Number(savedProfileId));
        setShowDownloads(true);
        setError("");
        setLoading(false);
        setAuthChecking(false);
        return;
      }

      router.replace("/login");
    }
  }

  checkSession();
}, [router]);

useEffect(() => {
  if (activeProfileId === null) {
    setOfflinePlaylists([]);
    return;
  }

  async function loadOfflinePlaylists() {
    try {
      const savedPlaylists = await getAllOfflinePlaylists(activeProfileId!);
      setOfflinePlaylists(savedPlaylists);
    } catch (err) {
      console.error("Error al cargar las descargas:", err);
    }
  }

  loadOfflinePlaylists();
}, [activeProfileId]);

async function removeOfflinePlaylist(playlist: OfflinePlaylist) {
  const confirmed = window.confirm(
    `¿Quieres eliminar la descarga de "${playlist.name}" de este dispositivo?`
  );

  if (!confirmed || activeProfileId === null) {
    return;
  }

  try {
    await deleteOfflinePlaylist(activeProfileId, playlist.playlistId);

    const updatedPlaylists = await getAllOfflinePlaylists(activeProfileId);
    setOfflinePlaylists(updatedPlaylists);

    window.alert(`Se ha eliminado la descarga de "${playlist.name}".`);
  } catch (err) {
    console.error("Error al eliminar la descarga:", err);
    window.alert("No se ha podido eliminar la descarga.");
  }
}

  
  const currentTrack =
    currentIndex >= 0 ? tracks[currentIndex] : null;

  useEffect(() => {
  let cancelled = false;
  let objectUrl: string | null = null;

  async function loadOfflineAudio() {
    if (!offlinePlaylistMode || !currentTrack || activeProfileId === null) {
      setOfflineAudioUrl(undefined);
      return;
    }

    setOfflineAudioUrl(undefined);

    try {
      const offlineTrack = await getOfflineTrack(
        activeProfileId,
        currentTrack.id
      );

      if (!offlineTrack) {
        throw new Error("La canción no está disponible en el almacenamiento local.");
      }

      objectUrl = URL.createObjectURL(offlineTrack.blob);

      if (!cancelled) {
        setOfflineAudioUrl(objectUrl);
      } else {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (err) {
      if (!cancelled) {
        setIsPlaying(false);
        setPlaybackError(
          "No se ha podido recuperar esta canción descargada. Elimina y vuelve a descargar la playlist."
        );
        console.error("Error al recuperar audio offline:", err);
      }
    }
  }

  loadOfflineAudio();

  return () => {
    cancelled = true;

    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  };
}, [offlinePlaylistMode, currentTrack?.id, activeProfileId]);

  // Buscar las letras de la canción actual
  useEffect(() => {
    if (!currentTrack || duration <= 0) {
      setLyrics(null);
      setLyricsError("");
      return;
    }

    const controller = new AbortController();

    async function loadLyrics() {
      setLyricsLoading(true);
      setLyrics(null);
      setLyricsError("");

      try {
        const titleParts = currentTrack!.title.split(/\s+-\s+/);

        const artistFromTitle =
          titleParts.length > 1 ? titleParts[0].trim() : "";

        const cleanTitle = (
          titleParts.length > 1
            ? titleParts.slice(1).join(" - ")
            : currentTrack!.title
        )
          .replace(/\s*\(Audio Oficial\)$/i, "")
          .trim();

        const originalArtist = currentTrack!.artist
          .replace(/\s+-\s+Topic$/i, "")
          .trim();

        const cleanArtist =
          /Warner Music Spain Archivos/i.test(originalArtist)
            ? artistFromTitle || originalArtist
            : originalArtist;

        const params = new URLSearchParams({
          title: cleanTitle,
          artist: cleanArtist,
          duration: String(Math.round(duration))
        });

        const response = await fetch(
          `/api/lyrics?${params.toString()}`,
          {
            credentials: "include",
            signal: controller.signal
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error || "No se han encontrado letras."
          );
        }

        setLyrics(data);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setLyricsError(
          error instanceof Error
            ? error.message
            : "Error buscando las letras."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLyricsLoading(false);
        }
      }
    }

    loadLyrics();

    return () => controller.abort();
  }, [currentTrack?.id, duration]);

  // Calcular la línea correspondiente al momento de reproducción
  useEffect(() => {
    if (!lyrics?.syncedLyrics) {
      setActiveLyricsLine(0);
      return;
    }

    const lines = parseSyncedLyrics(lyrics.syncedLyrics);

    let activeIndex = 0;

    for (let i = 0; i < lines.length; i++) {
      if (currentTime + 1.5 >= lines[i].time) {
        activeIndex = i;
      } else {
        break;
      }
    }

    setActiveLyricsLine(activeIndex);
  }, [lyrics, currentTime]);

  // Desplazar automáticamente la línea activa
  useEffect(() => {
    if (!showLyrics) return;

    const activeLine = lyricsLineRefs.current[activeLyricsLine];

    if (activeLine) {
      activeLine.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }
  }, [activeLyricsLine, showLyrics]);

  const currentQueuePosition = currentTrack
    ? queue.indexOf(currentTrack.id)
    : -1;

  const filteredTracks = tracks.filter((track) => {
    const text = `${track.title} ${track.artist} ${track.album || ""}`
      .toLowerCase();

    return text.includes(search.toLowerCase().trim());
  });

    // COMPROBAR CONEXIÓN CON SPOTIFY
  useEffect(() => {
    let cancelled = false;

    async function checkSpotifyStatus() {
      try {
        const response = await fetch("/api/spotify/status", {
          method: "GET",
          credentials: "include",
        });

        if (!response.ok) return;

        const data = await response.json();

        if (!cancelled) {
          setSpotifyConnected(Boolean(data.connected));
          setSpotifyDisplayName(data.display_name || "");
        }
      } catch {
        // No interrumpir la carga normal de OttoMusic.
      }
    }

    const params = new URLSearchParams(window.location.search);

    if (params.get("spotify") === "connected") {
      setSpotifyMessage("Spotify se ha conectado correctamente.");
    }

    if (params.get("spotify_error")) {
      setSpotifyError(
        "No se ha podido conectar Spotify. Inténtalo de nuevo."
      );
    }

    if (params.has("spotify") || params.has("spotify_error")) {
      window.history.replaceState({}, "", window.location.pathname);
    }

    checkSpotifyStatus();

    return () => {
      cancelled = true;
    };
  }, []);

    // CONECTAR CUENTA DE SPOTIFY
  function connectSpotify() {
    window.location.href = "/api/spotify/connect";
  }

  // IMPORTAR PLAYLIST DE SPOTIFY
  async function importSpotifyPlaylist() {
    const playlistUrl = spotifyPlaylistUrl.trim();

    if (!playlistUrl) {
      setSpotifyError("Introduce el enlace de una playlist de Spotify.");
      return;
    }

    setSpotifyImporting(true);
    setSpotifyError("");
    setSpotifyMessage("");

    try {
      const response = await fetch("/api/spotify/import", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          playlist_url: playlistUrl,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se ha podido importar la playlist.");
      }

      setSpotifyMessage(
        `Playlist "${data.playlist.name}" importada correctamente. ` +
        `${data.imported} canciones añadidas; ${data.missing} no encontradas.`
      );

      setSpotifyPlaylistUrl("");

      // Actualizar la biblioteca para mostrar la nueva playlist.
      window.location.reload();
    } catch (error) {
      setSpotifyError(
        error instanceof Error
          ? error.message
          : "Error al importar la playlist."
      );
    } finally {
      setSpotifyImporting(false);
    }
  }

  // Cargar biblioteca musical
  useEffect(() => {
  async function loadPlaylists() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        "/api/playlists",
        {
          method: "GET",
          credentials: "include",
        }
      );

      if (!response.ok) {
        throw new Error(`Error del servidor: ${response.status}`);
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error("La API no ha devuelto las listas.");
      }

      
      setPlaylists(
        data.map((playlist: Playlist) => ({
          ...playlist,
          preview_covers: (() => {
            try {
              const covers = JSON.parse(
                playlist.preview_covers as unknown as string
              ) as string[];

              return covers.map(
                (cover) =>
                  `https://music-covers.sladhoc.workers.dev/${cover}`
              );
            } catch {
              return [];
            }
          })(),
        }))
      );

      setSelectedPlaylist(null);
      setTracks([]);
      setQueue([]);

        } catch (err) {
      if (!navigator.onLine) {
        setShowDownloads(true);
        setError("");
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "No se han podido cargar las listas."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  loadPlaylists();
}, []);

async function searchLibrary(query: string) {
  try {
    setLoading(true);
    setError("");

    const params = new URLSearchParams({
      search: query,
      limit: "50",
      offset: "0",
    });

    const response = await fetch(
      `/api/tracks?${params.toString()}`,
      {
        method: "GET",
        credentials: "include",
      }
    );

    if (!response.ok) {
      throw new Error(`Error al buscar canciones: ${response.status}`);
    }

    const data = await response.json();

    setLibraryTracks(
      Array.isArray(data.tracks) ? data.tracks : []
    );

  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "No se pudieron buscar las canciones."
    );
  } finally {
    setLoading(false);
  }
}

async function loadRadioRecommendations(
  artist: string,
  excludedIds: number[]
): Promise<Track[]> {
  if (!artist.trim()) return [];

  try {
    const params = new URLSearchParams({
      artist: artist.trim(),
      exclude: excludedIds.join(","),
    });

    const response = await fetch(
      `/api/radio/recommendations?${params.toString()}`,
      {
        method: "GET",
        credentials: "include",
      }
    );

    if (!response.ok) {
      console.error("[RADIO] Error API:", response.status);
      return [];
    }

    const data = await response.json();

    if (!Array.isArray(data.tracks)) {
      return [];
    }

    console.log(
      "[RADIO] Recomendaciones recibidas:",
      data.tracks
    );

    return data.tracks.slice(0, 5);

  } catch (error) {
    console.error("[RADIO] Error de conexión:", error);
    return [];
  }
}

async function startSmartRadio(): Promise<boolean> {
  if (radioLoadingRef.current || !currentTrack) {
    return false;
  }

  radioLoadingRef.current = true;

  try {
    const recommendations = await loadRadioRecommendations(
      currentTrack.artist,
      queue
    );

    console.log("[RADIO] Artista actual:", currentTrack.artist);
    console.log("[RADIO] Canciones en cola:", queue.length);
    console.log("[RADIO] Recomendaciones encontradas:", recommendations);
    console.log("[RADIO] Canción actual:", currentTrack);
    console.log("[RADIO] IDs de la cola:", queue);
    console.log("[RADIO] Índice actual:", currentIndex);

    if (recommendations.length === 0) {
      return false;
    }

    const nextIndex = tracks.length;

    setTracks((previous) => [
      ...previous,
      ...recommendations,
    ]);

    shuffledPlayedRef.current = [];

    setQueue(
      recommendations.map((track) => track.id)
    );

    setCurrentIndex(nextIndex);

    return true;
  } finally {
    radioLoadingRef.current = false;
  }
}

async function addTrackToPlaylist(
  track: Track,
  playlist: Playlist
) {
  try {
    setError("");

    const response = await fetch(
      `/api/playlists/${playlist.id}/tracks`,
      {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          track_id: track.id,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "No se pudo añadir la canción.");
    }

    // Actualizamos el contador de canciones de las listas.
    const playlistsResponse = await fetch("/api/playlists", {
      method: "GET",
      credentials: "include",
    });

    if (playlistsResponse.ok) {
      const playlistsData = await playlistsResponse.json();
      setPlaylists(playlistsData);
    }

    // Si la lista elegida ya está abierta, actualizamos su contenido.
    if (selectedPlaylist?.id === playlist.id) {
      await openPlaylist(playlist);
    }

  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "No se pudo añadir la canción."
    );
  }
}

async function removeTrackFromPlaylist(track: Track) {
  if (!selectedPlaylist) return;

  const confirmed = window.confirm(
    `¿Quieres eliminar "${track.title}" de esta lista?`
  );

  if (!confirmed) return;

  try {
    setError("");

    const response = await fetch(
      `/api/playlists/${selectedPlaylist.id}/tracks/${track.id}`,
      {
        method: "DELETE",
        credentials: "include",
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "No se pudo eliminar la canción.");
    }

    await openPlaylist(selectedPlaylist);

    const playlistsResponse = await fetch("/api/playlists", {
      method: "GET",
      credentials: "include",
    });

    if (playlistsResponse.ok) {
      const playlistsData = await playlistsResponse.json();
      setPlaylists(playlistsData);
    }

  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "No se pudo eliminar la canción."
    );
  }
}


async function renamePlaylist(playlist: Playlist) {
  const name = window.prompt(
    "Nuevo nombre para la lista:",
    playlist.name
  );

  if (!name || !name.trim() || name.trim() === playlist.name) {
    return;
  }

  try {
    setError("");

    const response = await fetch(
      `/api/playlists/${playlist.id}`,
      {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: name.trim(),
        }),
      }
    );

    if (!response.ok) {
      throw new Error("No se pudo cambiar el nombre de la lista.");
    }

    const playlistsResponse = await fetch("/api/playlists", {
      method: "GET",
      credentials: "include",
    });

    if (!playlistsResponse.ok) {
      throw new Error("No se pudo actualizar la biblioteca.");
    }

    const playlistsData = await playlistsResponse.json();
    setPlaylists(playlistsData);

    if (selectedPlaylist?.id === playlist.id) {
      setSelectedPlaylist({
        ...selectedPlaylist,
        name: name.trim(),
      });
    }

  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Error al cambiar el nombre."
    );
  }
}

async function deletePlaylist(playlist: Playlist) {
  const confirmed = window.confirm(
    `¿Seguro que quieres eliminar la lista "${playlist.name}"?`
  );

  if (!confirmed) return;

  try {
    setError("");

    const response = await fetch(
      `/api/playlists/${playlist.id}`,
      {
        method: "DELETE",
        credentials: "include",
      }
    );

    if (!response.ok) {
      throw new Error("No se pudo eliminar la lista.");
    }

    setPlaylists((current) =>
      current.filter((item) => item.id !== playlist.id)
    );

    if (selectedPlaylist?.id === playlist.id) {
      setSelectedPlaylist(null);
      setTracks([]);
      setQueue([]);
      setCurrentIndex(-1);
    }

  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Error al eliminar la lista."
    );
  }
}



async function downloadPlaylist(playlist: Playlist) {
  if (activeProfileId === null) {
    window.alert("No se ha podido identificar el perfil activo.");
    return;
  }

  if (downloadingPlaylistId !== null) {
    return;
  }

  let downloaded = 0;
  const failed: string[] = [];

  try {
    setDownloadingPlaylistId(playlist.id);
    setDownloadProgress(0);

    const response = await fetch(
      `/api/playlists/${playlist.id}/tracks`,
      {
        method: "GET",
        credentials: "include",
      }
    );

    if (!response.ok) {
      throw new Error("No se ha podido obtener el contenido de la lista.");
    }

    const playlistTracks: Track[] = await response.json();

    if (!Array.isArray(playlistTracks)) {
      throw new Error("La API no ha devuelto una lista válida de canciones.");
    }

    if (playlistTracks.length === 0) {
      throw new Error("Esta lista no contiene canciones.");
    }

    const downloadedTrackIds: number[] = [];

    for (let i = 0; i < playlistTracks.length; i++) {
      const track = playlistTracks[i];

      try {
        const audioResponse = await fetch(
          `https://stream.kilored.es/${encodeURIComponent(track.file_key)}`
        );

        if (!audioResponse.ok) {
          throw new Error("Error HTTP");
        }

        const blob = await audioResponse.blob();

        if (blob.size === 0) {
          throw new Error("Archivo vacío");
        }

        await saveOfflineTrack({
          profileId: activeProfileId,
          trackId: track.id,
          blob,
          title: track.title,
          artist: track.artist,
          album: track.album,
          savedAt: Date.now(),
        });

        downloadedTrackIds.push(track.id);
        downloaded++;
      } catch (err) {
        failed.push(track.title);
        console.warn(
          `No se ha podido descargar "${track.title}".`,
          err
        );
      }

      setDownloadProgress(
        Math.round(((i + 1) / playlistTracks.length) * 100)
      );
    }

    if (failed.length === 0 && downloaded === playlistTracks.length) {
      await saveOfflinePlaylist({
        profileId: activeProfileId,
        playlistId: playlist.id,
        name: playlist.name,
        trackIds: downloadedTrackIds,
        savedAt: Date.now(),
      });
    }

    setOfflinePlaylists(
  await getAllOfflinePlaylists(activeProfileId)
);

    let message =
      `Descarga de "${playlist.name}" finalizada.\n\n` +
      `Descargadas correctamente: ${downloaded}\n` +
      `No descargadas: ${failed.length}`;

    if (failed.length > 0) {
      message +=
        "\n\nLa lista no se ha registrado como descarga completa." +
        "\n\nCanciones con errores:\n" +
        failed.join("\n");
    }

    window.alert(message);

  } catch (err) {
    window.alert(
      err instanceof Error
        ? err.message
        : "Ha ocurrido un error al descargar la lista."
    );
  } finally {
    setDownloadingPlaylistId(null);
    setDownloadProgress(0);
  }
}




async function openPlaylist(playlist: Playlist) {
  try {
    setLoading(true);
    setError("");
    setOfflineAudioUrl(undefined);
    setOfflinePlaylistMode(false);

    const offlinePlaylist = offlinePlaylists.find(
      (item) =>
        item.playlistId === playlist.id &&
        item.profileId === activeProfileId
    );

    let playlistTracks: Track[];

    if (offlinePlaylist) {
      if (activeProfileId === null || offlinePlaylist.trackIds.length === 0) {
        throw new Error("La descarga de esta lista no es válida.");
      }

      const savedTracks = await Promise.all(
        offlinePlaylist.trackIds.map((trackId) =>
          getOfflineTrack(activeProfileId, trackId)
        )
      );

      if (savedTracks.some((track) => track === null)) {
        throw new Error(
          "La descarga está incompleta o dañada. Elimina la descarga y vuelve a descargar la playlist."
        );
      }

      playlistTracks = savedTracks.map((track) => ({
        id: track!.trackId,
        title: track!.title,
        artist: track!.artist,
        album: track!.album,
        cover: null,
        file_key: "",
      }));

      setOfflinePlaylistMode(true);
    } else {
      const response = await fetch(
        `/api/playlists/${playlist.id}/tracks`,
        {
          method: "GET",
          credentials: "include",
        }
      );

      if (!response.ok) {
        throw new Error(`Error al abrir la lista: ${response.status}`);
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error("La API no ha devuelto las canciones.");
      }

      playlistTracks = data;
    }

    smartRadioEnabledRef.current = false;
    shuffledPlayedRef.current = [];

    setTracks(playlistTracks);
    setQueue(playlistTracks.map((track) => track.id));
    setCurrentIndex(-1);
    setSelectedPlaylist(playlist);

  } catch (err) {
    setOfflinePlaylistMode(false);
    setError(
      err instanceof Error
        ? err.message
        : "No se ha podido abrir la lista."
    );
  } finally {
    setLoading(false);
  }
}

async function createPlaylist() {
  const name = window.prompt("¿Qué nombre quieres poner a la nueva lista?");

  if (!name || !name.trim()) {
    return;
  }

  try {
    setLoading(true);
    setError("");

    const response = await fetch(
      "/api/playlists",
      {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: name.trim(),
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "No se pudo crear la lista.");
    }

    const playlistsResponse = await fetch(
      "https://api.kilored.es/playlists",
      {
        method: "GET",
        credentials: "include",
      }
    );

    if (!playlistsResponse.ok) {
      const errorText = await playlistsResponse.text();

      throw new Error(
        `La lista se creó, pero falló la actualización. HTTP ${playlistsResponse.status}: ${errorText}`
      );
    }  

    const playlistsData = await playlistsResponse.json();

    setPlaylists(playlistsData);
    setSelectedPlaylist(null);
    setTracks([]);
    setQueue([]);

  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "No se pudo crear la lista."
    );
  } finally {
    setLoading(false);
  }
}

  useEffect(() => {
    const audio = previewAudioRef.current;

    if (!audio) return;

    if (!previewTrack) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      return;
    }

    audio.src = `https://stream.kilored.es/${encodeURIComponent(previewTrack.file_key)}`;
    audio.load();

    audio.play().catch(() => {
      finishPreview();
    });

    return () => {
      audio.pause();
    };
  }, [previewTrack]);

  // Aplicar volumen
  useEffect(() => {
    const audio = audioRef.current;

    if (!audio) return;

    audio.volume = volume;
    audio.muted = isMuted;
  }, [volume, isMuted]);

  // Cambiar canción
  useEffect(() => {
    const mainAudio = audioRef.current;
    const previewAudio = previewAudioRef.current;

    if (mainAudio) {
      mainAudio.volume = volume;
      mainAudio.muted = isMuted;
    }

    if (previewAudio) {
      previewAudio.volume = volume;
      previewAudio.muted = isMuted;
    }
}  , [volume, isMuted]);

  // Reproducir automáticamente la canción seleccionada
useEffect(() => {
  const audio = audioRef.current;

  if (!audio || !currentTrack || previewTrack) return;

  // En modo offline esperamos a que esté preparada la URL local.
  if (offlinePlaylistMode && !offlineAudioUrl) return;

  setPlaybackError("");
  setCurrentTime(0);
  setDuration(0);

  audio.load();

  audio.play()
    .then(() => {
      setIsPlaying(true);
    })
    .catch(() => {
      setIsPlaying(false);
      setPlaybackError("No se ha podido iniciar la reproducción.");
    });

}, [
  currentIndex,
  currentTrack?.id,
  offlinePlaylistMode,
  offlineAudioUrl,
  previewTrack,
]);


function playTrack(index: number, preserveOffline = false) {
  if (index < 0 || index >= tracks.length) return;

  if (!preserveOffline) {
    setOfflinePlaylistMode(false);
    setOfflineAudioUrl(undefined);
  }

  setCurrentIndex(index);
  setCurrentTime(0);
  setDuration(0);
  setPlaybackError("");
}



function playTrackById(id: number, preserveOffline = false) {
  const index = tracks.findIndex((track) => track.id === id);

  if (index !== -1) {
    playTrack(index, preserveOffline);
  }
}


  async function togglePlayback() {
  const audio = previewTrack
    ? previewAudioRef.current
    : audioRef.current;

  if (!audio) return;

  if (!previewTrack && !currentTrack) {
    if (tracks.length > 0) {
      playTrack(0, offlinePlaylistMode);
    }
    return;
  }

  if (offlinePlaylistMode && !previewTrack && !offlineAudioUrl) {
    setPlaybackError("Esperando a que se cargue la canción descargada. Inténtalo de nuevo en un momento.");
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

function playTrackFromSearch(track: Track) {
  const previewAudio = previewAudioRef.current;

  if (previewAudio) {
    previewAudio.pause();
    previewAudio.removeAttribute("src");
    previewAudio.load();
  }

  setPreviewTrack(null);
  previousPlaybackRef.current = null;

  // Iniciamos una sesión de reproducción independiente.
  smartRadioEnabledRef.current = true;
  setTracks([track]);
  setQueue([track.id]);
  setSelectedPlaylist(null);

  setCurrentIndex(0);
  setCurrentTime(0);
  setDuration(0);
  setPlaybackError("");
}

function finishPreview() {
  const mainAudio = audioRef.current;
  const previous = previousPlaybackRef.current;

  setPreviewTrack(null);
  previousPlaybackRef.current = null;

  if (!mainAudio || !previous) return;

  // Restauramos la posición y duración de la canción anterior.
  mainAudio.currentTime = previous.currentTime;
  setCurrentTime(previous.currentTime);
  setDuration(mainAudio.duration || 0);

  // Reanudamos solo si estaba reproduciéndose antes.
  if (previous.wasPlaying) {
    mainAudio.play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  } else {
    setIsPlaying(false);
  }
}

  // Elegir una canción aleatoria
  function playRandomTrack() {
  const played = shuffledPlayedRef.current;

  // Canciones de la cola que todavía no se han reproducido
  const available = queue.filter(
    (id) =>
      id !== currentTrack?.id &&
      !played.includes(id)
  );

  // Si todas se han reproducido, comenzamos una nueva ronda
  if (available.length === 0) {
    shuffledPlayedRef.current = currentTrack
      ? [currentTrack.id]
      : [];

    const newRound = queue.filter(
      (id) => id !== currentTrack?.id
    );

    if (newRound.length === 0) return;

    const randomId = newRound[
      Math.floor(Math.random() * newRound.length)
    ];

    shuffledPlayedRef.current.push(randomId);
    playTrackById(randomId, offlinePlaylistMode);
    return;
  }

  const randomId = available[
    Math.floor(Math.random() * available.length)
  ];

  shuffledPlayedRef.current.push(randomId);
  playTrackById(randomId, offlinePlaylistMode);
}

  // Siguiente canción manual
  function nextTrack() {
    if (previewTrack) {
      const previewAudio = previewAudioRef.current;

      if (previewAudio) {
        previewAudio.pause();
        previewAudio.removeAttribute("src");
        previewAudio.load();
      }

      setPreviewTrack(null);
      previousPlaybackRef.current = null;
    }

    if (queue.length === 0) return;

    if (shuffle) {
      playRandomTrack();
      return;
    }

    const nextPosition = currentQueuePosition < 0
      ? 0
      : (currentQueuePosition + 1) % queue.length;

    playTrackById(queue[nextPosition], offlinePlaylistMode);
  }

  // Canción anterior
  function previousTrack() {
    if (previewTrack) {
      const previewAudio = previewAudioRef.current;

      if (previewAudio) {
        previewAudio.pause();
        previewAudio.removeAttribute("src");
        previewAudio.load();
      }

      setPreviewTrack(null);
      previousPlaybackRef.current = null;
    }

    if (queue.length === 0) return;

    const audio = audioRef.current;

    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }

    const previousPosition = currentQueuePosition <= 0
      ? queue.length - 1
      : currentQueuePosition - 1;

    playTrackById(queue[previousPosition]);
  }

  // Al terminar una canción
  async function handleEnded() {
      console.log("[RADIO] Se ha ejecutado handleEnded")
  if (repeatMode === "one") {
    const audio = audioRef.current;

    if (audio) {
      audio.currentTime = 0;
      audio.play().catch(() => setIsPlaying(false));
    }

    return;
  }

    if (shuffle) {
      if (
        currentTrack &&
        !shuffledPlayedRef.current.includes(currentTrack.id)
      ) {
        shuffledPlayedRef.current.push(currentTrack.id);
      }

      const available = queue.filter(
        (id) =>
          id !== currentTrack?.id &&
          !shuffledPlayedRef.current.includes(id)
      );

      if (available.length > 0) {
        playRandomTrack();
        return;
      }

      // Se han reproducido todas las canciones de la cola
      if (repeatMode === "all" && queue.length > 0) {
        shuffledPlayedRef.current = currentTrack
          ? [currentTrack.id]
          : [];

        playRandomTrack();
        return;
      }

      // Si es radio inteligente, solicitar otra tanda
      if (!offlinePlaylistMode && smartRadioEnabledRef.current) {
        const started = await startSmartRadio();

        if (!started) {
          setIsPlaying(false);
        }

        return;
      }

    setIsPlaying(false);
    return;
  }

  const nextPosition = currentQueuePosition + 1;

  if (nextPosition < queue.length) {
    playTrackById(queue[nextPosition], offlinePlaylistMode);
    return;
  }

  if (repeatMode === "all" && queue.length > 0) {
    playTrackById(queue[0], offlinePlaylistMode);
    return;
  }

  if (offlinePlaylistMode || !smartRadioEnabledRef.current) {
  setIsPlaying(false);
  return;
}

  const started = await startSmartRadio();
  

  if (!started) {
    setIsPlaying(false);
  }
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
    const audio = previewTrack
      ? previewAudioRef.current
      : audioRef.current;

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


<div className="mobile-nav">
  <button
    onClick={() => {
      setSearch("");
      setSelectedPlaylist(null);
      setShowQueue(false);
      setShowDownloads(false);
    }}
  >
    <span>⌂</span>
    <small>Inicio</small>
  </button>

  <button
    onClick={() => {
      setSelectedPlaylist(null);
      setShowQueue(false);
      setShowDownloads(false);
      searchRef.current?.focus();
    }}
  >
    <span>⌕</span>
    <small>Buscar</small>
  </button>

  <button
    onClick={() => {
      setSearch("");
      setSelectedPlaylist(null);
      setShowQueue(false);
      setShowDownloads(false);
    }}
  >
    <span>♫</span>
    <small>Biblioteca</small>
  </button>

  <button
    onClick={() => {
      setShowQueue(false);
      setShowDownloads(true);
      setSelectedPlaylist(null);
    }}
  >
    <span>↓</span>
    <small>Descargas</small>
  </button>

  <button
    onClick={() => {
      setShowQueue(!showQueue);
      setShowDownloads(false);
      setSelectedPlaylist(null);
    }}
  >
    <span>☷</span>
    <small>Cola</small>
  </button>

  <button onClick={() => window.location.href = "/familia"}>
    <span>♙</span>
    <small>Familia</small>
  </button>
</div>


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
              onChange={(event) => {
                const value = event.target.value;
                setSearch(value);

                if (value.trim().length >= 2) {
                  searchLibrary(value.trim());
                } else {
                  setLibraryTracks([]);
                }
              }}
            />
          </div>
                </header>

        {search.trim().length >= 2 && (
          <section className="section">
            <div className="section-heading">
              <h2>Resultados de búsqueda</h2>
            </div>

            {libraryTracks.length === 0 ? (
              <p>No se han encontrado canciones.</p>
            ) : (
              <div className="track-list">
                {libraryTracks.map((track) => (
                  <div className="track-row search-track-row" key={track.id}>
                    <div className="track-info">
                      <strong>{track.title}</strong>
                      <span>{track.artist}</span>
                    </div>

                    <button
                      onClick={() => playTrackFromSearch(track)}
                    >
                      Escuchar
                    </button>

                    <button
                      onClick={() => setTrackToAdd(track)}
                    >
                      Añadir
                    </button>
                  </div>
                ))}
              </div>
            )}

            
{trackToAdd && (
  <div className="playlist-selector">
    <h3>Añadir canción a una lista</h3>

    <p>
      Elige dónde quieres añadir:
      <strong> {trackToAdd.title}</strong>
    </p>

    {playlists.length === 0 ? (
      <p>Primero debes crear una lista de reproducción.</p>
    ) : (
      <div className="playlist-selector-list">
        {playlists.map((playlist) => (
          <div
            className="playlist-selector-row"
            key={playlist.id}
          >
            <div className="playlist-selector-info">
              <strong>{playlist.name}</strong>
              <span>{playlist.track_count} canciones</span>
            </div>

            <button
              className="playlist-selector-button"
              onClick={() => {
                addTrackToPlaylist(trackToAdd, playlist);
                setTrackToAdd(null);
              }}
            >
              Seleccionar
            </button>
          </div>
        ))}
      </div>
    )}

    <button
      className="playlist-selector-cancel"
      onClick={() => setTrackToAdd(null)}
    >
      Cancelar
    </button>
  </div>
)}

          </section>
        )}

        
<div className="section-heading">
  <h2>
    {showQueue
      ? "Cola de reproducción"
      : selectedPlaylist
        ? selectedPlaylist.name
        : "Tu biblioteca"}
  </h2>

  {!showQueue && !showDownloads && (
    <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
      {selectedPlaylist && (
        <button
          className="control-button"
          onClick={() => {
            setSelectedPlaylist(null);
            setTracks([]);
            setQueue([]);
            setSearch("");
          }}
        >
          ← Volver a mis listas
        </button>
      )}

      {!selectedPlaylist && (
        <button
          className="play-button"
          onClick={createPlaylist}
        >
          + Crear nueva lista
        </button>
      )}
    </div>
  )}

  {showQueue && (
    <span className="track-count">
      {queueTracks.length} canciones
    </span>
  )}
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
  queueTracks.map((track, index) => {
      const active = currentTrack?.id === track.id;

      return (
        <div
          key={track.id}
          className={`track-row queue-track-row ${!track.cover ? "no-track-cover" : ""} ${active ? "is-playing" : ""}`}
        >
          {track.cover ? (
            <img
              className="track-cover"
              src={`https://music-covers.sladhoc.workers.dev/${track.cover}`}
              alt=""
            />
          ) : (
            <div className="track-cover track-cover-placeholder">
              ♫
            </div>
          )}
          
          <div className="track-number">
            {active && isPlaying ? "♫" : index + 1}
          </div>

          {track.cover && (
            <img
              className="track-cover"
              src={`https://music-covers.sladhoc.workers.dev/${track.cover}`}
              alt=""
             />
           )}

          <div className="track-info">
            <div className="track-name">{track.title}</div>
            <div className="track-artist">{track.artist}</div>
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
    })
)}

{/* IMPORTAR PLAYLISTS DE SPOTIFY */}
{!showQueue && !showDownloads && !selectedPlaylist && (
  <div
    style={{
      background: "#15151d",
      border: "1px solid #30303d",
      borderRadius: "12px",
      padding: "16px",
      marginBottom: "18px",
    }}
  >
    <h3 style={{ margin: "0 0 12px 0" }}>
      Importar desde Spotify
    </h3>

    {spotifyConnected ? (
      <>
        <p style={{ margin: "0 0 12px 0", color: "#a1a1aa" }}>
          <span style={{ color: "#22c55e" }}>● Conectado</span>
          {" — "}
          {spotifyDisplayName || "Cuenta de Spotify"}
        </p>

        <input
          type="url"
          value={spotifyPlaylistUrl}
          onChange={(event) => setSpotifyPlaylistUrl(event.target.value)}
          placeholder="Pega el enlace de una playlist de Spotify"
          style={{
            width: "100%",
            padding: "12px",
            borderRadius: "8px",
            border: "1px solid #3f3f46",
            background: "#09090d",
            color: "white",
            marginBottom: "10px",
            boxSizing: "border-box",
          }}
        />

        <button
          className="control-button"
          onClick={importSpotifyPlaylist}
          disabled={spotifyImporting}
        >
          {spotifyImporting ? "Importando..." : "Importar playlist"}
        </button>
      </>
    ) : (
      <>
        <p style={{ color: "#a1a1aa", margin: "0 0 12px 0" }}>
          Conecta tu cuenta para importar tus playlists públicas y privadas.
        </p>

        <button
          className="control-button"
          onClick={connectSpotify}
        >
          Conectar con Spotify
        </button>
      </>
    )}

    {spotifyMessage && (
      <p style={{ color: "#22c55e", marginTop: "12px" }}>
        {spotifyMessage}
      </p>
    )}

    {spotifyError && (
      <p style={{ color: "#ef4444", marginTop: "12px" }}>
        {spotifyError}
      </p>
    )}
  </div>
)}

{!loading && !error && !showQueue && !showDownloads && !selectedPlaylist && (
  playlists.length === 0 ? (
    <div className="empty-state">
      <strong>Tu biblioteca está vacía</strong>
      Crea tu primera lista para organizar tu música.
    </div>
  ) : (
    
    <div className="track-list">
      {playlists.map((playlist) => (
        <div
          key={playlist.id}
          className="library-playlist-card"
        >
          
    <div
      className="playlist-cover-grid library-playlist-cover"
      onClick={() => openPlaylist(playlist)}
      style={{ cursor: "pointer" }}
    >
      {[0, 1, 2, 3].map((index) => (
        <div className="playlist-cover-cell" key={index}>
          {playlist.preview_covers?.[index] ? (
            <img
              src={playlist.preview_covers[index] as string}
              alt=""
            />
          ) : (
            <div className="playlist-cover-empty">♫</div>
          )}
        </div>
      ))}
    </div>


          <div
            className="track-info"
            onClick={() => openPlaylist(playlist)}
            style={{ cursor: "pointer" }}
          >
            <div className="track-name">
  {playlist.name}

  {offlinePlaylists.some(
    (item) =>
      item.playlistId === playlist.id &&
      item.profileId === activeProfileId
  ) && (
    <span
      style={{
        color: "#65d6a5",
        fontSize: "11px",
        fontWeight: "bold",
        marginLeft: "10px",
        whiteSpace: "nowrap",
      }}
    >
      ↓ DESCARGADA
    </span>
  )}

  {offlinePlaylists.some(
    (item) =>
      item.playlistId === playlist.id &&
      item.profileId === activeProfileId
  ) && (
    <button
      className="play-button"
      style={{
        marginLeft: "10px",
        fontSize: "11px",
        padding: "4px 8px",
      }}
      onClick={(event) => {
        event.stopPropagation();

        const downloadedPlaylist = offlinePlaylists.find(
          (item) =>
            item.playlistId === playlist.id &&
            item.profileId === activeProfileId
        );

        if (downloadedPlaylist) {
          removeOfflinePlaylist(downloadedPlaylist);
        }
      }}
    >
      Eliminar descarga
    </button>
  )}
</div>

            <div className="track-artist">
              {playlist.track_count} canciones
            </div>
          </div>

          <div className="playlist-actions">
            <button
              className="play-button"
              onClick={() => openPlaylist(playlist)}
            >
              Abrir lista →
            </button>

            <button
              className="play-button"
              onClick={() => renamePlaylist(playlist)}
            >
              Renombrar
            </button>

            <button
              className="play-button"
              onClick={() => deletePlaylist(playlist)}
            >
              Eliminar
            </button>
          </div>
          <button
  className="play-button"
  disabled={downloadingPlaylistId !== null}
  onClick={() => downloadPlaylist(playlist)}
>
  {downloadingPlaylistId === playlist.id
    ? `Descargando ${downloadProgress}%`
    : "↓ Descargar"}
</button>
        </div>
      ))}
    </div>

  )
)}

{!loading && !error && !showQueue && showDownloads && (
  <div className="track-list downloads-list">
    <h2>Descargas</h2>

    {offlinePlaylists.length === 0 ? (
      <div className="empty-state">
        <strong>No tienes listas descargadas</strong>
        <span>
          Descarga una playlist desde Biblioteca para escucharla sin conexión.
        </span>
      </div>
    ) : (
      offlinePlaylists.map((playlist) => (
        <div className="track-row playlist-row" key={playlist.id}>
          <div className="track-info">
            <div className="track-name">{playlist.name}</div>
            <div className="track-artist">
              {playlist.trackIds.length} canciones descargadas
            </div>
          </div>

          <div className="playlist-actions">
  <button
    className="play-button"
    onClick={() => {
      const savedPlaylist: Playlist = {
        id: playlist.playlistId,
        name: playlist.name,
        visibility: "private",
        track_count: playlist.trackIds.length,
      };

      openPlaylist(savedPlaylist);
      setShowDownloads(false);
    }}
  >
    Reproducir
  </button>

  <button
    className="play-button"
    onClick={() => removeOfflinePlaylist(playlist)}
  >
    Eliminar descarga
  </button>
</div>
        </div>
      ))
    )}
  </div>
)}

{!loading && !error && !showQueue && selectedPlaylist && (
  filteredTracks.length === 0 ? (
    <div className="empty-state">
      <strong>
        {search ? "No encontramos esa canción" : "Esta lista está vacía"}
      </strong>
      {search
        ? "Prueba con otro título o artista."
        : "Más adelante podrás añadir canciones desde el buscador."}
    </div>
  ) : (
    <div className="track-list">
      {filteredTracks.map((track) => {
        const originalIndex = tracks.findIndex(
          (item) => item.id === track.id
        );

        const active = currentTrack?.id === track.id;

        return (
          <div
            key={track.id}
            className={`track-row queue-track-row ${!track.cover ? "no-track-cover" : ""} ${active ? "is-playing" : ""}`}
      >
            <div className="track-number">
              {active && isPlaying ? "♫" : track.id}
            </div>

            {track.cover && (
              <img
                className="track-cover"
                src={`https://music-covers.sladhoc.workers.dev/${track.cover}`}
                alt=""
              />
            )}

            <div className="track-info">
              <div className="track-name">{track.title}</div>

              <div className="track-artist">
                {track.artist}
                {track.album ? ` · ${track.album}` : ""}
              </div>
            </div>

            <div className="track-actions">
              <button
                className="play-button"
                onClick={() => {
                  if (active) {
                    togglePlayback();
                  } else {
                    if (!offlinePlaylistMode) {
  setOfflinePlaylistMode(false);
  setOfflineAudioUrl(undefined);
}

setCurrentIndex(originalIndex);
setCurrentTime(0);
setDuration(0);
setPlaybackError("");
                  }
                }}
              >
                {active && isPlaying ? "Pausar" : "▶ Reproducir"}
              </button>

              <button
                className="play-button"
                onClick={() => removeTrackFromPlaylist(track)}
              >
                Eliminar
              </button>
            </div>
          </div>
        );
      })}
    </div>
  )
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


      </section>

      <audio
        ref={audioRef}
        src={
  offlinePlaylistMode
    ? offlineAudioUrl
    : currentTrack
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
  if (offlinePlaylistMode && !offlineAudioUrl) {
    return;
  }

  setIsPlaying(false);
  setPlaybackError(
    offlinePlaylistMode
      ? "No se ha podido reproducir esta canción descargada. Elimina y vuelve a descargar la playlist."
      : "No se ha podido reproducir esta canción. Comprueba su archivo en R2."
  );
}}
      />

      <audio
        ref={previewAudioRef}
        preload="none"
        onLoadedMetadata={(event) => {
          setDuration(event.currentTarget.duration || 0);
        }}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime);
        }}
        onPlay={() => setIsPlaying(true)}
        onEnded={finishPreview}
        onError={finishPreview}
      />

      <footer className="player-bar">

        <div className="player-track">
          <strong>
            {currentTrack?.title || "Selecciona una canción"}
          </strong>

          <span>
  {currentTrack?.artist || "OttoMusic"}
</span>

{currentTrack && offlinePlaylistMode && (
  <span
    style={{
      color: "#65d6a5",
      fontSize: "11px",
      fontWeight: "bold",
      marginTop: "3px",
    }}
  >
    ↓ REPRODUCCIÓN OFFLINE
  </span>
)}

{currentTrack && !offlinePlaylistMode && (
  <span
    style={{
      color: "#888",
      fontSize: "11px",
      marginTop: "3px",
    }}
  >
    ● REPRODUCCIÓN ONLINE
  </span>
)}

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
            onClick={() => {
              shuffledPlayedRef.current = currentTrack
                ? [currentTrack.id]
                : [];

              setShuffle((current) => !current);
            }}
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
            disabled={(!currentTrack && !previewTrack) || !duration}
            aria-label="Posición de reproducción"
          />

          <span>{formatTime(duration)}</span>
        </div>


        <button
          className="control-button player-queue-button"
          onClick={() => setShowQueue(!showQueue)}
          title="Mostrar cola de reproducción"
          style={{
            color: showQueue ? "#65d6a5" : "inherit"
          }}
        >
          ☷
        </button>

              <button
        type="button"
        className="control-button"
        onClick={() => setShowLyrics(true)}
        title="Mostrar letras"
        aria-label="Mostrar letras"
        disabled={!currentTrack}
        style={{
          color: showLyrics ? "#65d6a5" : "inherit",
          opacity: currentTrack ? 1 : 0.4
        }}
      >
        ♫
      </button>

      </footer>

      {showLyrics && (
  <div
    style={{
      position: "fixed",
      inset: 0,
      zIndex: 10000,
      background: "#09090d",
      color: "white",
      display: "flex",
      flexDirection: "column",
      padding: "24px",
      overflow: "hidden"
    }}
  >
    <div style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: "24px"
    }}>
      <span style={{ fontSize: "18px", fontWeight: 700 }}>
        Letras
      </span>

      <button
        type="button"
        onClick={() => setShowLyrics(false)}
        className="control-button"
        aria-label="Cerrar letras"
        style={{ fontSize: "24px" }}
      >
        ✕
      </button>
    </div>

    
<div style={{
  display: "flex",
  alignItems: "center",
  gap: "20px",
  marginBottom: "24px"
}}>
  <div style={{ minWidth: 0 }}>
    <div style={{
      fontSize: "25px",
      fontWeight: 800,
      lineHeight: 1.2,
      letterSpacing: "-0.5px",
      color: "#ffffff"
    }}>
      {currentTrack?.title
        ?.replace(/^[^-]+\s+-\s+/, "")
        .replace(/\s*\(Audio Oficial\)$/i, "")}
    </div>

    <div style={{
      color: "#d0c8d8",
      fontSize: "16px",
      marginTop: "9px",
      fontWeight: 500
    }}>
      {currentTrack?.artist
        ?.replace(/\s+-\s+Topic$/i, "")
        .replace(
          /Warner Music Spain Archivos/i,
          currentTrack?.title.match(/^(.+?)\s+-\s+/)?.[1] || "Mari Trini"
        )}
    </div>
  </div>
</div>

<div
  ref={lyricsContainerRef}
  style={{
    flex: 1,
    overflowY: "auto",
    textAlign: "center",
    padding: "20px 10px"
  }}
>
  {lyricsLoading && (
    <p style={{ color: "#aaa" }}>
      Buscando letras...
    </p>
  )}

  {!lyricsLoading && lyricsError && (
    <p style={{ color: "#aaa", fontSize: "18px" }}>
      {lyricsError}
    </p>
  )}

  {!lyricsLoading && lyrics && (
    lyrics.syncedLyrics
      ? parseSyncedLyrics(lyrics.syncedLyrics).map((line, index) => (
          <div
            key={index}
            ref={(element) => {
              lyricsLineRefs.current[index] = element;
            }}
            style={{
              fontSize: index === activeLyricsLine ? "25px" : "19px",
              fontWeight: index === activeLyricsLine ? 700 : 400,
              color: index === activeLyricsLine ? "#ffffff" : "#777",
              opacity: index === activeLyricsLine ? 1 : 0.65,
              margin: "22px 0",
              transition: "all 0.3s ease"
            }}
          >
            {line.text}
          </div>
        ))
      : lyrics.plainLyrics?.split("\n").map((line, index) => (
          <div
            key={index}
            style={{
              fontSize: "19px",
              color: "#ddd",
              margin: "12px 0"
            }}
          >
            {line || "\u00A0"}
          </div>
        ))
  )}
</div>
</div>
)}

</main>
);
}
