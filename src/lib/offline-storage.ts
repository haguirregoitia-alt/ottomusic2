
const DB_NAME = "ottomusic-offline";
const DB_VERSION = 1;
const STORE_NAME = "tracks";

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

function createTrackKey(profileId: number, trackId: number): string {
  return `${profileId}:${trackId}`;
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
