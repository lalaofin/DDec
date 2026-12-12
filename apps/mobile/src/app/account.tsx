import { useState } from "react";
import { Text, TextInput } from "react-native";
import { router } from "expo-router";
import { loginInput, registerInput, type SessionResponse } from "@ddec/shared";
import { api, ApiRequestError, tokenStore } from "@/lib/api";
import { usePrefs } from "@/lib/prefs";
import { Button, H1, Notice, P, Screen, s } from "@/components/ui";

type Mode = "signin" | "register" | "recover";

export default function Account() {
  const { setUser, update, prefs } = usePrefs();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === "recover") {
        const r = await api<{ message: string }>("/v1/auth/recovery/request", { method: "POST", body: JSON.stringify({ email }) });
        setInfo(`${r.message} Open the link on the web app to choose a new password.`);
        return;
      }
      const parsed = (mode === "signin" ? loginInput : registerInput).safeParse({ email, password });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? "Please check your details.");
        return;
      }
      const res = await api<SessionResponse>(`/v1/auth/${mode === "signin" ? "login" : "register"}`, {
        method: "POST",
        body: JSON.stringify({ ...parsed.data, client: "native" }),
      });
      if (res.token) await tokenStore.set(res.token);
      setUser(res.user);
      if (!prefs.onboarded) update({ onboarded: true });
      router.back();
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "signin" ? "Sign in" : mode === "register" ? "Create an account" : "Recover your account";
  return (
    <Screen>
      <H1>{title}</H1>
      <P muted>
        Only needed to send reports and sync preferences. We store your email, a password hash, region and language. Reports are kept
        separate from your account. Your session is kept in the phone&apos;s secure storage.
      </P>
      {error && <Notice tone="error">{error}</Notice>}
      {info && <Notice>{info}</Notice>}
      <Text style={s.label} nativeID="emailLabel">
        Email
      </Text>
      <TextInput
        accessibilityLabel="Email"
        accessibilityLabelledBy="emailLabel"
        style={s.input}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        value={email}
        onChangeText={setEmail}
      />
      {mode !== "recover" && (
        <>
          <Text style={s.label} nativeID="pwLabel">
            Password{mode === "register" ? " (at least 12 characters)" : ""}
          </Text>
          <TextInput
            accessibilityLabel="Password"
            accessibilityLabelledBy="pwLabel"
            style={s.input}
            secureTextEntry
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            textContentType={mode === "signin" ? "password" : "newPassword"}
            value={password}
            onChangeText={setPassword}
          />
        </>
      )}
      <Button label={title} onPress={submit} disabled={busy} />
      {mode !== "signin" && <Button variant="secondary" label="I have an account" onPress={() => setMode("signin")} />}
      {mode !== "register" && <Button variant="secondary" label="Create an account" onPress={() => setMode("register")} />}
      {mode !== "recover" && <Button variant="secondary" label="Forgot password" onPress={() => setMode("recover")} />}
    </Screen>
  );
}
