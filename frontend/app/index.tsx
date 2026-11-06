// Login: choose role (مدير / فني). Technicians pick a box and go straight to
// its materials page; the manager enters the PIN. Full RTL Arabic.

import { useEffect, useRef, useState } from "react";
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
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  // Set while a technician box tap is navigating, so the auto-redirect to
  // /home below doesn't override the jump to the box page.
  const openingBox = useRef(false);

  const boxesQuery = useQuery({
    queryKey: qk.boxes("technician", ""),
    queryFn: () => api.boxes("technician", ""),
  });
  const boxes = boxesQuery.data ?? [];

  useEffect(() => {
    if (ready && user && !openingBox.current) router.replace("/home");
  }, [ready, user]);

  const loginMut = useMutation({
    mutationFn: () => api.login({ role: "manager", name: "المدير", pin }),
    onSuccess: async (session) => {
      await signIn(session);
      router.replace("/home");
    },
    onError: (e: Error) => setError(e.message),
  });

  const boxMut = useMutation({
    mutationFn: (_boxId: string) => api.login({ role: "technician", name: "" }),
    onMutate: () => {
      openingBox.current = true;
    },
    onSuccess: async (session, boxId) => {
      await signIn(session);
      router.replace(`/box/${boxId}`);
    },
    onError: (e: Error) => {
      openingBox.current = false;
      setError(e.message);
    },
  });

  function submit() {
    setError("");
    if (!pin) {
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
            <Text style={styles.sectionLabel}>اختر الصندوق</Text>
            <View style={styles.namesGrid}>
              {boxes.map((b) => (
                <Pressable
                  key={b.id}
                  testID={`login-box-${b.name.toLowerCase()}`}
                  style={({ pressed }) => [
                    styles.nameBtn,
                    { borderWidth: 2, borderColor: b.color },
                    pressed && styles.nameBtnSelected,
                  ]}
                  onPress={() => {
                    setError("");
                    boxMut.mutate(b.id);
                  }}
                  disabled={boxMut.isPending}
                >
                  <Text style={styles.nameBtnText}>{b.name}</Text>
                </Pressable>
              ))}
              {boxesQuery.isLoading ? <ActivityIndicator color={colors.brandSecondary} /> : null}
              {!boxesQuery.isLoading && boxes.length === 0 ? (
                <Text style={styles.subtitle}>تعذر تحميل الصناديق، تحقق من الاتصال</Text>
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

        {role === "manager" ? (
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
        ) : null}
      </KeyboardAwareScrollView>
    </Screen>
  );
}
