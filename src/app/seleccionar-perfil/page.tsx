
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Profile = {
  id: number;
  name: string;
  role: "admin" | "member";
  avatar_url?: string | null;
};

export default function SeleccionarPerfilPage() {
  const router = useRouter();

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadProfiles() {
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

        if (data.accessType === "member") {
          router.replace("/");
          return;
        }

        setEmail(data.account?.email || "");
        setProfiles(data.profiles || []);

        if (!data.profiles || data.profiles.length === 0) {
          setError("Esta cuenta todavía no tiene perfiles.");
        }
      } catch {
        setError("No se pudo conectar con OttoMusic.");
      } finally {
        setLoading(false);
      }
    }

    loadProfiles();
  }, [router]);

  async function selectProfile(profileId: number) {
    setSelecting(profileId);
    setError("");

    try {
      const response = await fetch(
        "/api/auth/select-profile",
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ profileId }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo seleccionar el perfil.");
      }

      router.push("/");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo seleccionar el perfil."
      );
    } finally {
      setSelecting(null);
    }
  }

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <div style={styles.logo}>
          Otto<span>Music</span>
        </div>

        <div style={styles.tag}>TU ESPACIO MUSICAL</div>

        <h1 style={styles.title}>¿Quién está escuchando?</h1>

        <p style={styles.description}>
          Selecciona tu perfil para acceder a tus listas y
          a la música compartida de tu familia.
        </p>

        {email && (
          <p style={styles.email}>
            Cuenta: {email}
          </p>
        )}

        {loading ? (
          <p style={styles.message}>Cargando perfiles...</p>
        ) : (
          <div style={styles.profiles}>
            {profiles.map((profile) => (
              <button
                key={profile.id}
                type="button"
                disabled={selecting !== null}
                onClick={() => selectProfile(profile.id)}
                style={styles.profile}
              >
                <div style={styles.avatar}>
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt=""
                      style={styles.avatarImage}
                    />
                  ) : (
                    profile.name.charAt(0).toUpperCase()
                  )}
                </div>

                <div style={styles.profileInfo}>
                  <strong>{profile.name}</strong>
                  <span>
                    {profile.role === "admin"
                      ? "Administrador familiar"
                      : "Miembro de la familia"}
                  </span>
                </div>

                <span style={styles.arrow}>
                  {selecting === profile.id ? "..." : "›"}
                </span>
              </button>
            ))}
          </div>
        )}

        {error && (
          <div style={styles.error}>
            {error}
          </div>
        )}

        <button
          type="button"
          style={styles.logout}
          onClick={async () => {
            try {
              await fetch("/api/auth/logout", {
                method: "POST",
                credentials: "include",
              });
            } finally {
              router.replace("/login");
            }
          }}
        >
          Cerrar sesión
        </button>
      </section>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "30px 16px",
    background: "#09090d",
  },
  card: {
    width: "100%",
    maxWidth: "490px",
    padding: "38px",
    background: "#15151d",
    border: "1px solid #30303c",
    borderRadius: "20px",
    boxShadow: "0 20px 70px #0008",
  },
  logo: {
    fontSize: "30px",
    fontWeight: 800,
    letterSpacing: "-1.5px",
    marginBottom: "28px",
  },
  tag: {
    color: "#c4b5fd",
    fontSize: "11px",
    fontWeight: 700,
    letterSpacing: "2px",
    marginBottom: "12px",
  },
  title: {
    color: "#ffffff",
    fontSize: "28px",
    fontWeight: 800,
    letterSpacing: "-1px",
    margin: "0 0 10px",
  },
  description: {
    color: "#a1a1aa",
    fontSize: "14px",
    lineHeight: 1.6,
    marginBottom: "20px",
  },
  email: {
    color: "#92929e",
    fontSize: "12px",
    marginBottom: "20px",
  },
  profiles: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    marginTop: "20px",
  },
  profile: {
    width: "100%",
    display: "flex",
    alignItems: "center",
    gap: "15px",
    padding: "15px",
    color: "white",
    background: "#20202c",
    border: "1px solid #353541",
    borderRadius: "13px",
    textAlign: "left",
    cursor: "pointer",
  },
  avatar: {
    width: "49px",
    height: "49px",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    color: "#17121f",
    background: "#c4b5fd",
    borderRadius: "50%",
    fontSize: "21px",
    fontWeight: 800,
  },
  avatarImage: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
  profileInfo: {
    display: "flex",
    flexDirection: "column",
    gap: "5px",
    flex: 1,
  },
  arrow: {
    color: "#c4b5fd",
    fontSize: "27px",
  },
  message: {
    color: "#a1a1aa",
    padding: "25px 0",
  },
  error: {
    padding: "12px",
    color: "#fecaca",
    background: "#351c25",
    border: "1px solid #713344",
    borderRadius: "9px",
    fontSize: "13px",
    marginTop: "18px",
  },
  logout: {
    display: "block",
    margin: "25px auto 0",
    padding: "10px 18px",
    color: "#a1a1aa",
    background: "transparent",
    border: "1px solid #353541",
    borderRadius: "9px",
    cursor: "pointer",
  },
};
