
const SESSION_DAYS = 30;
const PASSWORD_ITERATIONS = 100000;

const ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "https://musica.kilored.es"
];

const COOKIE_NAME = "ottomusic_session";

function isAllowedOrigin(request) {
  const origin = request.headers.get("Origin");
  return Boolean(origin && ALLOWED_ORIGINS.includes(origin));
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Admin-Secret",
    "Access-Control-Allow-Credentials": "true",
    "Vary": "Origin"
  };

  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }

  return headers;
}

function json(data, status, headers = {}) {
  return Response.json(data, {
    status: status || 200,
    headers: {
      ...headers,
      "Cache-Control": "no-store"
    }
  });
}

function randomHex(bytes = 32) {
  const array = new Uint8Array(bytes);
  crypto.getRandomValues(array);

  return Array.from(array)
    .map(value => value.toString(16).padStart(2, "0"))
    .join("");
}

function randomCode(bytes = 24) {
  const array = new Uint8Array(bytes);
  crypto.getRandomValues(array);

  let binary = "";
  for (const value of array) {
    binary += String.fromCharCode(value);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");
}

async function sha256(value) {
  const data = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", data);

  return Array.from(new Uint8Array(hash))
    .map(value => value.toString(16).padStart(2, "0"))
    .join("");
}

async function hashPassword(password) {
  const salt = randomHex(16);

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: PASSWORD_ITERATIONS,
      hash: "SHA-256"
    },
    key,
    256
  );

  const hash = Array.from(new Uint8Array(bits))
    .map(value => value.toString(16).padStart(2, "0"))
    .join("");

  return `pbkdf2$${PASSWORD_ITERATIONS}$${salt}$${hash}`;
}

async function verifyPassword(password, stored) {
  try {
    const parts = stored.split("$");

    if (
      parts.length !== 4 ||
      parts[0] !== "pbkdf2" ||
      !/^[0-9a-f]{32}$/i.test(parts[2]) ||
      !/^[0-9a-f]{64}$/i.test(parts[3])
    ) {
      return false;
    }

    const iterations = Number(parts[1]);

    if (
      !Number.isInteger(iterations) ||
      iterations < 100000 ||
      iterations > 1000000
    ) {
      return false;
    }

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );

    const bits = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: new TextEncoder().encode(parts[2]),
        iterations,
        hash: "SHA-256"
      },
      key,
      256
    );

    const calculated = Array.from(new Uint8Array(bits))
      .map(value => value.toString(16).padStart(2, "0"))
      .join("");

    // Comparación sin salir en el primer carácter diferente.
    let difference = 0;

    for (let i = 0; i < calculated.length; i++) {
      difference |= calculated.charCodeAt(i) ^ parts[3].charCodeAt(i);
    }

    return difference === 0;

  } catch {
    return false;
  }
}

function getCookie(request, name) {
  const cookie = request.headers.get("Cookie") || "";

  const item = cookie
    .split(";")
    .map(value => value.trim())
    .find(value => value.startsWith(name + "="));

  return item ? item.substring(name.length + 1) : null;
}


function sessionCookie(token, request) {
  const origin = request?.headers.get("Origin") || "";
  const isLocal = origin.startsWith("http://localhost:3000");

  if (isLocal) {
    return `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}`;
  }

  return `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Domain=kilored.es; Max-Age=${SESSION_DAYS * 86400}`;
}


