
const MAX_ID3_SIZE = 16 * 1024 * 1024;

function syncSafeSize(b) {
  return (
    ((b[0] & 0x7f) << 21) |
    ((b[1] & 0x7f) << 14) |
    ((b[2] & 0x7f) << 7) |
    (b[3] & 0x7f)
  );
}

function uint32(b, offset) {
  return (
    b[offset] * 0x1000000 +
    (b[offset + 1] << 16) +
    (b[offset + 2] << 8) +
    b[offset + 3]
  );
}

function removeUnsync(bytes) {
  const result = [];

  for (let i = 0; i < bytes.length; i++) {
    result.push(bytes[i]);

    if (
      bytes[i] === 0xff &&
      bytes[i + 1] === 0x00
    ) {
      i++;
    }
  }

  return new Uint8Array(result);
}

function decodeText(bytes) {
  if (!bytes.length) return "";

  const encoding = bytes[0];
  const data = bytes.subarray(1);

  try {
    let decoder;

    if (encoding === 0) {
      decoder = new TextDecoder("windows-1252");
    } else if (encoding === 1) {
      decoder = new TextDecoder("utf-16");
    } else if (encoding === 2) {
      decoder = new TextDecoder("utf-16be");
    } else {
      decoder = new TextDecoder("utf-8");
    }

    return decoder.decode(data)
      .split("\u0000")[0]
      .replace(/^\uFEFF/, "")
      .trim();
  } catch {
    return "";
  }
}


function parsePictureFrame(frame, version, frameId) {
  if (!frame || frame.length < 5) return null;

  let offset = 1;
  let mimeType = "";

  if (frameId === "PIC") {
    const format = String.fromCharCode(
      ...frame.subarray(1, 4)
    );

    mimeType = format === "PNG"
      ? "image/png"
      : "image/jpeg";

    offset = 4;
  } else {
    let end = offset;

    while (end < frame.length && frame[end] !== 0) {
      end++;
    }

    mimeType = new TextDecoder().decode(
      frame.subarray(offset, end)
    );

    offset = end + 1;
  }

  if (offset >= frame.length) return null;

  // Guardar el tipo de imagen.
  const pictureType = frame[offset];
  offset++;

  const encoding = frame[0];

  // Saltar descripción hasta encontrar su terminador.
  if (encoding === 1 || encoding === 2) {
    while (offset + 1 < frame.length) {
      if (
        frame[offset] === 0 &&
        frame[offset + 1] === 0
      ) {
        offset += 2;
        break;
      }
      offset += 2;
    }
  } else {
    while (offset < frame.length && frame[offset] !== 0) {
      offset++;
    }
    offset++;
  }

  if (offset >= frame.length) return null;

  const imageBytes = frame.slice(offset);

  if (!imageBytes.length) return null;

  return {
    mimeType: mimeType.toLowerCase(),
    pictureType,
    bytes: imageBytes
  };
}

function parseID3(bytes) {
  const tags = {
    title: "",
    artist: "",
    album: "",
    picture: null
  };

  if (
    bytes.length < 10 ||
    String.fromCharCode(...bytes.subarray(0, 3)) !== "ID3"
  ) {
    return tags;
  }

  const version = bytes[3];
  const flags = bytes[5];

  if (version < 2 || version > 4) {
    return tags;
  }

  const tagSize = syncSafeSize(bytes.subarray(6, 10));

  const available = Math.min(
    tagSize,
    bytes.length - 10
  );

  let body = bytes.slice(10, 10 + available);

  if (flags & 0x80) {
    body = removeUnsync(body);
  }

  let offset = 0;

  if (flags & 0x40) {
    if (version === 3 && body.length >= 4) {
      offset = 4 + uint32(body, 0);
    } else if (version === 4 && body.length >= 4) {
      offset = syncSafeSize(body.subarray(0, 4));
    }
  }

  while (offset < body.length) {
    let frameId;
    let frameSize;
    let headerSize;

    if (version === 2) {
      if (offset + 6 > body.length) break;

      frameId = String.fromCharCode(
        ...body.subarray(offset, offset + 3)
      );

      frameSize =
        (body[offset + 3] << 16) |
        (body[offset + 4] << 8) |
        body[offset + 5];

      headerSize = 6;
    } else {
      if (offset + 10 > body.length) break;

      frameId = String.fromCharCode(
        ...body.subarray(offset, offset + 4)
      );

      frameSize = version === 4
        ? syncSafeSize(body.subarray(offset + 4, offset + 8))
        : uint32(body, offset + 4);

      headerSize = 10;
    }

    if (!frameId || !/^[A-Z0-9]+$/.test(frameId)) {
      break;
    }

    if (frameSize <= 0) break;

    const start = offset + headerSize;
    const end = start + frameSize;

    if (end > body.length) break;

    const frame = body.subarray(start, end);

    const frameFlags = version === 2
      ? 0
      : body[offset + 9];

    const unsupported =
      version === 3
        ? (frameFlags & 0xC0) !== 0
        : version === 4
          ? (frameFlags & 0x0C) !== 0
          : false;

    if (!unsupported) {
      let field = null;

      if (["TIT2", "TT2"].includes(frameId)) {
        field = "title";
      }

      if (["TPE1", "TP1"].includes(frameId)) {
        field = "artist";
      }

      if (["TALB", "TAL"].includes(frameId)) {
        field = "album";
      }

      if (["APIC", "PIC"].includes(frameId)) {
        const picture = parsePictureFrame(
          frame,
          version,
          frameId
        );

        if (picture) {
          if (
            !tags.picture ||
            picture.pictureType === 3
          ) {
            tags.picture = picture;
          }
        }
      }

      if (field && !tags[field]) {
        tags[field] = decodeText(frame);
      }
    }

    offset = end;
  }

  return tags;
}

