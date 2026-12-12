"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { loginInput, passwordSchema, registerInput, type SessionResponse } from "@ddec/shared";
import { api, ApiRequestError } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";

type Mode = "signin" | "register" | "recover" | "reset";

function AccountForm() {
  const params = useSearchParams();
  const token = params.get("token");
  const [mode, setMode] = useState<Mode>(token ? "reset" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { setUser, update, prefs } = usePrefs();
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === "signin" || mode === "register") {
        const schema = mode === "signin" ? loginInput : registerInput;
        const parsed = schema.safeParse({ email, password });
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? "Please check your details.");
          return;
        }
        const res = await api<SessionResponse>(`/v1/auth/${mode === "signin" ? "login" : "register"}`, {
          method: "POST",
          body: JSON.stringify({ ...parsed.data, client: "web" }),
        });
        setUser(res.user);
        if (!prefs.onboarded) update({ onboarded: true });
        router.push("/");
      } else if (mode === "recover") {
        const res = await api<{ message: string }>("/v1/auth/recovery/request", { method: "POST", body: JSON.stringify({ email }) });
        setInfo(res.message);
      } else if (mode === "reset") {
        const p = passwordSchema.safeParse(password);
        if (!p.success) {
          setError(p.error.issues[0]?.message ?? "Invalid password.");
          return;
        }
        await api("/v1/auth/recovery/confirm", { method: "POST", body: JSON.stringify({ token, newPassword: password }) });
        setInfo("Your password was changed. All your sessions were signed out. You can sign in now.");
        setMode("signin");
      }
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Mode, string> = {
    signin: "Sign in",
    register: "Create an account",
    recover: "Recover your account",
    reset: "Choose a new password",
  };

  return (
    <>
      <h1>{titles[mode]}</h1>
      <p className="small muted">
        An account is only needed to send reports and to sync your preferences. We store your email, a password hash, your
        region and language. Reports are stored separately from your account.
      </p>
      {error && (
        <p role="alert" className="notice notice-error">
          {error}
        </p>
      )}
      {info && (
        <p role="status" className="notice">
          {info}
        </p>
      )}
      <form onSubmit={submit} noValidate>
        {mode !== "reset" && (
          <>
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </>
        )}
        {mode !== "recover" && (
          <>
            <label htmlFor="password">
              {mode === "reset" ? "New password" : "Password"}
              {mode !== "signin" && <span className="hint">At least 12 characters.</span>}
            </label>
            <input
              id="password"
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </>
        )}
        <p>
          <button type="submit" disabled={busy}>
            {titles[mode]}
          </button>
        </p>
      </form>
      <p style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
        {mode !== "signin" && (
          <button type="button" className="secondary" onClick={() => setMode("signin")}>
            I have an account
          </button>
        )}
        {mode !== "register" && (
          <button type="button" className="secondary" onClick={() => setMode("register")}>
            Create an account
          </button>
        )}
        {mode !== "recover" && (
          <button type="button" className="secondary" onClick={() => setMode("recover")}>
            Forgot password
          </button>
        )}
      </p>
    </>
  );
}

export default function AccountPage() {
  return (
    <Suspense>
      <AccountForm />
    </Suspense>
  );
}
