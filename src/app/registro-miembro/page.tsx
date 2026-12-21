
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function RegistroMiembroPage() {
  const router = useRouter();

  const [invitationCode, setInvitationCode] = useState("");
  const [profileName, setProfileName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("codigo");

    if (code) {
      setInvitationCode(code);
    }
  }, []);

  async function handleRegister(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!invitationCode.trim()) {
      setError("Falta el código de invitación.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    if (password.length < 10) {
      setError("La contraseña debe tener al menos 10 caracteres.");
      return;
    }

    if (!profileName.trim()) {
      setError("Introduce el nombre de tu perfil.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/register-member", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          invitationCode: invitationCode.trim(),
          profileName: profileName.trim(),
          email: email.trim(),
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo completar el registro.");
      }

      router.replace("/");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo conectar con OttoMusic."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={styles.page}>
      <div style={styles.card}>
        <div style={styles.logo}>
          Otto<span>Music</span>
        </div>

        <div style={styles.tag}>INVITACIÓN FAMILIAR</div>

        <h1 style={styles.title}>Únete a la familia</h1>

        <p style={styles.description}>
          Crea tu acceso personal a OttoMusic. Tendrás tu propio
          correo, contraseña y perfil, dentro de la cuenta familiar
          que te ha invitado.
        </p>

        <form onSubmit={handleRegister} style={styles.form}>
          <label style={styles.label}>Código de invitación</label>
          <input
            style={styles.input}
            type="text"
            value={invitationCode}
            onChange={(e) => setInvitationCode(e.target.value)}
            placeholder="Código recibido por correo"
            autoComplete="off"
            required
          />

          <label style={styles.label}>Nombre de tu perfil</label>
          <input
            style={styles.input}
            type="text"
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            placeholder="Tu nombre"
            maxLength={60}
            required
          />

          <label style={styles.label}>Tu correo electrónico</label>
          <input
            style={styles.input}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="El correo al que llegó la invitación"
            maxLength={254}
            autoComplete="email"
            required
          />

          <label style={styles.label}>Tu contraseña</label>
          <input
            style={styles.input}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mínimo 10 caracteres"
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            required
          />

          <label style={styles.label}>Repite tu contraseña</label>
          <input
            style={styles.input}
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Vuelve a escribir tu contraseña"
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            required
          />

          {error && (
            <div style={styles.error}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              ...styles.button,
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? "Creando acceso..." : "Crear mi acceso personal"}
          </button>
        </form>

        <p style={styles.footer}>
          ¿Ya tienes acceso?{" "}
          <a href="/login" style={styles.link}>
            Iniciar sesión
          </a>
        </p>
      </div>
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
    maxWidth: "460px",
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
    fontSize: "30px",
    fontWeight: 800,
    letterSpacing: "-1px",
    margin: "0 0 10px",
  },
  description: {
    color: "#a1a1aa",
    fontSize: "14px",
    lineHeight: 1.6,
    marginBottom: "28px",
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
  label: {
    color: "#d4d4dc",
    fontSize: "13px",
    fontWeight: 600,
    marginTop: "8px",
  },
  input: {
    width: "100%",
    height: "47px",
    padding: "0 13px",
    color: "#ffffff",
    background: "#09090d",
    border: "1px solid #353541",
    borderRadius: "10px",
    outline: "none",
    fontSize: "14px",
  },
  button: {
    height: "49px",
    marginTop: "15px",
    color: "#17121f",
    background: "#a78bfa",
    border: 0,
    borderRadius: "10px",
    fontSize: "14px",
    fontWeight: 800,
    cursor: "pointer",
  },
  error: {
    padding: "12px",
    color: "#fecaca",
    background: "#351c25",
    border: "1px solid #713344",
    borderRadius: "9px",
    fontSize: "13px",
    lineHeight: 1.5,
    marginTop: "8px",
  },
  footer: {
    color: "#a1a1aa",
    fontSize: "13px",
    textAlign: "center",
    marginTop: "25px",
  },
  link: {
    color: "#c4b5fd",
    textDecoration: "none",
    fontWeight: 700,
  },
};