function filenameFallback(fileKey) {
  let name = fileKey.split("/").pop();

  name = name.replace(/\.mp3$/i, "");

  try {
    name = decodeURIComponent(name);
  } catch {}

  const match = name.match(/^(.+?)\s+[-–—]\s+(.+)$/);

  if (match) {
    return {
      artist: match[1].trim(),
      title: match[2].trim()
    };
  }

  return {
    artist: "Desconocido",
    title: name.trim()
  };
}

async function readID3(bucket, fileKey) {
  const headerObject = await bucket.get(fileKey, {
    range: {
      offset: 0,
      length: 10
    }
  });

  if (!headerObject) {
    throw new Error("Archivo no encontrado en R2");
  }

  const header = new Uint8Array(
    await headerObject.arrayBuffer()
  );

  if (
    header.length < 10 ||
    String.fromCharCode(...header.subarray(0, 3)) !== "ID3"
  ) {
    return {};
  }

  const tagSize = syncSafeSize(header.subarray(6, 10));

  if (tagSize <= 0) return {};

  const readSize = Math.min(
    tagSize,
    MAX_ID3_SIZE
  );

  const tagObject = await bucket.get(fileKey, {
    range: {
      offset: 0,
      length: readSize + 10
    }
  });

  if (!tagObject) return {};

  const bytes = new Uint8Array(
    await tagObject.arrayBuffer()
  );

  return parseID3(bytes);
}

