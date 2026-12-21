
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Profile = {
  id: number;
  name: string;
  role: "admin" | "member";
  avatar_url?: string | null;
};

const API = "/api";

export default function FamiliaPage() {
  const router = useRouter();

  const [profiles, setProfiles] = useState<Profile[]>([]);
const [newName, setNewName] = useState("");

const [invitationEmail, setInvitationEmail] = useState("");
const [invitationDays, setInvitationDays] = useState("7");
const [sendingInvitation, setSendingInvitation] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadProfiles() {
    setLoading(true);
    setError("");

    try {
      const sessionResponse = await fetch(`${API}/auth/me`, {
        method: "GET",
        credentials: "include",
      });

      const sessionData = await sessionResponse.json();

      if (!sessionResponse.ok || !sessionData.authenticated) {
        router.replace("/login");
        return;
      }

      if (!sessionData.activeProfileId) {
        router.replace("/seleccionar-perfil");
        return;
      }

      const activeProfile = (sessionData.profiles || []).find(
        (profile: Profile) => profile.id === sessionData.activeProfileId
      );

      setIsAdmin(activeProfile?.role === "admin");

      const response = await fetch(`${API}/auth/profiles`, {
        method: "GET",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "No se pudieron cargar los perfiles.");
      }

      setProfiles(data.profiles || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Ha ocurrido un error al cargar los perfiles."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProfiles();
  }, []);

  async function createProfile() {
    const name = newName.trim();

    if (!name) {
      setError("Escribe el nombre del nuevo miembro.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${API}/auth/profiles`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "No se pudo crear el perfil.");
      }

      setNewName("");
      setMessage("Perfil creado correctamente.");
      await loadProfiles();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo crear el perfil."
      );
    } finally {
      setSaving(false);
    }
  }

    async function sendMemberInvitation() {
    const email = invitationEmail.trim().toLowerCase();
    const days = Number(invitationDays);

    if (!email) {
      setError("Introduce el correo electrónico del nuevo miembro.");
      return;
    }

    if (!Number.isInteger(days) || days < 1 || days > 30) {
      setError("La invitación debe durar entre 1 y 30 días.");
      return;
    }

    setSendingInvitation(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${API}/auth/invitations/member`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          expiryDays: days,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "No se pudo enviar la invitación."
        );
      }

      setInvitationEmail("");
      setMessage(`Invitación enviada correctamente a ${email}.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo enviar la invitación."
      );
    } finally {
      setSendingInvitation(false);
    }
  }

  async function renameProfile(id: number) {
    const name = editingName.trim();

    if (!name) {
      setError("El nombre no puede estar vacío.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${API}/auth/profiles/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "No se pudo cambiar el nombre.");
      }

      setEditingId(null);
      setEditingName("");
      setMessage("Nombre actualizado correctamente.");
      await loadProfiles();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo cambiar el nombre."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteProfile(id: number, name: string) {
    const confirmed = window.confirm(
      `¿Seguro que quieres eliminar el perfil de ${name}?`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${API}/auth/profiles/${id}`, {
        method: "DELETE",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "No se pudo eliminar el perfil.");
      }

      setMessage("Perfil eliminado correctamente.");
      await loadProfiles();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo eliminar el perfil."
      );
    } finally {
      setSaving(false);
    }
  }

    async function logoutAllSessions() {
    const confirmed = window.confirm(
      "¿Quieres cerrar todas las sesiones de OttoMusic? Todos los dispositivos tendrán que iniciar sesión de nuevo."
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${API}/auth/logout-all`, {
        method: "POST",
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "No se pudieron cerrar todas las sesiones."
        );
      }

      router.replace("/login");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron cerrar todas las sesiones."
      );
      setSaving(false);
    }
  }

  const styles: { [key: string]: React.CSSProperties } = {
    page: {
      minHeight: "100vh",
      background: "#09090d",
      color: "#f5f5f7",
      padding: "32px 20px",
      fontFamily: "Arial, sans-serif",
    },
    container: {
      maxWidth: "720px",
      margin: "0 auto",
    },
    title: {
      fontSize: "30px",
      fontWeight: 700,
      marginBottom: "8px",
    },
    subtitle: {
      color: "#a1a1aa",
      marginBottom: "28px",
      lineHeight: 1.5,
    },
    panel: {
      background: "#15151d",
      border: "1px solid #292936",
      borderRadius: "14px",
      padding: "22px",
      marginBottom: "20px",
    },
    input: {
      width: "100%",
      boxSizing: "border-box",
      background: "#20202c",
      border: "1px solid #383849",
      borderRadius: "9px",
      padding: "13px",
      color: "#fff",
      fontSize: "15px",
      outline: "none",
      marginBottom: "12px",
    },
    button: {
      background: "#c4b5fd",
      color: "#171322",
      border: "none",
      borderRadius: "9px",
      padding: "11px 17px",
      fontWeight: 700,
      cursor: "pointer",
      fontSize: "14px",
    },
    secondaryButton: {
      background: "#292936",
      color: "#f5f5f7",
      border: "1px solid #414152",
      borderRadius: "8px",
      padding: "9px 13px",
      cursor: "pointer",
      fontSize: "13px",
    },
    deleteButton: {
      background: "#3a2028",
      color: "#ffb4c0",
      border: "1px solid #63313e",
      borderRadius: "8px",
      padding: "9px 13px",
      cursor: "pointer",
      fontSize: "13px",
    },
    profile: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "14px",
      padding: "16px 0",
      borderBottom: "1px solid #30303b",
      flexWrap: "wrap",
    },
    profileName: {
      fontSize: "16px",
      fontWeight: 600,
    },
    role: {
      color: "#a1a1aa",
      fontSize: "12px",
      marginTop: "5px",
    },
    actions: {
      display: "flex",
      gap: "8px",
      flexWrap: "wrap",
    },
    message: {
      color: "#65d6a5",
      marginBottom: "16px",
    },
    error: {
      color: "#ff8e9b",
      marginBottom: "16px",
    },
    back: {
      background: "transparent",
      color: "#c4b5fd",
      border: "none",
      padding: "10px 0",
      cursor: "pointer",
      fontSize: "14px",
      marginBottom: "18px",
    },
  };

  return (
    <main style={styles.page}>
      <div style={styles.container}>
        <button style={styles.back} onClick={() => router.push("/")}>
          ← Volver al reproductor
        </button>

        <h1 style={styles.title}>Gestión familiar</h1>

        <p style={styles.subtitle}>
          Administra los perfiles de las personas que utilizan OttoMusic
          dentro de tu cuenta familiar.
        </p>

        {message && <p style={styles.message}>{message}</p>}
        {error && <p style={styles.error}>{error}</p>}

        {loading ? (
          <div style={styles.panel}>Cargando perfiles...</div>
        ) : !isAdmin ? (
          <div style={styles.panel}>
            <h2 style={{ marginTop: 0 }}>Acceso restringido</h2>
            <p style={{ color: "#a1a1aa", lineHeight: 1.5 }}>
              Solo el administrador de la cuenta puede gestionar los perfiles
              familiares.
            </p>
            <button
              style={styles.button}
              onClick={() => router.push("/")}
            >
              Volver al reproductor
            </button>
          </div>
        ) : (
          <>

            <section style={styles.panel}>
  <h2 style={{ fontSize: "19px", marginTop: 0 }}>
    Invitar a un miembro por correo
  </h2>

  <p style={{ color: "#a1a1aa", fontSize: "14px", lineHeight: 1.5 }}>
    Envía una invitación personal. La persona podrá crear su propio
    correo, contraseña y perfil dentro de esta cuenta familiar.
  </p>

  <input
    style={styles.input}
    type="email"
    value={invitationEmail}
    onChange={(e) => setInvitationEmail(e.target.value)}
    placeholder="Correo electrónico del invitado"
    maxLength={254}
    autoComplete="email"
  />

  <label style={{ display: "block", color: "#d4d4dc", fontSize: "13px", marginBottom: "8px" }}>
    La invitación caduca en:
  </label>

  <select
    style={styles.input}
    value={invitationDays}
    onChange={(e) => setInvitationDays(e.target.value)}
  >
    <option value="1">1 día</option>
    <option value="3">3 días</option>
    <option value="7">7 días</option>
    <option value="14">14 días</option>
    <option value="30">30 días</option>
  </select>

  <button
    style={styles.button}
    onClick={sendMemberInvitation}
    disabled={sendingInvitation || saving}
  >
    {sendingInvitation ? "Enviando invitación..." : "Enviar invitación"}
  </button>
</section>

            <section style={styles.panel}>
              <h2 style={{ fontSize: "19px", marginTop: 0 }}>
                Añadir un miembro
              </h2>

              <p style={{ color: "#a1a1aa", fontSize: "14px" }}>
                Crea un perfil para otra persona de la familia.
              </p>

              <input
                style={styles.input}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nombre del nuevo miembro"
                maxLength={60}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !saving) createProfile();
                }}
              />

              <button
                style={styles.button}
                onClick={createProfile}
                disabled={saving}
              >
                {saving ? "Guardando..." : "Crear perfil"}
              </button>
            </section>

            <section style={styles.panel}>
              <h2 style={{ fontSize: "19px", marginTop: 0 }}>
                Miembros de la familia
              </h2>

              {profiles.length === 0 ? (
                <p style={{ color: "#a1a1aa" }}>
                  Todavía no hay perfiles creados.
                </p>
              ) : (
                profiles.map((profile) => (
                  <div key={profile.id} style={styles.profile}>
                    <div style={{ flex: 1, minWidth: "150px" }}>
                      {editingId === profile.id ? (
                        <input
                          style={{ ...styles.input, marginBottom: 0 }}
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          maxLength={60}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !saving) {
                              renameProfile(profile.id);
                            }
                          }}
                        />
                      ) : (
                        <>
                          <div style={styles.profileName}>
                            {profile.name}
                          </div>
                          <div style={styles.role}>
                            {profile.role === "admin"
                              ? "Administrador"
                              : "Miembro"}
                          </div>
                        </>
                      )}
                    </div>

                    {profile.role === "member" && (
                      <div style={styles.actions}>
                        {editingId === profile.id ? (
                          <>
                            <button
                              style={styles.button}
                              onClick={() => renameProfile(profile.id)}
                              disabled={saving}
                            >
                              Guardar
                            </button>
                            <button
                              style={styles.secondaryButton}
                              onClick={() => {
                                setEditingId(null);
                                setEditingName("");
                              }}
                            >
                              Cancelar
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              style={styles.secondaryButton}
                              onClick={() => {
                                setEditingId(profile.id);
                                setEditingName(profile.name);
                                setError("");
                                setMessage("");
                              }}
                              disabled={saving}
                            >
                              Renombrar
                            </button>

                            <button
                              style={styles.deleteButton}
                              onClick={() =>
                                deleteProfile(profile.id, profile.name)
                              }
                              disabled={saving}
                            >
                              Eliminar
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </section>

                        <section style={styles.panel}>
              <h2 style={{ fontSize: "19px", marginTop: 0 }}>
                Seguridad de la cuenta
              </h2>

              <p style={{ color: "#a1a1aa", fontSize: "14px", lineHeight: 1.5 }}>
                Si has iniciado sesión en otros dispositivos, puedes cerrar
                todas las sesiones de la cuenta. Todos tendrán que volver a
                identificarse.
              </p>

              <button
                style={styles.deleteButton}
                onClick={logoutAllSessions}
                disabled={saving}
              >
                Cerrar sesión en todos los dispositivos
              </button>
            </section>

            <button
              style={styles.secondaryButton}
              onClick={() => router.push("/seleccionar-perfil")}
            >
              Cambiar de perfil
            </button>
          </>
        )}
      </div>
    </main>
  );
}