function clearSessionCookie(request) {
  const origin = request?.headers.get("Origin") || "";
  const isLocal = origin.startsWith("http://localhost:3000");

  if (isLocal) {
    return `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
  }

  return `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Domain=kilored.es; Max-Age=0`;
}

async function createSession(env, accountId, profileId = null) {
  const token = randomHex(32);
  const tokenHash = await sha256(token);

  const expiresAt = new Date(
    Date.now() + SESSION_DAYS * 86400000
  ).toISOString();

  await env.DB.prepare(`
    INSERT INTO sessions (
      token_hash,
      account_id,
      profile_id,
      expires_at
    )
    VALUES (?, ?, ?, ?)
  `).bind(
    tokenHash,
    accountId,
    profileId,
    expiresAt
  ).run();

  return token;
}

async function getSession(request, env) {
  const token = getCookie(request, COOKIE_NAME);

  if (!token || !/^[0-9a-f]{64}$/i.test(token)) {
    return null;
  }

  const tokenHash = await sha256(token);

  return await env.DB.prepare(`
    SELECT
      token_hash,
      account_id,
      profile_id,
      expires_at
    FROM sessions
    WHERE token_hash = ?
      AND revoked_at IS NULL
      AND expires_at > ?
  `).bind(
    tokenHash,
    new Date().toISOString()
  ).first();
}

async function getActiveProfile(session, env) {
  if (!session || !session.profile_id) {
    return null;
  }

  return await env.DB.prepare(`
    SELECT
      id,
      account_id,
      name,
      role,
      avatar_url
    FROM profiles
    WHERE id = ?
      AND account_id = ?
  `).bind(
    session.profile_id,
    session.account_id
  ).first();
}

async function getProfileSession(request, env) {
  const session = await getSession(request, env);

  if (!session) {
    return {
      error: "No hay una sesión válida.",
      status: 401
    };
  }

  const profile = await getActiveProfile(session, env);

  if (!profile) {
    return {
      error: "No hay un perfil activo seleccionado.",
      status: 403
    };
  }

  return { session, profile };
}

async function getAdminSession(request, env) {
  const session = await getSession(request, env);

  if (!session) {
    return {
      error: "La sesión ha caducado",
      status: 401
    };
  }

  if (!session.profile_id) {
    return {
      error: "Primero debes seleccionar un perfil",
      status: 403
    };
  }

  const profile = await env.DB.prepare(`
    SELECT id, name, role
    FROM profiles
    WHERE id = ?
      AND account_id = ?
  `).bind(
    session.profile_id,
    session.account_id
  ).first();

  if (!profile || profile.role !== "admin") {
    return {
      error: "Solo el administrador familiar puede realizar esta operación",
      status: 403
    };
  }

  return {
    session,
    profile
  };
}

async function checkAuthRateLimit(request, env) {
  // Opcional: requiere configurar un binding AUTH_LIMITER
  // en Cloudflare. Sin él, no se aplica este límite.
  if (!env.AUTH_LIMITER) {
    return true;
  }

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";

  const result = await env.AUTH_LIMITER.limit({
    key: ip
  });

  return result.success;
}


async function cleanupFailedRegistration(env, accountId, invitationId) {
  if (invitationId) {
    try {
      await env.DB.prepare(`
        UPDATE invitations
        SET
          used_at = NULL,
          used_by_account_id = NULL
        WHERE id = ?
          AND used_by_account_id = ?
      `).bind(invitationId, accountId).run();
    } catch {
      // Se continúa con la eliminación de la cuenta.
    }
  }

  try {
    await env.DB.prepare(`
      DELETE FROM accounts
      WHERE id = ?
    `).bind(accountId).run();
  } catch {
    // La limpieza no debe ocultar el error original.
  }
}

async function handleRequest(request, env) {
  const headers = corsHeaders(request);
  const url = new URL(request.url);
  const path = url.pathname;

  // PREVUELO CORS
  if (request.method === "OPTIONS") {
    if (!isAllowedOrigin(request)) {
      return new Response(null, {
        status: 403,
        headers
      });
    }

    return new Response(null, {
      status: 204,
      headers
    });
  }

  // BIBLIOTECA MUSICAL ORIGINAL
  if (path === "/" && request.method === "GET") {
    try {
      const result = await env.DB.prepare(`
        SELECT
          id,
          title,
          artist,
          file_key
        FROM tracks
        ORDER BY id
      `).all();

      return json(result.results, 200, headers);

    } catch {
      return json({
        error: "Error consultando la base de datos"
      }, 500, headers);
    }
  }

  // GENERAR INVITACIÓN
  if (path === "/admin/invitations" && request.method === "POST") {
    const suppliedSecret = request.headers.get("X-Admin-Secret");

    if (
      !suppliedSecret ||
      !env.INVITATION_ADMIN_SECRET ||
      suppliedSecret !== env.INVITATION_ADMIN_SECRET
    ) {
      return json({
        error: "No autorizado"
      }, 401, headers);
    }

    // Si llega desde un navegador, debe proceder de un origen permitido.
    // Se permite Origin ausente para la administración mediante CMD.
    if (
      request.headers.has("Origin") &&
      !isAllowedOrigin(request)
    ) {
      return json({
        error: "Origen no permitido"
      }, 403, headers);
    }

    try {
      const body = await request.json();
      const days = Number(body.expiryDays || 7);

      if (!Number.isInteger(days) || days < 1 || days > 30) {
        return json({
          error: "La duración debe estar entre 1 y 30 días"
        }, 400, headers);
      }

      const code = randomCode();
      const codeHash = await sha256(code);

      const expiresAt = new Date(
        Date.now() + days * 86400000
      ).toISOString();

      await env.DB.prepare(`
        INSERT INTO invitations (
          code_hash,
          expires_at
        )
        VALUES (?, ?)
      `).bind(codeHash, expiresAt).run();

      return json({
        success: true,
        invitationCode: code,
        expiresAt
      }, 201, headers);

    } catch {
      return json({
        error: "No se pudo crear la invitación"
      }, 500, headers);
    }
  }

  // PROTECCIÓN DE LAS OPERACIONES DE AUTENTICACIÓN
    const authPostPaths = [
      "/auth/register",
      "/auth/login",
      "/auth/select-profile",
      "/auth/profiles",
      "/auth/logout",
      "/auth/logout-all",
      "/playlists"

  ]  ;

    // PROTEGER LAS OPERACIONES DE MODIFICACIÓN DE PERFILES
    if (
      path.startsWith("/auth/profiles/") &&
      ["PATCH", "DELETE"].includes(request.method) &&
      !isAllowedOrigin(request)
    ) {
      return json({
        error: "Origen no permitido"
      }, 403, headers);
    }

  if (
  (
    (
      request.method === "POST" &&
      authPostPaths.includes(path)
    ) ||
    (
      ["POST", "PATCH", "DELETE"].includes(request.method) &&
      (
        path === "/playlists" ||
        path.startsWith("/playlists/")
      )
    )
  ) &&
  !isAllowedOrigin(request)
) {
  return json({
    error: "Origen no permitido"
  }, 403, headers);
}

  // REGISTRAR CUENTA FAMILIAR
  if (path === "/auth/register" && request.method === "POST") {
    let accountId = null;
    let claimedInvitationId = null;

    try {
      if (!(await checkAuthRateLimit(request, env))) {
        return json({
          error: "Demasiados intentos. Espera un momento y vuelve a intentarlo."
        }, 429, headers);
      }

      const body = await request.json();

      const invitationCode = String(body.invitationCode || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const familyName = String(body.familyName || "").trim();

      if (!invitationCode || !email || !password || !familyName) {
        return json({
          error: "Completa todos los campos"
        }, 400, headers);
      }

      if (
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ) {
        return json({
          error: "El correo electrónico no es válido"
        }, 400, headers);
      }

      if (password.length < 10 || password.length > 128) {
        return json({
          error: "La contraseña debe tener entre 10 y 128 caracteres"
        }, 400, headers);
      }

      if (familyName.length > 60) {
        return json({
          error: "El nombre de la familia es demasiado largo"
        }, 400, headers);
      }

      if (invitationCode.length > 100) {
        return json({
          error: "El código de invitación no es válido"
        }, 400, headers);
      }

      const codeHash = await sha256(invitationCode);
      const passwordHash = await hashPassword(password);

      // Primero se crea la cuenta. Si no se consigue reclamar
      // la invitación, se elimina inmediatamente.
      const accountResult = await env.DB.prepare(`
        INSERT INTO accounts (
          email,
          password_hash
        )
        VALUES (?, ?)
        RETURNING id
      `).bind(email, passwordHash).first();

      if (!accountResult) {
        return json({
          error: "No se pudo crear la cuenta"
        }, 500, headers);
      }

      accountId = accountResult.id;

      // La invitación solo puede reclamarse una vez.
      // La condición se comprueba dentro de la propia actualización.
      const invitationResult = await env.DB.prepare(`
        UPDATE invitations
        SET
          used_at = CURRENT_TIMESTAMP,
          used_by_account_id = ?
        WHERE code_hash = ?
          AND used_at IS NULL
          AND expires_at > ?
        RETURNING id
      `).bind(
        accountId,
        codeHash,
        new Date().toISOString()
      ).first();

      if (!invitationResult) {
        await cleanupFailedRegistration(env, accountId, null);
        accountId = null;

        return json({
          error: "La invitación no existe, ha caducado o ya se ha utilizado"
        }, 400, headers);
      }

      claimedInvitationId = invitationResult.id;

      const profileResult = await env.DB.prepare(`
        INSERT INTO profiles (
          account_id,
          name,
          role
        )
        VALUES (?, ?, 'admin')
        RETURNING id
      `).bind(
        accountId,
        familyName
      ).first();

      if (!profileResult) {
        throw new Error("No se pudo crear el perfil");
      }

      const token = await createSession(
        env,
        accountId,
        profileResult.id
      );

      return json({
        success: true,
        account: {
          id: accountId,
          email
        },
        profile: {
          id: profileResult.id,
          name: familyName,
          role: "admin"
        }
      }, 201, {
        ...headers,
        "Set-Cookie": sessionCookie(token, request)
      });

    } catch (error) {
      console.error("ERROR REAL EN AUTH REGISTER:", error?.stack || error);
      if (accountId !== null) {
        await cleanupFailedRegistration(
          env,
          accountId,
          claimedInvitationId
        );
      }

      if (String(error?.message || "").includes("UNIQUE")) {
        return json({
          error: "Ya existe una cuenta con ese correo electrónico"
        }, 409, headers);
      }

      return json({
        error: "No se pudo completar el registro. Comprueba los datos e inténtalo de nuevo."
      }, 500, headers);
    }
  }

  // INICIAR SESIÓN
  if (path === "/auth/login" && request.method === "POST") {
    try {
      if (!(await checkAuthRateLimit(request, env))) {
        return json({
          error: "Demasiados intentos. Espera un momento y vuelve a intentarlo."
        }, 429, headers);
      }

      const body = await request.json();

      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");

      if (
        !email ||
        !password ||
        email.length > 254 ||
        password.length > 128
      ) {
        return json({
          error: "Correo o contraseña incorrectos"
        }, 401, headers);
      }

      const account = await env.DB.prepare(`
        SELECT id, email, password_hash
        FROM accounts
        WHERE email = ?
      `).bind(email).first();

      if (
        !account ||
        !(await verifyPassword(password, account.password_hash))
      ) {
        return json({
          error: "Correo o contraseña incorrectos"
        }, 401, headers);
      }

      const profiles = await env.DB.prepare(`
        SELECT id, name, role, avatar_url
        FROM profiles
        WHERE account_id = ?
        ORDER BY id
      `).bind(account.id).all();

      const token = await createSession(env, account.id);

      return json({
        success: true,
        account: {
          id: account.id,
          email: account.email
        },
        profiles: profiles.results
      }, 200, {
        ...headers,
        "Set-Cookie": sessionCookie(token, request)
      });

    } catch {
      return json({
        error: "Error al iniciar sesión"
      }, 500, headers);
    }
  }

    // GESTIONAR PERFILES: CONSULTAR
  if (path === "/auth/profiles" && request.method === "GET") {
    try {
      const session = await getSession(request, env);

      if (!session) {
        return json({
          error: "La sesión ha caducado"
        }, 401, headers);
      }

      const profiles = await env.DB.prepare(`
        SELECT id, name, role, avatar_url
        FROM profiles
        WHERE account_id = ?
        ORDER BY id
      `).bind(session.account_id).all();

      return json({
        success: true,
        profiles: profiles.results
      }, 200, headers);

    } catch (error) {
      console.error("ERROR AL CONSULTAR PERFILES:", error?.stack || error);

      return json({
        error: "No se pudieron consultar los perfiles"
      }, 500, headers);
    }
  }

    // GESTIONAR PERFILES: CREAR
  if (path === "/auth/profiles" && request.method === "POST") {
    try {
      const auth = await getAdminSession(request, env);

      if (auth.error) {
        return json({
          error: auth.error
        }, auth.status, headers);
      }

      const body = await request.json();
      const name = String(body.name || "").trim();

      if (!name || name.length > 60) {
        return json({
          error: "El nombre debe tener entre 1 y 60 caracteres"
        }, 400, headers);
      }

      const result = await env.DB.prepare(`
        INSERT INTO profiles (
          account_id,
          name,
          role
        )
        VALUES (?, ?, 'member')
        RETURNING id, name, role, avatar_url
      `).bind(
        auth.session.account_id,
        name
      ).first();

      return json({
        success: true,
        profile: result
      }, 201, headers);

    } catch (error) {
      console.error("ERROR AL CREAR PERFIL:", error?.stack || error);

      return json({
        error: "No se pudo crear el perfil"
      }, 500, headers);
    }
  }

    // GESTIONAR PERFILES: MODIFICAR
  if (
    path.startsWith("/auth/profiles/") &&
    request.method === "PATCH"
  ) {
    try {
      const auth = await getAdminSession(request, env);

      if (auth.error) {
        return json({
          error: auth.error
        }, auth.status, headers);
      }

      const profileId = Number(path.split("/").pop());

      if (!Number.isInteger(profileId) || profileId <= 0) {
        return json({
          error: "Perfil no válido"
        }, 400, headers);
      }

      const body = await request.json();
      const name = String(body.name || "").trim();

      if (!name || name.length > 60) {
        return json({
          error: "El nombre debe tener entre 1 y 60 caracteres"
        }, 400, headers);
      }

      const result = await env.DB.prepare(`
        UPDATE profiles
        SET name = ?
        WHERE id = ?
          AND account_id = ?
          AND role = 'member'
        RETURNING id, name, role, avatar_url
      `).bind(
        name,
        profileId,
        auth.session.account_id
      ).first();

      if (!result) {
        return json({
          error: "No se encontró el perfil o no se puede modificar"
        }, 404, headers);
      }

      return json({
        success: true,
        profile: result
      }, 200, headers);

    } catch (error) {
      console.error("ERROR AL MODIFICAR PERFIL:", error?.stack || error);

      return json({
        error: "No se pudo modificar el perfil"
      }, 500, headers);
    }
  }

    // GESTIONAR PERFILES: ELIMINAR
  if (
    path.startsWith("/auth/profiles/") &&
    request.method === "DELETE"
  ) {
    try {
      const auth = await getAdminSession(request, env);

      if (auth.error) {
        return json({
          error: auth.error
        }, auth.status, headers);
      }

      const profileId = Number(path.split("/").pop());

      if (!Number.isInteger(profileId) || profileId <= 0) {
        return json({
          error: "Perfil no válido"
        }, 400, headers);
      }

      const result = await env.DB.prepare(`
        DELETE FROM profiles
        WHERE id = ?
          AND account_id = ?
          AND role = 'member'
        RETURNING id
      `).bind(
        profileId,
        auth.session.account_id
      ).first();

      if (!result) {
        return json({
          error: "No se encontró el perfil o no se puede eliminar"
        }, 404, headers);
      }

      return json({
        success: true,
        deletedProfileId: result.id
      }, 200, headers);

    } catch (error) {
      console.error("ERROR AL ELIMINAR PERFIL:", error?.stack || error);

      return json({
        error: "No se pudo eliminar el perfil"
      }, 500, headers);
    }
  }

  // CONSULTAR SESIÓN Y PERFILES
  if (path === "/auth/me" && request.method === "GET") {
    try {
      const session = await getSession(request, env);

      if (!session) {
        return json({
          authenticated: false
        }, 401, headers);
      }

      const account = await env.DB.prepare(`
        SELECT id, email
        FROM accounts
        WHERE id = ?
      `).bind(session.account_id).first();

      if (!account) {
        return json({
          authenticated: false
        }, 401, headers);
      }

      const profiles = await env.DB.prepare(`
        SELECT id, name, role, avatar_url
        FROM profiles
        WHERE account_id = ?
        ORDER BY id
      `).bind(session.account_id).all();

      return json({
        authenticated: true,
        account,
        activeProfileId: session.profile_id,
        profiles: profiles.results
      }, 200, headers);

    } catch {
      return json({
        error: "No se pudo consultar la sesión"
      }, 500, headers);
    }
  }

  // SELECCIONAR PERFIL
  if (path === "/auth/select-profile" && request.method === "POST") {
    try {
      const session = await getSession(request, env);

      if (!session) {
        return json({
          error: "La sesión ha caducado"
        }, 401, headers);
      }

      const body = await request.json();
      const profileId = Number(body.profileId);

      if (!Number.isInteger(profileId) || profileId <= 0) {
        return json({
          error: "Perfil no válido"
        }, 400, headers);
      }

      const profile = await env.DB.prepare(`
        SELECT id, name, role, avatar_url
        FROM profiles
        WHERE id = ?
          AND account_id = ?
      `).bind(
        profileId,
        session.account_id
      ).first();

      if (!profile) {
        return json({
          error: "Este perfil no pertenece a tu cuenta"
        }, 403, headers);
      }

      const updateResult = await env.DB.prepare(`
        UPDATE sessions
        SET profile_id = ?
        WHERE token_hash = ?
          AND account_id = ?
          AND revoked_at IS NULL
          AND expires_at > ?
      `).bind(
        profileId,
        session.token_hash,
        session.account_id,
        new Date().toISOString()
      ).run();

      if (updateResult.meta.changes !== 1) {
        return json({
          error: "La sesión ha caducado. Inicia sesión de nuevo."
        }, 401, headers);
      }

      return json({
        success: true,
        profile
      }, 200, headers);

    } catch {
      return json({
        error: "No se pudo seleccionar el perfil"
      }, 500, headers);
    }
  }

  // CERRAR SESIÓN
  if (path === "/auth/logout" && request.method === "POST") {
    try {
      const token = getCookie(request, COOKIE_NAME);

      if (token && /^[0-9a-f]{64}$/i.test(token)) {
        const tokenHash = await sha256(token);

        await env.DB.prepare(`
          UPDATE sessions
          SET revoked_at = CURRENT_TIMESTAMP
          WHERE token_hash = ?
            AND revoked_at IS NULL
        `).bind(tokenHash).run();
      }

      return json({
        success: true
      }, 200, {
        ...headers,
        "Set-Cookie": clearSessionCookie(request)
      });

    } catch {
      return json({
        error: "No se pudo cerrar la sesión"
      }, 500, headers);
    }
  }

  // CERRAR TODAS LAS SESIONES DE LA CUENTA
if (path === "/auth/logout-all" && request.method === "POST") {
  try {
    const auth = await getAdminSession(request, env);

    if (auth.error) {
      return json({
        error: auth.error
      }, auth.status || 401, headers);
    }

    await env.DB.prepare(`
      UPDATE sessions
      SET revoked_at = CURRENT_TIMESTAMP
      WHERE account_id = ?
        AND revoked_at IS NULL
    `).bind(auth.session.account_id).run();

    return json({
      success: true
    }, 200, {
      ...headers,
      "Set-Cookie": clearSessionCookie(request)
    });

  } catch {
    return json({
      error: "No se pudieron cerrar todas las sesiones"
    }, 500, headers);
  }
}

// OBTENER LAS LISTAS DEL PERFIL ACTIVO
if (path === "/playlists" && request.method === "GET") {
  try {
    const auth = await getProfileSession(request, env);

    if (auth.error) {
      return json({
        error: auth.error
      }, auth.status, headers);
    }

    const result = await env.DB.prepare(`
      SELECT
        id,
        name,
        description,
        visibility,
        created_at,
        updated_at,
        (
          SELECT COUNT(*)
          FROM playlist_tracks
          WHERE playlist_tracks.playlist_id = playlists.id
        
        ) AS track_count,
        (
          SELECT json_group_array(preview.cover)
          FROM (
            SELECT tracks.cover AS cover
            FROM playlist_tracks
            INNER JOIN tracks
              ON tracks.id = playlist_tracks.track_id
            WHERE playlist_tracks.playlist_id = playlists.id
              AND tracks.cover IS NOT NULL
              AND tracks.cover != ''
            ORDER BY playlist_tracks.position ASC, playlist_tracks.id ASC
            LIMIT 4
          ) AS preview
        ) AS preview_covers
      FROM playlists

      WHERE account_id = ?
        AND owner_profile_id = ?
      ORDER BY updated_at DESC, id DESC
    `).bind(
      auth.session.account_id,
      auth.profile.id
    ).all();

    return json(result.results || [], 200, headers);

  } catch {
    return json({
      error: "No se pudieron cargar las listas"
    }, 500, headers);
  }
}

// CREAR UNA NUEVA LISTA
if (path === "/playlists" && request.method === "POST") {
  try {
    const auth = await getProfileSession(request, env);

    if (auth.error) {
      return json({
        error: auth.error
      }, auth.status, headers);
    }

    const body = await request.json();
    const name = typeof body.name === "string"
      ? body.name.trim()
      : "";

    if (!name || name.length > 80) {
      return json({
        error: "El nombre debe tener entre 1 y 80 caracteres."
      }, 400, headers);
    }

    const result = await env.DB.prepare(`
      INSERT INTO playlists (
        account_id,
        owner_profile_id,
        name,
        visibility
      )
      VALUES (?, ?, ?, 'private')
    `).bind(
      auth.session.account_id,
      auth.profile.id,
      name
    ).run();

    const playlist = await env.DB.prepare(`
      SELECT id, name, description, visibility, created_at, updated_at
      FROM playlists
      WHERE id = ?
        AND account_id = ?
        AND owner_profile_id = ?
    `).bind(
      result.meta.last_row_id,
      auth.session.account_id,
      auth.profile.id
    ).first();

    return json({
      success: true,
      playlist
    }, 201, headers);

  } catch {
    return json({
      error: "No se pudo crear la lista."
    }, 500, headers);
  }
}

// OBTENER LAS CANCIONES DE UNA LISTA
const playlistTracksMatch = path.match(/^\/playlists\/(\d+)\/tracks$/);

if (playlistTracksMatch && request.method === "GET") {
  try {
    const auth = await getProfileSession(request, env);

    if (auth.error) {
      return json({
        error: auth.error
      }, auth.status, headers);
    }

    const playlistId = Number(playlistTracksMatch[1]);

    const playlist = await env.DB.prepare(`
      SELECT id
      FROM playlists
      WHERE id = ?
        AND account_id = ?
        AND owner_profile_id = ?
    `).bind(
      playlistId,
      auth.session.account_id,
      auth.profile.id
    ).first();

    if (!playlist) {
      return json({
        error: "Lista no encontrada."
      }, 404, headers);
    }

    const result = await env.DB.prepare(`
      SELECT
        tracks.id,
        tracks.title,
        tracks.artist,
        tracks.album,
        tracks.file_key,
        tracks.cover,
        playlist_tracks.position
      FROM playlist_tracks
      INNER JOIN tracks
        ON tracks.id = playlist_tracks.track_id
      WHERE playlist_tracks.playlist_id = ?
      ORDER BY playlist_tracks.position ASC, playlist_tracks.id ASC
    `).bind(playlistId).all();

    return json(result.results || [], 200, headers);

  } catch {
    return json({
      error: "No se pudieron cargar las canciones de la lista."
    }, 500, headers);
  }
}

// AÑADIR UNA CANCIÓN A UNA LISTA
const addTrackMatch = path.match(/^\/playlists\/(\d+)\/tracks$/);

if (addTrackMatch && request.method === "POST") {
  try {
    const auth = await getProfileSession(request, env);

    if (auth.error) {
      return json({
        error: auth.error
      }, auth.status, headers);
    }

    const playlistId = Number(addTrackMatch[1]);
    const body = await request.json();
    const trackId = Number(body.track_id);

    if (!Number.isInteger(trackId) || trackId <= 0) {
      return json({
        error: "Identificador de canción no válido."
      }, 400, headers);
    }

    const playlist = await env.DB.prepare(`
      SELECT id
      FROM playlists
      WHERE id = ?
        AND account_id = ?
        AND owner_profile_id = ?
    `).bind(
      playlistId,
      auth.session.account_id,
      auth.profile.id
    ).first();

    if (!playlist) {
      return json({
        error: "Lista no encontrada."
      }, 404, headers);
    }

    const track = await env.DB.prepare(`
      SELECT id FROM tracks WHERE id = ?
    `).bind(trackId).first();

    if (!track) {
      return json({
        error: "Canción no encontrada."
      }, 404, headers);
    }

    const position = await env.DB.prepare(`
      SELECT COALESCE(MAX(position), -1) + 1 AS next_position
      FROM playlist_tracks
      WHERE playlist_id = ?
    `).bind(playlistId).first();

    await env.DB.prepare(`
      INSERT INTO playlist_tracks (
        playlist_id,
        track_id,
        position
      )
      VALUES (?, ?, ?)
    `).bind(
      playlistId,
      trackId,
      position.next_position
    ).run();

    return json({
      success: true
    }, 201, headers);

  } catch (error) {
    return json({
      error: "No se pudo añadir la canción. Puede que ya esté en la lista."
    }, 500, headers);
  }
}

// ELIMINAR UNA CANCIÓN DE UNA LISTA
const removeTrackMatch = path.match(
  /^\/playlists\/(\d+)\/tracks\/(\d+)$/
);

if (removeTrackMatch && request.method === "DELETE") {
  try {
    const auth = await getProfileSession(request, env);

    if (auth.error) {
      return json({
        error: auth.error
      }, auth.status, headers);
    }

    const playlistId = Number(removeTrackMatch[1]);
    const trackId = Number(removeTrackMatch[2]);

    const playlist = await env.DB.prepare(`
      SELECT id
      FROM playlists
      WHERE id = ?
        AND account_id = ?
        AND owner_profile_id = ?
    `).bind(
      playlistId,
      auth.session.account_id,
      auth.profile.id
    ).first();

    if (!playlist) {
      return json({
        error: "Lista no encontrada."
      }, 404, headers);
    }

    await env.DB.prepare(`
      DELETE FROM playlist_tracks
      WHERE playlist_id = ?
        AND track_id = ?
    `).bind(playlistId, trackId).run();

    return json({
      success: true
    }, 200, headers);

  } catch {
    return json({
      error: "No se pudo eliminar la canción."
    }, 500, headers);
  }
}

// CAMBIAR EL NOMBRE DE UNA LISTA
const renamePlaylistMatch = path.match(/^\/playlists\/(\d+)$/);

if (renamePlaylistMatch && request.method === "PATCH") {
  try {
    const auth = await getProfileSession(request, env);

    if (auth.error) {
      return json({
        error: auth.error
      }, auth.status, headers);
    }

    const playlistId = Number(renamePlaylistMatch[1]);
    const body = await request.json();

    const name = typeof body.name === "string"
      ? body.name.trim()
      : "";

    if (!name || name.length > 80) {
      return json({
        error: "El nombre debe tener entre 1 y 80 caracteres."
      }, 400, headers);
    }

    const result = await env.DB.prepare(`
      UPDATE playlists
      SET name = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND account_id = ?
        AND owner_profile_id = ?
    `).bind(
      name,
      playlistId,
      auth.session.account_id,
      auth.profile.id
    ).run();

    if (!result.meta.changes) {
      return json({
        error: "Lista no encontrada."
      }, 404, headers);
    }

    return json({
      success: true
    }, 200, headers);

  } catch {
    return json({
      error: "No se pudo cambiar el nombre de la lista."
    }, 500, headers);
  }
}

// ELIMINAR UNA LISTA COMPLETA
const deletePlaylistMatch = path.match(/^\/playlists\/(\d+)$/);

if (deletePlaylistMatch && request.method === "DELETE") {
  try {
    const auth = await getProfileSession(request, env);

    if (auth.error) {
      return json({
        error: auth.error
      }, auth.status, headers);
    }

    const playlistId = Number(deletePlaylistMatch[1]);

    const result = await env.DB.prepare(`
      DELETE FROM playlists
      WHERE id = ?
        AND account_id = ?
        AND owner_profile_id = ?
    `).bind(
      playlistId,
      auth.session.account_id,
      auth.profile.id
    ).run();

    if (!result.meta.changes) {
      return json({
        error: "Lista no encontrada."
      }, 404, headers);
    }

    return json({
      success: true
    }, 200, headers);

  } catch {
    return json({
      error: "No se pudo eliminar la lista."
    }, 500, headers);
  }
}

// BUSCAR CANCIONES DE LA BIBLIOTECA POR PAGINAS
if (path === "/tracks" && request.method === "GET") {
  try {
    const auth = await getProfileSession(request, env);

    if (auth.error) {
      return json({
        error: auth.error
      }, auth.status, headers);
    }

    const search = (url.searchParams.get("search") || "").trim();
    const limit = Math.min(
      Math.max(Number(url.searchParams.get("limit")) || 50, 1),
      50
    );
    const offset = Math.max(
      Number(url.searchParams.get("offset")) || 0,
      0
    );

    let result;
    let total;

    if (search) {
      const term = `%${search}%`;

      result = await env.DB.prepare(`
        SELECT id, title, artist, album, file_key
        FROM tracks
        WHERE title LIKE ?
           OR artist LIKE ?
           OR album LIKE ?
        ORDER BY title COLLATE NOCASE
        LIMIT ? OFFSET ?
      `).bind(
        term,
        term,
        term,
        limit,
        offset
      ).all();

      total = await env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM tracks
        WHERE title LIKE ?
           OR artist LIKE ?
           OR album LIKE ?
      `).bind(term, term, term).first();

    } else {
      result = await env.DB.prepare(`
        SELECT id, title, artist, album, file_key
        FROM tracks
        ORDER BY title COLLATE NOCASE
        LIMIT ? OFFSET ?
      `).bind(limit, offset).all();

      total = await env.DB.prepare(`
        SELECT COUNT(*) AS total
        FROM tracks
      `).first();
    }

    return json({
      tracks: result.results || [],
      total: total?.total || 0,
      limit,
      offset
    }, 200, headers);

  } catch {
    return json({
      error: "No se pudieron buscar las canciones."
    }, 500, headers);
  }
}

  // RECOMENDACIONES AUTOMATICAS DE RADIO
  if (
    path === "/radio/recommendations" &&
    request.method === "GET"
  ) {
    try {
      const auth = await getProfileSession(request, env);

      if (auth.error) {
        return json({
          error: auth.error
        }, auth.status, headers);
      }

      const artist = (url.searchParams.get("artist") || "").trim();

      if (!artist) {
        return json({
          error: "Debes indicar un artista."
        }, 400, headers);
      }

      const excludedIds = [
        ...new Set(
          (url.searchParams.get("exclude") || "")
            .split(",")
            .map(Number)
            .filter(id => Number.isSafeInteger(id) && id > 0)
        )
      ];

      const excludedJson = JSON.stringify(excludedIds);

      // PRIMERO: canciones del mismo artista.
      const sameArtist = await env.DB.prepare(`
        SELECT id, title, artist, album, file_key
        FROM tracks
        WHERE artist = ? COLLATE NOCASE
          AND id NOT IN (
            SELECT CAST(value AS INTEGER)
            FROM json_each(?)
          )
        ORDER BY RANDOM()
        LIMIT 5
      `).bind(
        artist,
        excludedJson
      ).all();

      const recommendations = sameArtist.results || [];

      // SI FALTAN CANCIONES: completar con otros artistas.
      if (recommendations.length < 5) {
        const selectedIds = [
          ...excludedIds,
          ...recommendations.map(track => track.id)
        ];

        const remaining = 5 - recommendations.length;

        const others = await env.DB.prepare(`
          SELECT id, title, artist, album, file_key
          FROM tracks
          WHERE id NOT IN (
            SELECT CAST(value AS INTEGER)
            FROM json_each(?)
          )
          ORDER BY RANDOM()
          LIMIT ?
        `).bind(
          JSON.stringify(selectedIds),
          remaining
        ).all();

        recommendations.push(...(others.results || []));
      }

      return json({
        tracks: recommendations
      }, 200, headers);

    } catch {
      return json({
        error: "No se pudieron obtener recomendaciones."
      }, 500, headers);
    }
  }

  return json({
    error: "Ruta no encontrada"
  }, 404, headers);
}

export default {
  async fetch(request, env) {
    try {
      return await handleRequest(request, env);
    } catch {
      return json({
        error: "Error interno del servidor"
      }, 500, corsHeaders(request));
    }
  }
};