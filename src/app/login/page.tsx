
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo iniciar sesión.");
      }

      if (data.accessType === "member") {
        router.push("/");
      } else {
        router.push("/seleccionar-perfil");
      }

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
      <section style={styles.card}>
        <div style={styles.logo}>
          Otto<span>Music</span>
        </div>

        <div style={styles.tag}>BIENVENIDO DE NUEVO</div>

        <h1 style={styles.title}>Iniciar sesión</h1>

        <p style={styles.description}>
          Accede a tu cuenta familiar y disfruta de toda
          vuestra música y listas compartidas.
        </p>

        <form onSubmit={handleLogin} style={styles.form}>
          <label style={styles.label}>Correo electrónico</label>

          <input
            style={styles.input}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="correo@ejemplo.com"
            autoComplete="email"
            maxLength={254}
            required
          />

          <label style={styles.label}>Contraseña</label>

          <input
            style={styles.input}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Introduce tu contraseña"
            autoComplete="current-password"
            required
          />

          <a href="/restablecer-contrasena" style={styles.forgotLink}>
            ¿Has olvidado tu contraseña?
          </a>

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
            {loading ? "Accediendo..." : "Entrar en OttoMusic"}
          </button>
        </form>

        <p style={styles.footer}>
          ¿Todavía no tienes una cuenta familiar?
        </p>

        <a href="/registro" style={styles.link}>
          Crear cuenta mediante invitación
        </a>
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
    gap: "12px",
  },
  label: {
    color: "#d4d4dc",
    fontSize: "13px",
    fontWeight: 600,
    marginTop: "8px",
  },
  input: {
    width: "100%",
    height: "48px",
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
  },
  footer: {
    color: "#a1a1aa",
    fontSize: "13px",
    textAlign: "center",
    marginTop: "25px",
    marginBottom: "10px",
  },
  link: {
    display: "block",
    color: "#c4b5fd",
    fontSize: "13px",
    fontWeight: 700,
    textAlign: "center",
    textDecoration: "none",
  },
    forgotLink: {
    color: "#c4b5fd",
    fontSize: "13px",
    textAlign: "right",
    textDecoration: "none",
    marginTop: "2px",
  },
};
