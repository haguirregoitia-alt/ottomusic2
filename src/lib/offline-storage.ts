
const DB_NAME = "ottomusic-offline";
const DB_VERSION = 2;
const STORE_NAME = "tracks";
const PLAYLIST_STORE_NAME = "playlists";

export interface OfflineTrack {
  id: string;
  profileId: number;
  trackId: number;
  blob: Blob;
  title: string;
  artist: string;
  album?: string | null;
  savedAt: number;
}

export interface OfflinePlaylist {
  id: string;
  profileId: number;
  playlistId: number;
  name: string;
  trackIds: number[];
  savedAt: number;
}

function createTrackKey(profileId: number, trackId: number): string {
  return `${profileId}:${trackId}`;
}

function createPlaylistKey(profileId: number, playlistId: number): string {
  return `${profileId}:${playlistId}`;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("El almacenamiento offline no está disponible."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }

      if (!db.objectStoreNames.contains(PLAYLIST_STORE_NAME)) {
        db.createObjectStore(PLAYLIST_STORE_NAME, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(
      request.error || new Error("No se pudo abrir el almacenamiento.")
    );
  });
}

export async function saveOfflineTrack(
  track: Omit<OfflineTrack, "id">
): Promise<void> {
  const db = await openDatabase();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");

      transaction.objectStore(STORE_NAME).put({
        ...track,
        id: createTrackKey(track.profileId, track.trackId),
      });

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(
        transaction.error || new Error("No se pudo guardar la canción.")
      );
      transaction.onabort = () => reject(
        transaction.error || new Error("Se canceló el almacenamiento.")
      );
    });
  } finally {
    db.close();
  }
}

export async function getOfflineTrack(
  profileId: number,
  trackId: number
): Promise<OfflineTrack | null> {
  const db = await openDatabase();

  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readonly");
      const request = transaction.objectStore(STORE_NAME).get(
        createTrackKey(profileId, trackId)
      );

      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(
        request.error || new Error("No se pudo recuperar la canción.")
      );
    });
  } finally {
    db.close();
  }
}

export async function deleteOfflineTrack(
  profileId: number,
  trackId: number
): Promise<void> {
  const db = await openDatabase();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");

      transaction.objectStore(STORE_NAME).delete(
        createTrackKey(profileId, trackId)
      );

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(
        transaction.error || new Error("No se pudo eliminar la canción.")
      );
      transaction.onabort = () => reject(
        transaction.error || new Error("Se canceló la eliminación.")
      );
    });
  } finally {
    db.close();
  }
}

export async function getAllOfflineTracks(
  profileId: number
): Promise<OfflineTrack[]> {
  const db = await openDatabase();

  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readonly");
      const request = transaction.objectStore(STORE_NAME).getAll();

      request.onsuccess = () => {
        const tracks = (request.result ?? []) as OfflineTrack[];
        resolve(tracks.filter((track) => track.profileId === profileId));
      };

      request.onerror = () => reject(
        request.error || new Error("No se pudieron consultar las canciones.")
      );
    });
  } finally {
    db.close();
  }
}

export async function saveOfflinePlaylist(
  playlist: Omit<OfflinePlaylist, "id">
): Promise<void> {
  const db = await openDatabase();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(PLAYLIST_STORE_NAME, "readwrite");

      transaction.objectStore(PLAYLIST_STORE_NAME).put({
        ...playlist,
        id: createPlaylistKey(playlist.profileId, playlist.playlistId),
      });

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(
        transaction.error || new Error("No se pudo registrar la playlist.")
      );
      transaction.onabort = () => reject(
        transaction.error || new Error("Se canceló el registro de la playlist.")
      );
    });
  } finally {
    db.close();
  }
}

export async function getOfflinePlaylist(
  profileId: number,
  playlistId: number
): Promise<OfflinePlaylist | null> {
  const db = await openDatabase();

  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(PLAYLIST_STORE_NAME, "readonly");
      const request = transaction.objectStore(PLAYLIST_STORE_NAME).get(
        createPlaylistKey(profileId, playlistId)
      );

      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(
        request.error || new Error("No se pudo recuperar la playlist.")
      );
    });
  } finally {
    db.close();
  }
}

export async function getAllOfflinePlaylists(
  profileId: number
): Promise<OfflinePlaylist[]> {
  const db = await openDatabase();

  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(PLAYLIST_STORE_NAME, "readonly");
      const request = transaction.objectStore(PLAYLIST_STORE_NAME).getAll();

      request.onsuccess = () => {
        const playlists = (request.result ?? []) as OfflinePlaylist[];
        resolve(playlists.filter((playlist) => playlist.profileId === profileId));
      };

      request.onerror = () => reject(
        request.error || new Error("No se pudieron consultar las playlists.")
      );
    });
  } finally {
    db.close();
  }
}

export async function deleteOfflinePlaylist(
  profileId: number,
  playlistId: number
): Promise<void> {
  const db = await openDatabase();

  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(
        [PLAYLIST_STORE_NAME, STORE_NAME],
        "readwrite"
      );

      const playlistStore = transaction.objectStore(PLAYLIST_STORE_NAME);
      const trackStore = transaction.objectStore(STORE_NAME);

      const playlistRequest = playlistStore.getAll();

      playlistRequest.onsuccess = () => {
        const playlists = playlistRequest.result as OfflinePlaylist[];

        const remainingPlaylists = playlists.filter(
          (playlist) =>
            playlist.profileId !== profileId ||
            playlist.playlistId !== playlistId
        );

        const deletedPlaylist = playlists.find(
          (playlist) =>
            playlist.profileId === profileId &&
            playlist.playlistId === playlistId
        );

        playlistStore.delete(createPlaylistKey(profileId, playlistId));

        if (deletedPlaylist) {
          const tracksUsedElsewhere = new Set<number>();

          for (const playlist of remainingPlaylists) {
            if (playlist.profileId === profileId) {
              for (const trackId of playlist.trackIds) {
                tracksUsedElsewhere.add(trackId);
              }
            }
          }

          for (const trackId of deletedPlaylist.trackIds) {
            if (!tracksUsedElsewhere.has(trackId)) {
              trackStore.delete(createTrackKey(profileId, trackId));
            }
          }
        }
      };

      playlistRequest.onerror = () => {
        transaction.abort();
        reject(
          playlistRequest.error ||
          new Error("No se pudieron consultar las playlists.")
        );
      };

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(
        transaction.error || new Error("No se pudo eliminar la playlist.")
      );
      transaction.onabort = () => reject(
        transaction.error || new Error("Se canceló la eliminación.")
      );
    });
  } finally {
    db.close();
  }
}
