
const MAX_ATTEMPTS = 8;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MIN_INTERVAL_MS = 5000;

// Clave gratuita de prueba de TheAudioDB.
const THEAUDIODB_API_KEY = "123";

function json(data, status = 200) {
  return Response.json(data, { status });
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function exactMatch(artist, album, foundArtist, foundAlbum) {
  return (
    normalize(artist) === normalize(foundArtist) &&
    normalize(album) === normalize(foundAlbum)
  );
}

function retryDate(response, fallbackMs) {
  const header = response?.headers?.get("Retry-After");

  if (header) {
    const seconds = Number(header);

    if (Number.isFinite(seconds) && seconds >= 0) {
      return new Date(Date.now() + seconds * 1000).toISOString();
    }

    const date = Date.parse(header);

    if (Number.isFinite(date) && date > Date.now()) {
      return new Date(date).toISOString();
    }
  }

  return new Date(Date.now() + fallbackMs).toISOString();
}

class ProviderError extends Error {
  constructor(provider, status, nextAttemptAt) {
    super(`${provider} respondió: ${status}`);
    this.provider = provider;
    this.status = status;
    this.nextAttemptAt = nextAttemptAt;
  }
}

async function downloadImage(imageUrl, provider = "Catálogo") {
  if (!imageUrl || !/^https:\/\//i.test(imageUrl)) {
    throw new Error("URL de portada no válida");
  }

  const response = await fetch(imageUrl);

  if (response.status === 429 || response.status === 503) {
    throw new ProviderError(
      provider,
      response.status,
      retryDate(response, 30 * 60 * 1000)
    );
  }

  if (!response.ok) {
    const error = Object.assign(
      new Error(`Error descargando imagen: ${response.status}`),
      { status: response.status }
    );
    throw error;
  }

  const contentType = response.headers.get("Content-Type") || "";

  if (!contentType.toLowerCase().startsWith("image/")) {
    throw new Error("El archivo recibido no es una imagen");
  }

  const declaredLength = Number(
    response.headers.get("Content-Length") || 0
  );

  if (declaredLength > MAX_IMAGE_SIZE) {
    throw new Error("La imagen supera el tamaño máximo permitido");
  }

  const data = await response.arrayBuffer();

  if (!data.byteLength) {
    throw new Error("La imagen está vacía");
  }

  if (data.byteLength > MAX_IMAGE_SIZE) {
    throw new Error("La imagen supera el tamaño máximo permitido");
  }

  return {
    data,
    contentType
  };
}

// --------------------------------------------------
// THEAUDIODB
// --------------------------------------------------

async function searchAudioDB(artist, album) {
  const params = new URLSearchParams({
    s: artist,
    a: album
  });

  const response = await fetch(
    `https://www.theaudiodb.com/api/v1/json/${THEAUDIODB_API_KEY}/searchalbum.php?${params}`
  );

  if (response.status === 429 || response.status === 503) {
    throw new ProviderError(
      "TheAudioDB",
      response.status,
      retryDate(response, 30 * 60 * 1000)
    );
  }

  if (!response.ok) {
    throw new Error(`TheAudioDB respondió: ${response.status}`);
  }

  const data = await response.json();

  const candidate = (data.album || []).find(item =>
    exactMatch(
      artist,
      album,
      item.strArtist,
      item.strAlbum
    )
  );

  if (!candidate) {
    return null;
  }

  const imageUrl =
    candidate.strAlbumThumbHQ ||
    candidate.strAlbumThumb ||
    "";

  if (!imageUrl) {
    return null;
  }

  return {
    imageUrl,
    source: "TheAudioDB",
    artist: candidate.strArtist,
    album: candidate.strAlbum
  };
}

// --------------------------------------------------
// APPLE MUSIC
// --------------------------------------------------

async function searchApple(artist, album) {
  const term = `${artist} ${album}`;

  const params = new URLSearchParams({
    term,
    entity: "album",
    limit: "10",
    country: "ES"
  });

  const response = await fetch(
    `https://itunes.apple.com/search?${params}`
  );

  if (response.status === 429 || response.status === 503) {
    throw new ProviderError(
      "Apple Music",
      response.status,
      retryDate(response, 60 * 60 * 1000)
    );
  }

  if (!response.ok) {
    throw new Error(`Apple Music respondió: ${response.status}`);
  }

  const data = await response.json();

  const candidate = (data.results || []).find(item =>
    exactMatch(
      artist,
      album,
      item.artistName,
      item.collectionName
    )
  );

  if (!candidate) {
    return null;
  }

  let imageUrl = candidate.artworkUrl100 || "";

  if (imageUrl) {
    imageUrl = imageUrl.replace(
      /\/\d+x\d+bb\./,
      "/600x600bb."
    );
  }

  if (!imageUrl) {
    return null;
  }

  return {
    imageUrl,
    source: "Apple Music",
    artist: candidate.artistName,
    album: candidate.collectionName
  };
}

// --------------------------------------------------
// DEEZER
// --------------------------------------------------

async function searchDeezer(artist, album) {
  const params = new URLSearchParams({
    q: `${artist} ${album}`,
    limit: "10"
  });

  const response = await fetch(
    `https://api.deezer.com/search/album?${params}`
  );

  if (response.status === 429 || response.status === 503) {
    throw new ProviderError(
      "Deezer",
      response.status,
      retryDate(response, 30 * 60 * 1000)
    );
  }

  if (!response.ok) {
    throw new Error(`Deezer respondió: ${response.status}`);
  }

  const data = await response.json();

  if (data.error) {
    throw new Error(
      `Deezer: ${data.error.message || "Error en la búsqueda"}`
    );
  }

  const candidate = (data.data || []).find(item =>
    exactMatch(
      artist,
      album,
      item.artist?.name,
      item.title
    )
  );

  if (!candidate) {
    return null;
  }

  const imageUrl =
    candidate.cover_xl ||
    candidate.cover_big ||
    candidate.cover_medium ||
    "";

  if (!imageUrl) {
    return null;
  }

  return {
    imageUrl,
    source: "Deezer",
    artist: candidate.artist.name,
    album: candidate.title
  };
}

// --------------------------------------------------
// MUSICBRAINZ + COVER ART ARCHIVE
// --------------------------------------------------

async function searchMusicBrainz(artist, album) {
  const query = `release:"${album}" AND artist:"${artist}"`;

  const params = new URLSearchParams({
    query,
    fmt: "json",
    limit: "5"
  });

  const response = await fetch(
    `https://musicbrainz.org/ws/2/release/?${params}`,
    {
      headers: {
        "User-Agent": "OttoMusicCovers/1.0",
        "Accept": "application/json"
      }
    }
  );

  if (response.status === 429 || response.status === 503) {
    throw new ProviderError(
      "MusicBrainz",
      response.status,
      retryDate(response, 30 * 60 * 1000)
    );
  }

  if (!response.ok) {
    throw new Error(`MusicBrainz respondió: ${response.status}`);
  }

  const data = await response.json();

  const candidate = (data.releases || []).find(release => {
    const foundArtist = (release["artist-credit"] || [])
      .map(item =>
        item.name || item.artist?.name || ""
      )
      .join("");

    return exactMatch(
      artist,
      album,
      foundArtist,
      release.title
    );
  });

  if (!candidate) {
    return null;
  }

  return {
    imageUrl:
      `https://coverartarchive.org/release/${candidate.id}/front-500`,
    source: "MusicBrainz + Cover Art Archive",
    artist: (candidate["artist-credit"] || [])
      .map(item =>
        item.name || item.artist?.name || ""
      )
      .join(""),
    album: candidate.title
  };
}

// --------------------------------------------------
// DISCOGS
// --------------------------------------------------

async function searchDiscogs(artist, album, env) {
  if (!env.DISCOGS_TOKEN) {
    throw new Error(
      "Falta configurar el secreto DISCOGS_TOKEN en Cloudflare"
    );
  }

  const params = new URLSearchParams({
    type: "release",
    artist,
    release_title: album,
    per_page: "10"
  });

  const response = await fetch(
    `https://api.discogs.com/database/search?${params}`,
    {
      headers: {
        "User-Agent": "OttoMusicCovers/1.0",
        "Authorization": `Discogs token=${env.DISCOGS_TOKEN}`,
        "Accept": "application/json"
      }
    }
  );

  if (
    response.status === 429 ||
    response.status === 503
  ) {
    throw new ProviderError(
      "Discogs",
      response.status,
      retryDate(response, 60 * 60 * 1000)
    );
  }

  if (!response.ok) {
    throw new Error(`Discogs respondió: ${response.status}`);
  }

  const data = await response.json();

  // Discogs suele devolver el título con el formato:
  // Artista - Álbum.
  const candidate = (data.results || []).find(item => {
    const title = String(item.title || "");
    const parts = title.split(/\s+-\s+/);

    if (parts.length < 2) {
      return false;
    }

    const foundArtist = parts[0];
    const foundAlbum = parts.slice(1).join(" - ");

    return exactMatch(
      artist,
      album,
      foundArtist,
      foundAlbum
    );
  });

  if (!candidate) {
    return null;
  }

  const imageUrl =
    candidate.cover_image ||
    candidate.thumb ||
    "";

  if (!imageUrl) {
    return null;
  }

  return {
    imageUrl,
    source: "Discogs",
    artist,
    album,
    discogsId: candidate.id || null
  };
}

// --------------------------------------------------
// GESTIÓN DE ERRORES DE LA COLA
// --------------------------------------------------

async function markQueueError(env, queueItem, error) {
  const attempts = queueItem.attempts || 0;

  const manual = attempts >= MAX_ATTEMPTS;

  const nextAttempt =
    error.nextAttemptAt ||
    new Date(Date.now() + 15 * 60 * 1000).toISOString();

  await env.DB.prepare(`
    UPDATE album_cover_queue
    SET
      status = ?,
      next_attempt_at = ?,
      last_error = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(
    manual ? "manual" : "retry",
    manual ? null : nextAttempt,
    String(error.message || error).slice(0, 1000),
    queueItem.id
  ).run();

  return {
    status: manual ? "manual" : "retry",
    attempts,
    next_attempt_at: manual ? null : nextAttempt,
    error: error.message || String(error)
  };
}

// --------------------------------------------------
// PROCESAR SIGUIENTE ÁLBUM
// --------------------------------------------------

async function processNext(env) {
  // Recuperar tareas bloqueadas por una interrupción.
  await env.DB.prepare(`
    UPDATE album_cover_queue
    SET
      status = 'retry',
      next_attempt_at = CURRENT_TIMESTAMP,
      last_error = 'Proceso interrumpido; tarea recuperada',
      updated_at = CURRENT_TIMESTAMP
    WHERE status = 'processing'
      AND julianday(updated_at) < julianday('now', '-15 minutes')
  `).run();

  // Primero pending y después retry.
  const item = await env.DB.prepare(`
    SELECT *
    FROM album_cover_queue
    WHERE status IN ('pending', 'retry')
      AND (
        next_attempt_at IS NULL
        OR julianday(next_attempt_at) <= julianday('now')
      )
    ORDER BY
      CASE
        WHEN status = 'pending' THEN 0
        WHEN status = 'retry' THEN 1
        ELSE 2
      END ASC,
      id ASC
    LIMIT 1
  `).first();

  if (!item) {
    const next = await env.DB.prepare(`
      SELECT MIN(next_attempt_at) AS proximo
      FROM album_cover_queue
      WHERE status IN ('pending', 'retry')
    `).first();

    return json({
      success: true,
      mensaje: "No hay álbumes disponibles para procesar ahora",
      proximo_intento: next?.proximo || null
    });
  }

  // Bloquear el álbum.
  const claim = await env.DB.prepare(`
    UPDATE album_cover_queue
    SET
      status = 'processing',
      attempts = attempts + 1,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND status IN ('pending', 'retry')
      AND (
        next_attempt_at IS NULL
        OR julianday(next_attempt_at) <= julianday('now')
      )
  `).bind(item.id).run();

  if (!claim.meta || claim.meta.changes !== 1) {
    return json({
      success: false,
      mensaje: "El álbum ya está siendo procesado por otra petición"
    }, 409);
  }

  const queueItem = await env.DB.prepare(`
    SELECT *
    FROM album_cover_queue
    WHERE id = ?
  `).bind(item.id).first();

  const artist = queueItem.artist;
  const album = queueItem.album;

  let candidate = null;
  let image = null;
  const warnings = [];
  let providerRetryAt = null;

  function rememberRetry(date) {
    if (!date) return;

    if (
      !providerRetryAt ||
      Date.parse(date) > Date.parse(providerRetryAt)
    ) {
      providerRetryAt = date;
    }
  }

  try {
    // Orden definitivo:
    // Deezer, TheAudioDB, Apple, MusicBrainz y Discogs.
    const providers = [
      {
        name: "Deezer",
        search: () => searchDeezer(artist, album)
      },
      {
        name: "TheAudioDB",
        search: () => searchAudioDB(artist, album)
      },
      {
        name: "Apple Music",
        search: () => searchApple(artist, album)
      },
      {
        name: "MusicBrainz",
        search: () => searchMusicBrainz(artist, album)
      },
      {
        name: "Discogs",
        search: () => searchDiscogs(artist, album, env)
      }
    ];

    for (const provider of providers) {
      let found = null;

      try {
        found = await provider.search();

      } catch (error) {
        warnings.push(`${provider.name}: ${error.message}`);

        if (error instanceof ProviderError) {
          rememberRetry(error.nextAttemptAt);
        }

        continue;
      }

      if (!found) {
        continue;
      }

      try {
        image = await downloadImage(
          found.imageUrl,
          provider.name
        );

        candidate = found;
        break;

      } catch (error) {
        warnings.push(
          `${provider.name} (portada): ${error.message}`
        );

        if (error instanceof ProviderError) {
          rememberRetry(error.nextAttemptAt);

        } else if (
          error.status !== 404 &&
          error.status !== 410
        ) {
          rememberRetry(
            new Date(Date.now() + 15 * 60 * 1000).toISOString()
          );
        }

        image = null;
        candidate = null;
      }
    }

    if (!candidate || !image) {
      if (providerRetryAt) {
        const retryError = Object.assign(
          new Error(
            warnings.join(" | ") ||
            "Los catálogos externos no están disponibles temporalmente"
          ),
          { nextAttemptAt: providerRetryAt }
        );

        throw retryError;
      }

      await env.DB.prepare(`
        UPDATE album_cover_queue
        SET
          status = 'manual',
          next_attempt_at = NULL,
          last_error = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(
        warnings.length
          ? warnings.join(" | ")
          : "No se encontró una portada válida para este álbum",
        queueItem.id
      ).run();

      return json({
        success: true,
        status: "manual",
        artista: artist,
        album,
        avisos: warnings,
        mensaje: "No se ha guardado ninguna portada; requiere revisión"
      });
    }

    // Guardar imagen validada en R2.
    const r2Key = `covers/albums/queue-${queueItem.id}.jpg`;

    await env.MUSIC_BUCKET.put(r2Key, image.data, {
      httpMetadata: {
        contentType: image.contentType
      },
      customMetadata: {
        artist,
        album,
        source: candidate.source
      }
    });

    // Actualizar todas las canciones de ese álbum.
    await env.DB.prepare(`
      UPDATE track_catalog
      SET
        cover_url = ?,
        catalog_source = ?
      WHERE catalog_status = 'verified'
        AND LOWER(TRIM(proposed_artist)) = ?
        AND LOWER(TRIM(proposed_album)) = ?
    `).bind(
      r2Key,
      candidate.source,
      queueItem.artist_key,
      queueItem.album_key
    ).run();

    // Actualizar también la tabla principal.
    await env.DB.prepare(`
      UPDATE tracks
      SET cover = ?
      WHERE file_key IN (
        SELECT file_key
        FROM track_catalog
        WHERE catalog_status = 'verified'
          AND LOWER(TRIM(proposed_artist)) = ?
          AND LOWER(TRIM(proposed_album)) = ?
      )
    `).bind(
      r2Key,
      queueItem.artist_key,
      queueItem.album_key
    ).run();

    // Marcar álbum como completado.
    await env.DB.prepare(`
      UPDATE album_cover_queue
      SET
        status = 'completed',
        cover_r2_key = ?,
        catalog_source = ?,
        last_error = NULL,
        next_attempt_at = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(
      r2Key,
      candidate.source,
      queueItem.id
    ).run();

    // Separación entre procesos consecutivos.
    const siguienteIntento = new Date(
      Date.now() + MIN_INTERVAL_MS
    ).toISOString();

    await env.DB.prepare(`
      UPDATE album_cover_queue
      SET
        next_attempt_at = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE status = 'pending'
        AND (
          next_attempt_at IS NULL
          OR julianday(next_attempt_at) < julianday(?)
        )
    `).bind(
      siguienteIntento,
      siguienteIntento
    ).run();

    return json({
      success: true,
      status: "completed",
      artista: artist,
      album,
      portada_r2: r2Key,
      fuente: candidate.source,
      bytes: image.data.byteLength,
      avisos: warnings,
      mensaje: "Portada validada, guardada y canciones actualizadas"
    });

  } catch (error) {
    if (!error.nextAttemptAt && providerRetryAt) {
      error.nextAttemptAt = providerRetryAt;
    }

    const result = await markQueueError(
      env,
      queueItem,
      error
    );

    return json({
      success: false,
      artista: artist,
      album,
      ...result
    });
  }
}

// --------------------------------------------------
// WORKER PRINCIPAL
// --------------------------------------------------

export default {
  scheduled(controller, env, ctx) {
    ctx.waitUntil(
      processNext(env).catch(error => {
        console.error("Error en el proceso automático de portadas:", error);
      })
    );
  },

  async fetch(request, env) {
    try {
      const url = new URL(request.url);

      
      // SERVIR PORTADAS DESDE R2 (RUTA PÚBLICA)
      if (
        request.method === "GET" &&
        url.pathname.startsWith("/covers/albums/")
      ) {
        const key = url.pathname.slice(1);

        // Solo permitir archivos JPG de la carpeta de portadas.
        if (
          !/^covers\/albums\/[a-zA-Z0-9_-]+\.jpg$/i.test(key)
        ) {
          return json({
            success: false,
            error: "Ruta de portada no válida"
          }, 400);
        }

        const object = await env.MUSIC_BUCKET.get(key);

        if (!object) {
          return json({
            success: false,
            error: "Portada no encontrada"
          }, 404);
        }

        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set("Cache-Control", "public, max-age=86400");
        headers.set("X-Content-Type-Options", "nosniff");

        return new Response(object.body, {
          status: 200,
          headers
        });
      }



      // AUTORIZACIÓN
      const authorization = request.headers.get("Authorization");

      if (
        !env.COVERS_TOKEN ||
        authorization !== `Bearer ${env.COVERS_TOKEN}`
      ) {
        return json({
          success: false,
          error: "Acceso no autorizado"
        }, 401);
      }

      // CONSULTAR ESTADO DE LA COLA
      if (
        request.method === "GET" &&
        url.pathname === "/queue"
      ) {
        const counts = await env.DB.prepare(`
          SELECT status, COUNT(*) AS total
          FROM album_cover_queue
          GROUP BY status
          ORDER BY status
        `).all();

        const items = await env.DB.prepare(`
          SELECT
            id,
            artist,
            album,
            status,
            attempts,
            next_attempt_at,
            cover_r2_key,
            catalog_source,
            last_error
          FROM album_cover_queue
          ORDER BY id
        `).all();

        return json({
          success: true,
          resumen: counts.results || [],
          albumes: items.results || []
        });
      }

      // PROCESAR UN SOLO ÁLBUM
      if (
        request.method === "POST" &&
        url.pathname === "/process-next"
      ) {
        return await processNext(env);
      }

      // REACTIVAR ÁLBUMES EN ESTADO RETRY
      if (
        request.method === "POST" &&
        url.pathname === "/retry"
      ) {
        const result = await env.DB.prepare(`
          UPDATE album_cover_queue
          SET
            status = 'pending',
            next_attempt_at = NULL,
            last_error = NULL,
            updated_at = CURRENT_TIMESTAMP
          WHERE status = 'retry'
        `).run();

        return json({
          success: true,
          reactivados: result.meta?.changes || 0,
          mensaje: "Álbumes con errores temporales reactivados"
        });
      }

      // GUARDAR PORTADA DE BRYAN FERRY
      if (
        request.method === "POST" &&
        url.pathname === "/save-bryan"
      ) {
        const trackId = 4;
        const r2Key = "covers/albums/4.jpg";

        const imageUrl =
          "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/f0/06/d5/f006d538-140b-012f-b852-a8873081d6fd/13ULAIM48843.rgb.jpg/1500x1500bb.jpg";

        const track = await env.DB.prepare(`
          SELECT track_id, proposed_artist, proposed_album,
                 catalog_status, cover_url
          FROM track_catalog
          WHERE track_id = ?
        `).bind(trackId).first();

        if (
          !track ||
          track.catalog_status !== "verified" ||
          track.proposed_artist !== "Bryan Ferry" ||
          track.proposed_album !== "Boys and Girls"
        ) {
          return json({
            success: false,
            error: "El registro no coincide con el álbum autorizado"
          }, 400);
        }

        if (track.cover_url) {
          return json({
            success: false,
            error: "Este registro ya tiene una portada",
            portada_actual: track.cover_url
          }, 409);
        }

        const image = await downloadImage(imageUrl);

        await env.MUSIC_BUCKET.put(r2Key, image.data, {
          httpMetadata: {
            contentType: image.contentType
          },
          customMetadata: {
            artist: "Bryan Ferry",
            album: "Boys and Girls",
            source: "Shazam / Apple Music"
          }
        });

        await env.DB.prepare(`
          UPDATE track_catalog
          SET
            cover_url = ?,
            catalog_source = 'Shazam / Apple Music'
          WHERE track_id = ?
        `).bind(r2Key, trackId).run();

        await env.DB.prepare(`
          UPDATE tracks
          SET cover = ?
          WHERE file_key = (
            SELECT file_key
            FROM track_catalog
            WHERE track_id = ?
          )
        `).bind(r2Key, trackId).run();

        await env.DB.prepare(`
          UPDATE album_cover_queue
          SET
            status = 'completed',
            cover_r2_key = ?,
            catalog_source = 'Shazam / Apple Music',
            last_error = NULL,
            updated_at = CURRENT_TIMESTAMP
          WHERE artist_key = 'bryan ferry'
            AND album_key = 'boys and girls'
        `).bind(r2Key).run();

        return json({
          success: true,
          mensaje: "Portada de Bryan Ferry guardada correctamente",
          archivo_r2: r2Key,
          tipo_imagen: image.contentType,
          bytes_guardados: image.data.byteLength
        });
      }

      // BÚSQUEDA INDIVIDUAL HÍBRIDA
      if (
        request.method === "GET" &&
        url.pathname === "/"
      ) {
        const trackId = Number(
          url.searchParams.get("track_id")
        );

        if (!Number.isInteger(trackId) || trackId <= 0) {
          return json({
            success: false,
            error: "Indica un track_id válido"
          }, 400);
        }

        const track = await env.DB.prepare(`
          SELECT *
          FROM track_catalog
          WHERE track_id = ?
        `).bind(trackId).first();

        if (!track || track.catalog_status !== "verified") {
          return json({
            success: false,
            error: "Canción no encontrada o no verificada"
          }, 404);
        }

        const artista = track.proposed_artist;
        const album = track.proposed_album;

        const resultado = {
          success: true,
          cancion: {
            id: track.track_id,
            artista,
            album,
            portada_actual: track.cover_url
          },
          theaudiodb: [],
          apple_music: [],
          musicbrainz: [],
          discogs: [],
          avisos: []
        };

        // THEAUDIODB
        try {
          const audioDB = await searchAudioDB(artista, album);

          if (audioDB) {
            resultado.theaudiodb.push({
              artista: audioDB.artist,
              album: audioDB.album,
              fuente: audioDB.source,
              portada: audioDB.imageUrl
            });
          }

        } catch (error) {
          resultado.avisos.push(
            `TheAudioDB: ${error.message}`
          );
        }

        // APPLE MUSIC
        try {
          const term = `${artista} ${album}`;

          const appleParams = new URLSearchParams({
            term,
            entity: "album",
            limit: "10",
            country: "ES"
          });

          const appleResponse = await fetch(
            `https://itunes.apple.com/search?${appleParams}`
          );

          if (!appleResponse.ok) {
            throw new Error(
              `Apple Music respondió: ${appleResponse.status}`
            );
          }

          const appleData = await appleResponse.json();

          resultado.apple_music =
            (appleData.results || [])
              .map(item => {
                const artistaEncontrado = item.artistName || "";
                const albumEncontrado = item.collectionName || "";

                let puntuacion = 0;

                if (
                  normalize(artistaEncontrado) === normalize(artista)
                ) {
                  puntuacion += 60;
                } else if (
                  normalize(artistaEncontrado).includes(normalize(artista)) ||
                  normalize(artista).includes(normalize(artistaEncontrado))
                ) {
                  puntuacion += 30;
                }

                if (
                  normalize(albumEncontrado) === normalize(album)
                ) {
                  puntuacion += 40;
                } else if (
                  normalize(albumEncontrado).includes(normalize(album)) ||
                  normalize(album).includes(normalize(albumEncontrado))
                ) {
                  puntuacion += 20;
                }

                let portada = item.artworkUrl100 || "";

                if (portada) {
                  portada = portada.replace(
                    /\/\d+x\d+bb\./,
                    "/600x600bb."
                  );
                }

                return {
                  artista: artistaEncontrado,
                  album: albumEncontrado,
                  fecha: item.releaseDate || null,
                  canciones: item.trackCount || null,
                  puntuacion,
                  portada
                };
              })
              .sort((a, b) => b.puntuacion - a.puntuacion);

        } catch (error) {
          resultado.avisos.push(
            `Apple Music: ${error.message}`
          );
        }

        // MUSICBRAINZ
        try {
          const query =
            `release:"${album}" AND artist:"${artista}"`;

          const params = new URLSearchParams({
            query,
            fmt: "json",
            limit: "5"
          });

          const mbResponse = await fetch(
            `https://musicbrainz.org/ws/2/release/?${params}`,
            {
              headers: {
                "User-Agent": "OttoMusicCovers/1.0",
                "Accept": "application/json"
              }
            }
          );

          if (!mbResponse.ok) {
            throw new Error(
              `MusicBrainz respondió: ${mbResponse.status}`
            );
          }

          const mbData = await mbResponse.json();

          resultado.musicbrainz =
            (mbData.releases || []).map(release => ({
              musicbrainz_release_id: release.id,
              album: release.title,
              artista: (release["artist-credit"] || [])
                .map(item =>
                  item.name || item.artist?.name || ""
                )
                .join(", "),
              fecha: release.date || null,
              pais: release.country || null,
              puntuacion: release.score || null,
              posible_portada:
                `https://coverartarchive.org/release/${release.id}/front-500`
            }));

        } catch (error) {
          resultado.avisos.push(
            `MusicBrainz: ${error.message}`
          );
        }

        // DISCOGS
        try {
          const discogs = await searchDiscogs(
            artista,
            album,
            env
          );

          if (discogs) {
            resultado.discogs.push({
              artista: discogs.artist,
              album: discogs.album,
              fuente: discogs.source,
              discogs_id: discogs.discogsId,
              portada: discogs.imageUrl
            });
          }

        } catch (error) {
          resultado.avisos.push(
            `Discogs: ${error.message}`
          );
        }

        resultado.mensaje = "Búsqueda híbrida finalizada";
        resultado.total_theaudiodb = resultado.theaudiodb.length;
        resultado.total_apple_music = resultado.apple_music.length;
        resultado.total_musicbrainz = resultado.musicbrainz.length;
        resultado.total_discogs = resultado.discogs.length;

        return json(resultado);
      }

      return json({
        success: false,
        error: "Método o dirección no admitidos"
      }, 405);

    } catch (error) {
      return json({
        success: false,
        error: error.message
      }, 500);
    }
  }
};

