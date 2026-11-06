// Login: choose role (مدير / فني). Technicians pick their name, the manager
// enters the PIN. Full RTL Arabic.

import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

import { api, qk } from "@/src/api";
import type { Role } from "@/src/api";
import { Icon } from "@/src/components/icon";
import { Screen } from "@/src/components/screen";
import { makeStyles, rtlText, useTheme } from "@/src/theme";
import { useUser } from "@/src/user";

const useStyles = makeStyles((colors) => ({
  scroll: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 20 },
  logoWrap: { alignItems: "center", gap: 10 },
  logo: {
    width: 88,
    height: 88,
    borderRadius: 999,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-ExtraBold", fontSize: 28 },
  subtitle: { ...rtlText, color: colors.muted, fontFamily: "Almarai", fontSize: 14 },
  sectionLabel: { ...rtlText, color: colors.onSurfaceTertiary, fontFamily: "Almarai-Bold", fontSize: 14 },
  roleRow: { flexDirection: "row-reverse", gap: 8 },
  roleBtn: {
    flex: 1,
    height: 54,
    borderRadius: 14,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row-reverse",
    gap: 8,
  },
  roleBtnSelected: { backgroundColor: colors.brandPrimary },
  roleBtnText: { color: colors.onSurfaceTertiary, fontFamily: "Almarai-Bold", fontSize: 17 },
  roleBtnTextSelected: { color: colors.onBrandPrimary },
  namesGrid: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 10 },
  nameBtn: {
    flexGrow: 1,
    flexBasis: "45%",
    height: 58,
    borderRadius: 14,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  nameBtnSelected: { backgroundColor: colors.brandPrimary },
  nameBtnText: { color: colors.onSurface, fontFamily: "Almarai-Bold", fontSize: 18 },
  nameBtnTextSelected: { color: colors.onBrandPrimary },
  pinInput: {
    height: 64,
    borderRadius: 14,
    backgroundColor: colors.surfaceTertiary,
    color: colors.onSurface,
    fontFamily: "Almarai-ExtraBold",
    fontSize: 24,
    textAlign: "center",
  },
  error: { ...rtlText, color: colors.errorText, fontFamily: "Almarai-Bold", fontSize: 14, textAlign: "center" },
  submit: {
    height: 60,
    borderRadius: 999,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  submitDisabled: { opacity: 0.55 },
  submitText: { color: colors.onBrandPrimary, fontFamily: "Almarai-ExtraBold", fontSize: 20 },
}));

export default function Login() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { user, ready, signIn } = useUser();
  const [role, setRole] = useState<Role>("technician");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  const techQuery = useQuery({ queryKey: qk.technicians(), queryFn: api.technicians });
  const technicians = techQuery.data?.technicians ?? [];

  useEffect(() => {
    if (ready && user) router.replace("/home");
  }, [ready, user]);

  const loginMut = useMutation({
    mutationFn: () =>
      api.login({ role, name: role === "manager" ? "المدير" : name, pin: role === "manager" ? pin : undefined }),
    onSuccess: async (session) => {
      await signIn(session);
      router.replace("/home");
    },
    onError: (e: Error) => setError(e.message),
  });

  function submit() {
    setError("");
    if (role === "technician" && !name) {
      setError("اختر اسمك");
      return;
    }
    if (role === "manager" && !pin) {
      setError("أدخل الرمز السري");
      return;
    }
    loginMut.mutate();
  }

  if (!ready) return <Screen />;

  return (
    <Screen>
      <KeyboardAwareScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        bottomOffset={16}
      >
        <View style={styles.logoWrap}>
          <View style={styles.logo}>
            <Icon name="cube" size={42} color={colors.onBrandPrimary} />
          </View>
          <Text style={styles.title}>إدارة الصناديق</Text>
          <Text style={styles.subtitle}>متابعة مواد صناديق الشبكة</Text>
        </View>

        <Text style={styles.sectionLabel}>اختر نوع الحساب</Text>
        <View style={styles.roleRow}>
          <Pressable
            testID="role-technician-btn"
            style={[styles.roleBtn, role === "technician" && styles.roleBtnSelected]}
            onPress={() => {
              setRole("technician");
              setError("");
            }}
          >
            <Icon name="person" size={18} color={role === "technician" ? colors.onBrandPrimary : colors.onSurfaceTertiary} />
            <Text style={[styles.roleBtnText, role === "technician" && styles.roleBtnTextSelected]}>فني</Text>
          </Pressable>
          <Pressable
            testID="role-manager-btn"
            style={[styles.roleBtn, role === "manager" && styles.roleBtnSelected]}
            onPress={() => {
              setRole("manager");
              setError("");
            }}
          >
            <Icon name="lock-closed" size={18} color={role === "manager" ? colors.onBrandPrimary : colors.onSurfaceTertiary} />
            <Text style={[styles.roleBtnText, role === "manager" && styles.roleBtnTextSelected]}>مدير</Text>
          </Pressable>
        </View>

        {role === "technician" ? (
          <View style={{ gap: 10 }}>
            <Text style={styles.sectionLabel}>اختر اسمك</Text>
            <View style={styles.namesGrid}>
              {technicians.map((t, i) => (
                <Pressable
                  key={t}
                  testID={`tech-name-${i}`}
                  style={[styles.nameBtn, name === t && styles.nameBtnSelected]}
                  onPress={() => {
                    setName(t);
                    setError("");
                  }}
                >
                  <Text style={[styles.nameBtnText, name === t && styles.nameBtnTextSelected]}>{t}</Text>
                </Pressable>
              ))}
              {technicians.length === 0 ? (
                <Text style={styles.subtitle}>تعذر تحميل الأسماء، تحقق من الاتصال</Text>
              ) : null}
            </View>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={styles.sectionLabel}>الرمز السري</Text>
            <TextInput
              testID="manager-pin-input"
              style={styles.pinInput}
              value={pin}
              onChangeText={(t) => {
                setPin(t);
                setError("");
              }}
              secureTextEntry
              keyboardType="number-pad"
              maxLength={8}
              placeholder="••••"
              placeholderTextColor={colors.muted}
            />
          </View>
        )}

        {error ? <Text style={styles.error} testID="login-error">{error}</Text> : null}

        <Pressable
          testID="login-submit-button"
          style={[styles.submit, loginMut.isPending && styles.submitDisabled]}
          onPress={submit}
          disabled={loginMut.isPending}
        >
          {loginMut.isPending ? (
            <ActivityIndicator color={colors.onBrandPrimary} />
          ) : (
            <Text style={styles.submitText}>دخول</Text>
          )}
        </Pressable>
      </KeyboardAwareScrollView>
    </Screen>
  );
}
