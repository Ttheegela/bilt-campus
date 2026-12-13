// Sign in the way Bilt does: phone number and a one-time code, or email and password. A student who joined on this
// device "saves" their login here; on another device the same number or email brings back the same profile.
// Prototype: no text message is sent, so the code is shown on screen.
import { router } from "expo-router";
import { Mail, Phone, X } from "lucide-react-native";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, type TextInputProps, type TextStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, CircleButton, Icon } from "@/components/ui";
import { ApiError, invalidate, post, useApi } from "@/lib/api";
import { colors, radius, space, type } from "@/lib/theme";

interface AuthMe {
  student: boolean;
  account?: { login: string; phone: boolean; email: boolean; admin: boolean };
}
type Result = { signedIn: boolean; student: boolean; admin: boolean };

function Field(props: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={type.label}>{props.label}</Text>
      <TextInput
        placeholderTextColor={colors.textFaint}
        {...props}
        style={{ minHeight: 52, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.stroke, paddingHorizontal: space.lg, fontSize: 17, color: colors.text, backgroundColor: colors.bg, outlineStyle: "none" } as unknown as TextStyle}
      />
    </View>
  );
}

export default function SignIn() {
  const insets = useSafeAreaInsets();
  const me = useApi<AuthMe>("/api/auth/me");
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState<string>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const saving = me.data?.student && !me.data.account; // joined on this device, no login yet

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const done = (r: Result) => {
    invalidate(); // another student's cached screens must not show
    router.replace(r.admin && !r.student ? "/admin" : "/");
  };

  const sendCode = () => run(async () => setDemoCode((await post<{ demoCode: string }>("/api/auth/phone/start", { phone })).demoCode));
  const verify = () => run(async () => done(await post<Result>("/api/auth/phone/verify", { phone, code })));
  const emailIn = (path: "signin" | "signup") => run(async () => done(await post<Result>(`/api/auth/email/${path}`, { email, password })));
  const signOut = () => run(async () => {
    await post("/api/auth/signout", {});
    invalidate();
    router.replace("/");
  });

  const tab = (m: "phone" | "email", label: string, icon: typeof Phone) => (
    <Pressable
      onPress={() => { setMode(m); setError(undefined); }}
      accessibilityRole="tab"
      accessibilityState={{ selected: mode === m }}
      style={{ flex: 1, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", height: 40, borderRadius: radius.pill, backgroundColor: mode === m ? colors.bg : "transparent" }}
    >
      <Icon as={icon} size={16} color={mode === m ? colors.text : colors.textDim} />
      <Text style={[type.label, { fontSize: 14, color: mode === m ? colors.text : colors.textDim }]}>{label}</Text>
    </Pressable>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: space.page, paddingBottom: 48, gap: space.lg, maxWidth: 480, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "flex-end" }}>
          <CircleButton icon={X} label="Close" onPress={close} />
        </View>

        {me.data?.account ? (
          <View style={{ gap: space.lg }}>
            <Text style={type.headline}>You're signed in</Text>
            <Text style={type.dim}>{me.data.account.login}</Text>
            {me.data.account.admin ? <Button label="Open the admin dashboard" onPress={() => router.replace("/admin")} /> : null}
            <Button label="Sign out" variant="secondary" loading={busy} onPress={signOut} />
          </View>
        ) : (
          <>
            <View style={{ gap: space.sm }}>
              <Text style={type.headline}>{saving ? "Save your login" : "Sign in to Bilt Campus"}</Text>
              <Text style={type.dim}>
                {saving
                  ? "Add your phone number or email so you can sign in on any device. Everything you've done here stays."
                  : "Use the phone number or email you saved. New here? Join as a student first."}
              </Text>
            </View>

            <View style={{ flexDirection: "row", padding: 4, borderRadius: radius.pill, backgroundColor: colors.surfaceHigh }} accessibilityRole="tablist">
              {tab("phone", "Phone", Phone)}
              {tab("email", "Email", Mail)}
            </View>

            {mode === "phone" ? (
              <View style={{ gap: space.md }}>
                <Field label="Mobile number" value={phone} onChangeText={(v) => { setPhone(v); setDemoCode(undefined); }} placeholder="(212) 555-0101" keyboardType="phone-pad" autoComplete="tel" />
                {demoCode ? (
                  <>
                    <View style={{ padding: space.md, borderRadius: radius.sm, backgroundColor: colors.greenBg }}>
                      <Text style={[type.small, { color: colors.text }]}>Demo: the code is shown here instead of a text message. Your code is {demoCode}.</Text>
                    </View>
                    <Field label="6-digit code" value={code} onChangeText={setCode} placeholder="123456" keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} onSubmitEditing={verify} />
                    <Button label={saving ? "Save and sign in" : "Sign in"} loading={busy} disabled={code.replace(/\D/g, "").length !== 6} onPress={verify} />
                    <Button label="Send a new code" variant="ghost" size="sm" disabled={busy} onPress={sendCode} />
                  </>
                ) : (
                  <Button label="Send code" loading={busy} disabled={phone.replace(/\D/g, "").length < 10} onPress={sendCode} />
                )}
              </View>
            ) : (
              <View style={{ gap: space.md }}>
                <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@school.edu" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
                <Field label="Password" value={password} onChangeText={setPassword} placeholder="10 characters or more" secureTextEntry autoComplete={saving ? "new-password" : "current-password"} onSubmitEditing={() => emailIn(saving ? "signup" : "signin")} />
                <Button label={saving ? "Save as my login" : "Sign in"} loading={busy} disabled={!email || password.length < 10} onPress={() => emailIn(saving ? "signup" : "signin")} />
                {/* This browser may already have a student, but the person may have a login (or be staff): let them sign in. */}
                {saving ? <Button label="I already have a login: sign in" variant="ghost" size="sm" disabled={busy || !email || password.length < 10} onPress={() => emailIn("signin")} /> : null}
              </View>
            )}

            {error ? <Text style={[type.small, { color: colors.red }]}>{error}</Text> : null}
            {!me.data?.student ? (
              <Button label="Join as a student" variant="secondary" onPress={() => router.replace("/onboarding")} />
            ) : null}
            <Text style={[type.small, { fontSize: 12 }]}>
              Prototype: phone sign-in takes only fictional demo numbers, 555-0100 to 555-0199 (demo students are (212) 555-0101 to 555-0110). Use email and password for a real login.
            </Text>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