// Procesa un MP3 y sincroniza tracks + track_catalog.
async function processFile(env, fileKey) {
  if (!fileKey.toLowerCase().endsWith(".mp3")) {
    return {
      archivo: fileKey,
      estado: "ignorado"
    };
  }

  const id3 = await readID3(
    env.MUSIC_BUCKET,
    fileKey
  );

  const fallback = filenameFallback(fileKey);

  const title = id3.title || fallback.title;
  const artist = id3.artist || fallback.artist;
  const album = id3.album || null;

  let existente = await env.DB
    .prepare(`
      SELECT id, title, artist, album
      FROM tracks
      WHERE file_key = ?
      LIMIT 1
    `)
    .bind(fileKey)
    .first();

  let estado;

  if (existente) {
    const haCambiado =
      existente.title !== title ||
      existente.artist !== artist ||
      (album !== null && existente.album !== album);

    if (haCambiado) {
      await env.DB
        .prepare(`
          UPDATE tracks
          SET title = ?,
              artist = ?,
              album = COALESCE(?, album)
          WHERE id = ?
        `)
        .bind(
          title,
          artist,
          album,
          existente.id
        )
        .run();

      estado = "actualizado";
    } else {
      estado = "existente";
    }
  } else {
    await env.DB
      .prepare(`
        INSERT INTO tracks
          (title, artist, album, file_key, cover)
        SELECT ?, ?, ?, ?, NULL
        WHERE NOT EXISTS (
          SELECT 1 FROM tracks WHERE file_key = ?
        )
      `)
      .bind(
        title,
        artist,
        album,
        fileKey,
        fileKey
      )
      .run();

    existente = await env.DB
      .prepare(`
        SELECT id, title, artist, album
        FROM tracks
        WHERE file_key = ?
        LIMIT 1
      `)
      .bind(fileKey)
      .first();

    if (!existente) {
      throw new Error("No se pudo crear el registro en tracks");
    }

    estado = "insertado";
  }

  // Crear o actualizar el registro de catálogo.
  // Los datos catalogados como verified nunca se sobrescriben.
  await env.DB
    .prepare(`
      INSERT INTO track_catalog (
        track_id,
        file_key,
        original_title,
        original_artist,
        original_album,
        proposed_title,
        proposed_artist,
        proposed_album,
        catalog_source,
        catalog_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending')

      ON CONFLICT(track_id) DO UPDATE SET
        file_key = excluded.file_key,
        original_title = excluded.original_title,
        original_artist = excluded.original_artist,
        original_album = excluded.original_album,

        proposed_title = CASE
          WHEN track_catalog.catalog_status IN ('pending', 'retry')
          THEN excluded.proposed_title
          ELSE track_catalog.proposed_title
        END,

        proposed_artist = CASE
          WHEN track_catalog.catalog_status IN ('pending', 'retry')
          THEN excluded.proposed_artist
          ELSE track_catalog.proposed_artist
        END,

        proposed_album = CASE
          WHEN track_catalog.catalog_status IN ('pending', 'retry')
          THEN excluded.proposed_album
          ELSE track_catalog.proposed_album
        END
    `)
    .bind(
      existente.id,
      fileKey,
      title,
      artist,
      album,
      title,
      artist,
      album
    )
    .run();

    // Extraer y guardar la portada incorporada en el MP3.
  // Nunca sustituir una portada que ya tenga la canción.
  if (id3.picture?.bytes?.length) {
    const mimeType = id3.picture.mimeType;

    const extension = {
      "image/jpeg": "jpg",
      "image/jpg": "jpg",
      "image/png": "png",
      "image/webp": "webp"
    }[mimeType];

    if (extension) {
      const r2Key = `covers/albums/id3-${existente.id}.${extension}`;

      await env.MUSIC_BUCKET.put(
        r2Key,
        id3.picture.bytes,
        {
          httpMetadata: {
            contentType: mimeType
          },
          customMetadata: {
            source: "ID3",
            fileKey
          }
        }
      );

      await env.DB.prepare(`
        UPDATE tracks
        SET cover = ?
        WHERE id = ?
          AND (cover IS NULL OR TRIM(cover) = '')
      `).bind(
        r2Key,
        existente.id
      ).run();
    }
  }

  return {
    archivo: fileKey,
    track_id: existente.id,
    titulo: title,
    artista: artist,
    album,
    estado
  };
}

