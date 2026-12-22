"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

function ResetForm() {
  const searchParams = useSearchParams();
  const code = searchParams.get("codigo") || "";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function handleForgot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    try {
      const response = await fetch("/api/superadmin/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo procesar la solicitud.");
      }

      setNotice(
        data.message ||
        "Si el correo está registrado, recibirás un enlace para restablecer la contraseña."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo conectar con OttoMusic."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (password.length < 10 || password.length > 128) {
      setError("La contraseña debe tener entre 10 y 128 caracteres.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/superadmin/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo cambiar la contraseña.");
      }

      setNotice(
        data.message ||
        "Contraseña cambiada correctamente. Ya puedes iniciar sesión."
      );
      setPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo conectar con OttoMusic."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <div style={styles.logo}>
          Otto<span style={{ color: "#c4b5fd" }}>Music</span>
        </div>

        <div style={styles.tag}>ÁREA PRIVADA</div>

        <h1 style={styles.title}>
          {code ? "Crear nueva contraseña" : "Recuperar contraseña"}
        </h1>

        <p style={styles.description}>
          {code
            ? "Introduce la nueva contraseña del superadministrador. Debe tener al menos 10 caracteres."
            : "Introduce el correo electrónico del superadministrador y te enviaremos un enlace para cambiar la contraseña."}
        </p>

        {!notice && (
          <form onSubmit={code ? handleReset : handleForgot} style={styles.form}>
            {!code ? (
              <>
                <label style={styles.label}>Correo electrónico</label>
                <input
                  style={styles.input}
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  maxLength={254}
                  required
                />
              </>
            ) : (
              <>
                <label style={styles.label}>Nueva contraseña</label>
                <input
                  style={styles.input}
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={128}
                  required
                />

                <label style={styles.label}>Confirmar contraseña</label>
                <input
                  style={styles.input}
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={128}
                  required
                />
              </>
            )}

            {error && <div style={styles.error}>{error}</div>}

            <button type="submit" disabled={loading} style={styles.button}>
              {loading
                ? "Procesando..."
                : code
                  ? "Cambiar contraseña"
                  : "Enviar enlace de recuperación"}
            </button>
          </form>
        )}

        {notice && <div style={styles.notice}>{notice}</div>}

        <Link href="/superadmin" style={styles.link}>
          Volver al acceso de superadministrador
        </Link>
      </section>
    </main>
  );
}

export default function SuperadminRestablecerPage() {
  return (
    <Suspense fallback={<main style={styles.page}>Cargando...</main>}>
      <ResetForm />
    </Suspense>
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
    marginBottom: "25px",
    color: "#ffffff",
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
    fontSize: "27px",
    fontWeight: 800,
    margin: "0 0 12px",
  },
  description: {
    color: "#a1a1aa",
    fontSize: "14px",
    lineHeight: 1.6,
    marginBottom: "25px",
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
    boxSizing: "border-box",
  },
  button: {
    minHeight: "49px",
    marginTop: "10px",
    padding: "0 15px",
    color: "#17121f",
    background: "#a78bfa",
    border: 0,
    borderRadius: "10px",
    fontSize: "13px",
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
  notice: {
    padding: "12px",
    color: "#bbf7d0",
    background: "#14291f",
    border: "1px solid #28543a",
    borderRadius: "9px",
    fontSize: "13px",
    lineHeight: 1.5,
  },
  link: {
    display: "block",
    marginTop: "22px",
    color: "#c4b5fd",
    fontSize: "13px",
    fontWeight: 700,
    textAlign: "center",
    textDecoration: "none",
  },
};
