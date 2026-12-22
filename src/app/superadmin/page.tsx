
"use client";

import { useEffect, useState, type FormEvent } from "react";

type Account = {
  id: number;
  email: string;
  created_at: string;
  subscription_expires_at: string | null;
  is_blocked: number;
  profile_count: number;
  invitation_count: number;
};

type Profile = {
  id: number;
  name: string;
  role: string;
  avatar_url: string | null;
};

type Invitation = {
  id: number;
  recipient_email: string;
  invitation_type: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
  email_sent_at: string | null;
};

type AccountDetail = {
  account: Account;
  profiles: Profile[];
  invitations: Invitation[];
};

export default function SuperadminPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<AccountDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteDays, setInviteDays] = useState("7");
  const [sendingInvite, setSendingInvite] = useState(false);

  const [expiryDate, setExpiryDate] = useState("");
  const [savingExpiry, setSavingExpiry] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch("/api/superadmin/me", {
          credentials: "include",
        });

        const data = await response.json();
        setAuthenticated(response.ok && data.authenticated === true);
      } catch {
        setAuthenticated(false);
      } finally {
        setLoading(false);
      }
    }

    checkSession();
  }, []);

  useEffect(() => {
    if (authenticated) {
      loadAccounts();
    }
  }, [authenticated]);

  useEffect(() => {
    if (selectedId !== null && authenticated) {
      loadAccountDetail(selectedId);
    } else {
      setDetail(null);
    }
  }, [selectedId, authenticated]);

  async function loadAccounts() {
    try {
      const response = await fetch("/api/superadmin/accounts", {
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudieron cargar las cuentas.");
      }

      const list: Account[] = data.accounts || [];
      setAccounts(list);

      if (selectedId !== null && !list.some((item) => item.id === selectedId)) {
        setSelectedId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cargando cuentas.");
    }
  }

  async function loadAccountDetail(id: number) {
    setLoadingDetail(true);
    setError("");

    try {
      const response = await fetch(`/api/superadmin/accounts/${id}`, {
        credentials: "include",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo cargar la cuenta.");
      }

      setDetail({
        account: data.account,
        profiles: data.profiles || [],
        invitations: data.invitations || [],
      });

      setExpiryDate(
        data.account.subscription_expires_at
          ? String(data.account.subscription_expires_at).slice(0, 10)
          : ""
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cargando la cuenta.");
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/superadmin/login", {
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

      setPassword("");
      setAuthenticated(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo conectar con OttoMusic."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    try {
      await fetch("/api/superadmin/logout", {
        method: "POST",
        credentials: "include",
      });
    } finally {
      setAuthenticated(false);
      setAccounts([]);
      setSelectedId(null);
      setDetail(null);
      setEmail("");
      setPassword("");
      setError("");
      setNotice("");
    }
  }

  async function sendInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSendingInvite(true);

    try {
      const response = await fetch("/api/superadmin/invitations", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          expiryDays: Number(inviteDays),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo enviar la invitación.");
      }

      setNotice(`Invitación enviada correctamente a ${data.email}.`);
      setInviteEmail("");
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error enviando invitación.");
    } finally {
      setSendingInvite(false);
    }
  }

  async function saveExpiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedId || !expiryDate) return;

    setError("");
    setNotice("");
    setSavingExpiry(true);

    try {
      const response = await fetch("/api/superadmin/accounts/expiry", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          account_id: selectedId,
          expiry_date: expiryDate,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo modificar la fecha.");
      }

      setNotice("Fecha de vencimiento actualizada.");
      await loadAccounts();
      await loadAccountDetail(selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error modificando fecha.");
    } finally {
      setSavingExpiry(false);
    }
  }

  async function renewAccount() {
    if (!selectedId) return;

    setError("");
    setNotice("");
    setActionLoading(true);

    try {
      const response = await fetch("/api/superadmin/accounts/renew", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          account_id: selectedId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo renovar la suscripción.");
      }

      setNotice("Suscripción renovada un año.");
      await loadAccounts();
      await loadAccountDetail(selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error renovando suscripción.");
    } finally {
      setActionLoading(false);
    }
  }

  async function toggleBlock() {
    if (!detail) return;

    const blocked = detail.account.is_blocked === 1;
    const message = blocked
      ? "¿Quieres desbloquear esta cuenta?"
      : "¿Quieres bloquear esta cuenta?";

    if (!window.confirm(message)) return;

    setError("");
    setNotice("");
    setActionLoading(true);

    try {
      const response = await fetch("/api/superadmin/accounts/block", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          account_id: detail.account.id,
          is_blocked: !blocked,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo cambiar el estado.");
      }

      setNotice(blocked ? "Cuenta desbloqueada." : "Cuenta bloqueada.");
      await loadAccounts();
      await loadAccountDetail(detail.account.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cambiando estado.");
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return (
      <main style={styles.page}>
        <p style={styles.muted}>Comprobando acceso...</p>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main style={styles.page}>
        <section style={styles.loginCard}>
          <div style={styles.logo}>Otto<span>Music</span></div>
          <div style={styles.tag}>ÁREA PRIVADA</div>
          <h1 style={styles.title}>Superadministrador</h1>
          <p style={styles.description}>
            Acceso independiente para gestionar las cuentas familiares,
            invitaciones y suscripciones de OttoMusic.
          </p>

          <form onSubmit={handleLogin} style={styles.form}>
            <label style={styles.label}>Correo electrónico</label>
            <input
              style={styles.input}
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Correo del superadministrador"
              autoComplete="username"
              maxLength={254}
              required
            />

            <label style={styles.label}>Contraseña</label>
            <input
              style={styles.input}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Contraseña"
              autoComplete="current-password"
              required
            />

            <a href="/superadmin/restablecer-contrasena" style={styles.forgotLink}>
              ¿Has olvidado tu contraseña?
            </a>

            {error && <div style={styles.error}>{error}</div>}

            <button type="submit" disabled={submitting} style={styles.button}>
              {submitting ? "Accediendo..." : "Entrar"}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main style={styles.dashboard}>
      <header style={styles.header}>
        <div>
          <div style={styles.logo}>Otto<span>Music</span></div>
          <div style={styles.tag}>PANEL DE SUPERADMINISTRACIÓN</div>
        </div>

        <button onClick={handleLogout} style={styles.secondaryButton}>
          Cerrar sesión
        </button>
      </header>

      {error && <div style={styles.error}>{error}</div>}
      {notice && <div style={styles.notice}>{notice}</div>}

      <section style={styles.section}>
        <h2 style={styles.sectionTitle}>Enviar invitación familiar</h2>
        <p style={styles.description}>
          La persona recibirá un correo para crear su cuenta familiar.
          La suscripción se activará durante un año al registrarse.
        </p>

        <form onSubmit={sendInvitation} style={styles.inviteForm}>
          <div style={styles.field}>
            <label style={styles.label}>Correo del destinatario</label>
            <input
              style={styles.input}
              type="email"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="usuario@ejemplo.com"
              maxLength={254}
              required
            />
          </div>

          <div style={styles.fieldSmall}>
            <label style={styles.label}>Validez de la invitación</label>
            <select
              style={styles.input}
              value={inviteDays}
              onChange={(event) => setInviteDays(event.target.value)}
            >
              <option value="1">1 día</option>
              <option value="3">3 días</option>
              <option value="7">7 días</option>
              <option value="15">15 días</option>
              <option value="30">30 días</option>
            </select>
          </div>

          <button type="submit" disabled={sendingInvite} style={styles.button}>
            {sendingInvite ? "Enviando..." : "Enviar invitación"}
          </button>
        </form>
      </section>

      <div style={styles.columns}>
        <section style={styles.accountsSection}>
          <div style={styles.sectionHeading}>
            <h2 style={styles.sectionTitle}>Cuentas familiares</h2>
            <button onClick={loadAccounts} style={styles.smallButton}>
              Actualizar
            </button>
          </div>

          <p style={styles.muted}>{accounts.length} cuentas registradas</p>

          {accounts.length === 0 && (
            <p style={styles.description}>No hay cuentas registradas.</p>
          )}

          {accounts.map((account) => (
            <button
              key={account.id}
              onClick={() => setSelectedId(account.id)}
              style={{
                ...styles.accountCard,
                borderColor:
                  selectedId === account.id ? "#a78bfa" : "#30303c",
                background:
                  selectedId === account.id ? "#211b30" : "#15151d",
              }}
            >
              <strong style={styles.accountEmail}>{account.email}</strong>
              <span style={styles.accountMeta}>
                Cuenta #{account.id} · {account.profile_count} perfiles
              </span>
              <span style={styles.accountMeta}>
                Vence: {formatDate(account.subscription_expires_at)}
              </span>
              <span
                style={{
                  ...styles.status,
                  color: account.is_blocked ? "#fca5a5" : "#86efac",
                }}
              >
                {account.is_blocked ? "BLOQUEADA" : "ACTIVA"}
              </span>
            </button>
          ))}
        </section>

        <section style={styles.detailSection}>
          <h2 style={styles.sectionTitle}>Detalle de cuenta</h2>

          {selectedId === null && (
            <p style={styles.description}>
              Selecciona una cuenta para consultar sus datos y gestionarla.
            </p>
          )}

          {loadingDetail && (
            <p style={styles.muted}>Cargando información de la cuenta...</p>
          )}

          {detail && !loadingDetail && (
            <>
              <div style={styles.detailCard}>
                <div style={styles.tag}>CUENTA #{detail.account.id}</div>
                <h3 style={styles.accountEmail}>{detail.account.email}</h3>
                <p style={styles.muted}>
                  Creada: {formatDate(detail.account.created_at)}
                </p>
                <p style={styles.muted}>
                  Estado: {detail.account.is_blocked ? "Bloqueada" : "Activa"}
                </p>

                <div style={styles.actionButtons}>
                  <button
                    onClick={toggleBlock}
                    disabled={actionLoading}
                    style={styles.secondaryButton}
                  >
                    {detail.account.is_blocked ? "Desbloquear cuenta" : "Bloquear cuenta"}
                  </button>

                  <button
                    onClick={renewAccount}
                    disabled={actionLoading}
                    style={styles.button}
                  >
                    Renovar un año
                  </button>
                </div>
              </div>

              <div style={styles.detailCard}>
                <h3 style={styles.subTitle}>Suscripción</h3>
                <p style={styles.muted}>
                  Vencimiento actual: {formatDate(detail.account.subscription_expires_at)}
                </p>

                <form onSubmit={saveExpiry} style={styles.form}>
                  <label style={styles.label}>Establecer nueva fecha</label>
                  <input
                    style={styles.input}
                    type="date"
                    value={expiryDate}
                    onChange={(event) => setExpiryDate(event.target.value)}
                    required
                  />
                  <button
                    type="submit"
                    disabled={savingExpiry || !expiryDate}
                    style={styles.button}
                  >
                    {savingExpiry ? "Guardando..." : "Guardar vencimiento"}
                  </button>
                </form>
              </div>

              <div style={styles.detailCard}>
                <h3 style={styles.subTitle}>
                  Perfiles ({detail.profiles.length})
                </h3>

                {detail.profiles.length === 0 && (
                  <p style={styles.muted}>Sin perfiles.</p>
                )}

                {detail.profiles.map((profile) => (
                  <div key={profile.id} style={styles.listRow}>
                    <strong>{profile.name}</strong>
                    <span style={styles.muted}>
                      {profile.role === "admin" ? "Administrador" : "Miembro"}
                    </span>
                  </div>
                ))}
              </div>

              <div style={styles.detailCard}>
                <h3 style={styles.subTitle}>
                  Invitaciones ({detail.invitations.length})
                </h3>

                {detail.invitations.length === 0 && (
                  <p style={styles.muted}>Sin invitaciones registradas.</p>
                )}

                {detail.invitations.map((invitation) => (
                  <div key={invitation.id} style={styles.listRow}>
                    <strong>{invitation.recipient_email}</strong>
                    <span style={styles.muted}>
                      {invitation.used_at
                        ? "Utilizada"
                        : new Date(invitation.expires_at).getTime() < Date.now()
                          ? "Caducada"
                          : "Pendiente"}
                    </span>
                    <span style={styles.muted}>
                      Caduca: {formatDate(invitation.expires_at)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

function formatDate(value: string | null | undefined) {
  if (!value) return "No establecida";

  const date = new Date(value.replace(" ", "T") + (value.includes("Z") ? "" : ""));
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);

  return date.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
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
  loginCard: {
    width: "100%",
    maxWidth: "460px",
    padding: "38px",
    background: "#15151d",
    border: "1px solid #30303c",
    borderRadius: "20px",
    boxShadow: "0 20px 70px #0008",
  },
  dashboard: {
    minHeight: "100vh",
    padding: "28px",
    background: "#09090d",
    color: "#fff",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "16px",
    flexWrap: "wrap",
    maxWidth: "1450px",
    margin: "0 auto 30px",
  },
  logo: {
    fontSize: "30px",
    fontWeight: 800,
    letterSpacing: "-1.5px",
    marginBottom: "8px",
    color: "#fff",
  },
  tag: {
    color: "#c4b5fd",
    fontSize: "11px",
    fontWeight: 700,
    letterSpacing: "2px",
    marginBottom: "12px",
  },
  title: {
    color: "#fff",
    fontSize: "28px",
    fontWeight: 800,
    margin: "0 0 10px",
  },
  sectionTitle: {
    color: "#fff",
    fontSize: "20px",
    fontWeight: 800,
    margin: "0 0 12px",
  },
  subTitle: {
    color: "#fff",
    fontSize: "16px",
    fontWeight: 750,
    margin: "0 0 14px",
  },
  description: {
    color: "#a1a1aa",
    fontSize: "14px",
    lineHeight: 1.6,
    marginBottom: "20px",
  },
  muted: {
    color: "#a1a1aa",
    fontSize: "13px",
    lineHeight: 1.5,
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
  },
  inviteForm: {
    display: "flex",
    alignItems: "end",
    gap: "12px",
    flexWrap: "wrap",
  },
  field: {
    flex: "1 1 260px",
  },
  fieldSmall: {
    flex: "0 1 190px",
  },
  label: {
    display: "block",
    color: "#d4d4dc",
    fontSize: "13px",
    fontWeight: 600,
    marginBottom: "8px",
  },
  input: {
    width: "100%",
    height: "46px",
    padding: "0 13px",
    color: "#fff",
    background: "#09090d",
    border: "1px solid #353541",
    borderRadius: "10px",
    outline: "none",
    fontSize: "14px",
    boxSizing: "border-box",
  },
  button: {
    minHeight: "46px",
    padding: "0 18px",
    color: "#17121f",
    background: "#a78bfa",
    border: 0,
    borderRadius: "10px",
    fontSize: "13px",
    fontWeight: 800,
    cursor: "pointer",
  },
  secondaryButton: {
    minHeight: "42px",
    padding: "0 15px",
    color: "#e4e4e7",
    background: "#272733",
    border: "1px solid #414150",
    borderRadius: "10px",
    fontSize: "13px",
    fontWeight: 700,
    cursor: "pointer",
  },
  smallButton: {
    minHeight: "34px",
    padding: "0 12px",
    color: "#e4e4e7",
    background: "#272733",
    border: "1px solid #414150",
    borderRadius: "8px",
    fontSize: "12px",
    cursor: "pointer",
  },
  section: {
    maxWidth: "1450px",
    margin: "0 auto 24px",
    padding: "22px",
    background: "#15151d",
    border: "1px solid #30303c",
    borderRadius: "16px",
  },
  columns: {
    display: "grid",
    gridTemplateColumns: "minmax(280px, 0.85fr) minmax(320px, 1.5fr)",
    gap: "20px",
    maxWidth: "1450px",
    margin: "0 auto",
    alignItems: "start",
  },
  accountsSection: {
    minWidth: 0,
    padding: "22px",
    background: "#15151d",
    border: "1px solid #30303c",
    borderRadius: "16px",
  },
  detailSection: {
    minWidth: 0,
    padding: "22px",
    background: "#15151d",
    border: "1px solid #30303c",
    borderRadius: "16px",
  },
  sectionHeading: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "10px",
  },
  accountCard: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    width: "100%",
    padding: "15px",
    marginTop: "12px",
    color: "#fff",
    border: "1px solid #30303c",
    borderRadius: "11px",
    textAlign: "left",
    cursor: "pointer",
  },
  accountEmail: {
    display: "block",
    color: "#fff",
    fontSize: "14px",
    fontWeight: 750,
    overflowWrap: "anywhere",
    marginBottom: "7px",
  },
  accountMeta: {
    color: "#a1a1aa",
    fontSize: "12px",
    marginTop: "4px",
  },
  status: {
    fontSize: "11px",
    fontWeight: 800,
    letterSpacing: "1px",
    marginTop: "10px",
  },
  detailCard: {
    padding: "17px",
    marginTop: "14px",
    background: "#101016",
    border: "1px solid #30303c",
    borderRadius: "12px",
  },
  actionButtons: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
    marginTop: "18px",
  },
  listRow: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "11px 0",
    borderTop: "1px solid #30303c",
    fontSize: "13px",
    overflowWrap: "anywhere",
  },
  error: {
    maxWidth: "1450px",
    margin: "0 auto 16px",
    padding: "12px",
    color: "#fecaca",
    background: "#351c25",
    border: "1px solid #713344",
    borderRadius: "9px",
    fontSize: "13px",
  },
  notice: {
    maxWidth: "1450px",
    margin: "0 auto 16px",
    padding: "12px",
    color: "#bbf7d0",
    background: "#14291f",
    border: "1px solid #28543a",
    borderRadius: "9px",
    fontSize: "13px",
  },
    forgotLink: {
    color: "#c4b5fd",
    fontSize: "13px",
    textAlign: "right",
    textDecoration: "none",
    marginTop: "2px",
  },
};