export default {
  // SINCRONIZACIÓN MANUAL COMPLETA
  async fetch(request, env) {
    if (request.method !== "POST") {
      return Response.json({
        error: "Utiliza POST"
      }, { status: 405 });
    }

    const token = env.SYNC_TOKEN;

    if (
      !token ||
      request.headers.get("Authorization") !== `Bearer ${token}`
    ) {
      return Response.json({
        error: "Acceso no autorizado"
      }, { status: 401 });
    }

    
    // DIAGNOSTICO DE OBJETOS R2
    const url = new URL(request.url);

    if (url.searchParams.get("diagnostico") === "1") {
      try {
        const body = await request.json();
        const nombreBuscado = body.fileKey;

        if (!nombreBuscado) {
          return Response.json({
            success: false,
            error: "Falta fileKey"
          }, { status: 400 });
        }

        const normalizado = nombreBuscado.normalize("NFC");

        let cursor;
        let encontrado = null;

        do {
          const listado = await env.MUSIC_BUCKET.list({
            cursor,
            limit: 1000
          });

          encontrado = listado.objects.find(
            objeto =>
              objeto.key.toLowerCase().includes("nb_75eqq7n8")
          );

          cursor = listado.truncated
            ? listado.cursor
            : undefined;

        } while (!encontrado && cursor);

        if (!encontrado) {
          return Response.json({
            success: false,
            mensaje: "No se encuentra ninguna clave equivalente en el listado de R2",
            nombre_buscado: nombreBuscado,
            nombre_normalizado: normalizado
          });
        }

        const objetoR2 = await env.MUSIC_BUCKET.get(
          encontrado.key,
          {
            range: {
              offset: 0,
              length: 10
            }
          }
        );

        return Response.json({
          success: true,
          mensaje: objetoR2
            ? "El objeto aparece en el listado y también se puede leer"
            : "El objeto aparece en el listado, pero R2 no permite recuperarlo",
          nombre_buscado: nombreBuscado,
          clave_exacta_R2: encontrado.key,
          coincidencia_exacta: nombreBuscado === encontrado.key,
          bytes_de_la_clave: Array.from(
            encontrado.key,
            caracter => caracter.codePointAt(0).toString(16)
          ),
          lectura_correcta: !!objetoR2,
          tamano: encontrado.size
        });

      } catch (error) {
        return Response.json({
          success: false,
          error: error.message
        }, { status: 500 });
      }
    }


    
    // PRUEBA INDIVIDUAL DE EXTRACCIÓN DE PORTADA
    if (url.searchParams.get("probarPortada") === "1") {
      try {
        const body = await request.json();
        const fileKey = body.fileKey;

        if (!fileKey || !fileKey.toLowerCase().endsWith(".mp3")) {
          return Response.json({
            success: false,
            error: "Indica una clave de archivo MP3 válida"
          }, { status: 400 });
        }

        const objeto = await env.MUSIC_BUCKET.head(fileKey);

        if (!objeto) {
          return Response.json({
            success: false,
            error: "El archivo no existe en R2",
            fileKey
          }, { status: 404 });
        }

        const resultado = await processFile(env, fileKey);

        return Response.json({
          success: true,
          mensaje: "Archivo individual procesado",
          resultado
        });

      } catch (error) {
        return Response.json({
          success: false,
          error: error.message
        }, { status: 500 });
      }
    }



    try {
      let cursor;
      let revisados = 0;
      let insertados = 0;
      let actualizados = 0;
      let existentes = 0;
      let ignorados = 0;
      let errores = [];

      do {
        const listado = await env.MUSIC_BUCKET.list({
          cursor,
          limit: 1000
        });

        for (const objeto of listado.objects) {
          const fileKey = objeto.key;

          if (!fileKey.toLowerCase().endsWith(".mp3")) {
            ignorados++;
            continue;
          }

          revisados++;

          try {
            const resultado = await processFile(env, fileKey);

            if (resultado.estado === "insertado") {
              insertados++;
            } else if (resultado.estado === "actualizado") {
              actualizados++;
            } else if (resultado.estado === "existente") {
              existentes++;
            }

          } catch (error) {
            errores.push({
              archivo: fileKey,
              error: error.message
            });
          }
        }

        cursor = listado.truncated
          ? listado.cursor
          : undefined;

      } while (cursor);

      return Response.json({
        success: errores.length === 0,
        mensaje: "Sincronización ID3 y catálogo finalizada",
        archivos_revisados: revisados,
        canciones_insertadas: insertados,
        canciones_actualizadas: actualizados,
        canciones_sin_cambios: existentes,
        archivos_ignorados: ignorados,
        errores
      });

    } catch (error) {
      return Response.json({
        success: false,
        error: error.message
      }, { status: 500 });
    }
  },

  // PROCESAMIENTO AUTOMÁTICO DE LA QUEUE
  async queue(batch, env) {
    for (const message of batch.messages) {
      try {
        let evento = message.body;

        if (typeof evento === "string") {
          evento = JSON.parse(evento);
        }

        const fileKey = evento?.object?.key;
        const bucket = evento?.bucket;
        const action = evento?.action;

        // Solo procesar eventos de creación del bucket musica.
        if (
          bucket !== "musica" ||
          !fileKey ||
          !["PutObject", "CopyObject", "CompleteMultipartUpload"].includes(action)
        ) {
          message.ack();
          continue;
        }

        // Ignorar archivos que no sean MP3.
        if (!fileKey.toLowerCase().endsWith(".mp3")) {
          message.ack();
          continue;
        }

        const resultado = await processFile(env, fileKey);

        console.log(
          "Sincronización automática completada:",
          JSON.stringify(resultado)
        );

        message.ack();

      } catch (error) {
        console.error(
          "Error procesando mensaje de R2:",
          error.message
        );

        message.retry({
          delaySeconds: 60
        });
      }
    }
  }
};