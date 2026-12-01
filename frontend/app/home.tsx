// Main screen: grid of box cards (role-filtered). Manager gets a toolbar
// (search / history / manage). Pull-to-refresh, loading and empty states.

import { useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, ApiError, qk } from "@/src/api";
import { BoxCard } from "@/src/components/box-card";
import { Icon } from "@/src/components/icon";
import { Screen } from "@/src/components/screen";
import { Sheet } from "@/src/components/sheet";
import { useToast } from "@/src/components/toast";
import { makeStyles, rtlText, spacing, useTheme } from "@/src/theme";
import { useUser } from "@/src/user";

const useStyles = makeStyles((colors) => ({
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: spacing.md,
  },
  headerRow: { flexDirection: "row-reverse", alignItems: "center", gap: spacing.md },
  titleBlock: { flex: 1 },
  title: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-ExtraBold", fontSize: 26 },
  subtitle: { ...rtlText, color: colors.muted, fontFamily: "Almarai", fontSize: 13, marginTop: 2 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  toolbarScroll: { flexGrow: 0 },
  toolbar: { flexDirection: "row-reverse", gap: spacing.sm, flexGrow: 1 },
  toolBtn: {
    flexShrink: 0,
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    borderRadius: 999,
    paddingHorizontal: 16,
    backgroundColor: colors.surfaceTertiary,
  },
  toolBtnText: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-Bold", fontSize: 14 },
  grid: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl },
  gridRow: { gap: spacing.lg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md },
  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 999,
    backgroundColor: colors.surfaceTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: { ...rtlText, color: colors.muted, fontFamily: "Almarai-Bold", fontSize: 15 },
  managerBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 6,
    height: 44,
    borderRadius: 999,
    paddingHorizontal: 14,
    backgroundColor: colors.surfaceTertiary,
  },
  managerBtnText: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-Bold", fontSize: 13 },
  badge: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: colors.brandPrimary,
  },
  badgeText: { ...rtlText, color: colors.onBrandPrimary, fontFamily: "Almarai-Bold", fontSize: 12 },
  badgeRow: { flexDirection: "row-reverse", alignItems: "center", gap: 10, marginTop: 6 },
  smallLink: { flexDirection: "row-reverse", alignItems: "center", gap: 4, paddingVertical: 4 },
  smallLinkText: { ...rtlText, color: colors.onSurfaceTertiary, fontFamily: "Almarai-Bold", fontSize: 12 },
  sheetHint: { ...rtlText, color: colors.muted, fontFamily: "Almarai", fontSize: 13, marginBottom: 12 },
  codeInput: {
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.surfaceTertiary,
    color: colors.onSurface,
    fontFamily: "Almarai-ExtraBold",
    fontSize: 22,
    textAlign: "center",
    marginBottom: 12,
  },
  error: { ...rtlText, color: colors.errorText, fontFamily: "Almarai-Bold", fontSize: 14, marginBottom: 10, textAlign: "center" },
  primaryBtn: {
    height: 56,
    borderRadius: 999,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: colors.onBrandPrimary, fontFamily: "Almarai-ExtraBold", fontSize: 18 },
}));

function ToolBtn({ testID, icon, label, onPress }: { testID: string; icon: string; label: string; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable testID={testID} style={styles.toolBtn} onPress={onPress}>
      <Icon name={icon} size={17} color={colors.onSurface} />
      <Text style={styles.toolBtnText}>{label}</Text>
    </Pressable>
  );
}

export default function Home() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, ready, signOut, masterCode, enterManagerMode, exitManagerMode } = useUser();
  const [masterOpen, setMasterOpen] = useState(false);
  // RTL toolbar: start scrolled to the right edge so "احسب" is fully visible.
  const toolbarRef = useRef<ScrollView>(null);
  const [masterInput, setMasterInput] = useState("");
  const [masterError, setMasterError] = useState("");
  const [changeOpen, setChangeOpen] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [changeError, setChangeError] = useState("");
  const toast = useToast();

  // Optional, only inside Manager Mode: the current code is already known.
  const changeMut = useMutation({
    mutationFn: (next: string) => api.changeMasterCode(masterCode ?? "", next),
    onSuccess: (_res, next) => {
      enterManagerMode(next);
      setChangeOpen(false);
      setNewCode("");
      toast.show("تم تغيير رمز المدير", "success");
    },
    onError: (e: Error) => setChangeError(e.message),
  });

  function submitChange() {
    const next = newCode.trim();
    if (!/^\d{4,8}$/.test(next)) {
      setChangeError("الرمز يجب أن يكون من 4 إلى 8 أرقام");
      return;
    }
    changeMut.mutate(next);
  }

  const masterMut = useMutation({
    mutationFn: (code: string) => api.verifyMaster(code),
    onSuccess: (_res, code) => {
      enterManagerMode(code);
      setMasterOpen(false);
      setMasterInput("");
    },
    onError: (e: Error) => setMasterError(e instanceof ApiError && e.status === 403 ? "الرمز خطأ" : e.message),
  });

  function submitMaster() {
    if (!masterInput.trim()) {
      setMasterError("الرمز خطأ");
      return;
    }
    masterMut.mutate(masterInput.trim());
  }

  const boxesQuery = useQuery({
    queryKey: qk.boxes(user?.role ?? "technician", user?.name ?? ""),
    queryFn: () => api.boxes(user!.role, user!.name),
    enabled: !!user,
  });

  if (!ready) return null;
  if (!user) return <Redirect href="/" />;

  const isManager = user.role === "manager";
  const boxes = boxesQuery.data ?? [];

  async function logout() {
    await signOut();
    router.replace("/");
  }

  return (
    <Screen>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.headerRow}>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>الصناديق</Text>
            <Text style={styles.subtitle}>{isManager ? "إدارة كاملة لكل الصناديق" : "اختر الصندوق"}</Text>
            {masterCode ? (
              <View style={styles.badgeRow}>
                <View style={styles.badge} testID="manager-mode-badge">
                  <Icon name="shield-checkmark" size={13} color={colors.onBrandPrimary} />
                  <Text style={styles.badgeText}>وضع المدير</Text>
                </View>
                <Pressable
                  testID="change-master-code-button"
                  style={styles.smallLink}
                  hitSlop={8}
                  onPress={() => {
                    setNewCode("");
                    setChangeError("");
                    setChangeOpen(true);
                  }}
                >
                  <Icon name="key" size={12} color={colors.onSurfaceTertiary} />
                  <Text style={styles.smallLinkText}>تغيير رمز المدير</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
          {masterCode ? (
            <Pressable testID="exit-manager-button" style={styles.managerBtn} onPress={exitManagerMode}>
              <Icon name="lock-closed" size={16} color={colors.errorText} />
              <Text style={styles.managerBtnText}>خروج المدير</Text>
            </Pressable>
          ) : (
            <Pressable
              testID="enter-manager-button"
              style={styles.managerBtn}
              onPress={() => {
                setMasterInput("");
                setMasterError("");
                setMasterOpen(true);
              }}
            >
              <Icon name="lock-closed" size={16} color={colors.onSurface} />
              <Text style={styles.managerBtnText}>دخول المدير</Text>
            </Pressable>
          )}
          <Pressable testID="logout-button" accessibilityLabel="تسجيل خروج" style={styles.iconBtn} onPress={logout}>
            <Icon name="log-out" size={22} color={colors.errorText} />
          </Pressable>
        </View>
        <ScrollView
          ref={toolbarRef}
          horizontal
          onContentSizeChange={() => toolbarRef.current?.scrollToEnd({ animated: false })}
          showsHorizontalScrollIndicator={false}
          style={styles.toolbarScroll}
          contentContainerStyle={styles.toolbar}
        >
          <ToolBtn testID="home-calc-button" icon="calculator" label="احسب" onPress={() => router.push("/calc")} />
          {isManager ? (
            <>
              <ToolBtn testID="home-search-button" icon="search" label="بحث" onPress={() => router.push("/search")} />
              <ToolBtn testID="home-history-button" icon="document-text" label="السجل" onPress={() => router.push("/history")} />
              <ToolBtn testID="home-manage-button" icon="settings" label="الإدارة" onPress={() => router.push("/manage")} />
            </>
          ) : null}
        </ScrollView>
      </View>

      {boxesQuery.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brandSecondary} />
        </View>
      ) : boxes.length === 0 ? (
        <View style={styles.center}>
          <View style={styles.emptyIcon}>
            <Icon name="albums" size={30} color={colors.onSurfaceTertiary} />
          </View>
          <Text style={styles.emptyText} testID="boxes-empty-state">
            لا توجد صناديق مخصصة لك
          </Text>
        </View>
      ) : (
        <FlatList
          data={boxes}
          numColumns={2}
          keyExtractor={(b) => b.id}
          showsVerticalScrollIndicator={false}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + spacing.xl }]}
          refreshControl={
            <RefreshControl
              refreshing={boxesQuery.isRefetching}
              onRefresh={() => boxesQuery.refetch()}
              tintColor={colors.muted}
            />
          }
          renderItem={({ item }) => <BoxCard box={item} onPress={() => router.push(`/box/${item.id}`)} />}
        />
      )}

      <Sheet visible={masterOpen} onClose={() => setMasterOpen(false)} title="دخول المدير">
        <Text style={styles.sheetHint}>أدخل الرمز الرئيسي للمدير لفتح التعديل في كل الصناديق</Text>
        <TextInput
          testID="master-mode-input"
          style={styles.codeInput}
          value={masterInput}
          onChangeText={(t) => {
            setMasterInput(t);
            setMasterError("");
          }}
          secureTextEntry
          keyboardType="number-pad"
          maxLength={8}
          autoFocus
          placeholder="••••"
          placeholderTextColor={colors.muted}
          onSubmitEditing={submitMaster}
        />
        {masterError ? <Text style={styles.error} testID="master-mode-error">{masterError}</Text> : null}
        <Pressable testID="master-mode-submit-button" style={styles.primaryBtn} onPress={submitMaster} disabled={masterMut.isPending}>
          {masterMut.isPending ? (
            <ActivityIndicator color={colors.onBrandPrimary} />
          ) : (
            <Text style={styles.primaryBtnText}>دخول</Text>
          )}
        </Pressable>
      </Sheet>

      <Sheet visible={changeOpen} onClose={() => setChangeOpen(false)} title="تغيير رمز المدير">
        <Text style={styles.sheetHint}>أدخل الرمز الجديد (4 إلى 8 أرقام)</Text>
        <TextInput
          testID="new-master-code-input"
          style={styles.codeInput}
          value={newCode}
          onChangeText={(t) => {
            setNewCode(t);
            setChangeError("");
          }}
          keyboardType="number-pad"
          maxLength={8}
          autoFocus
          onSubmitEditing={submitChange}
        />
        {changeError ? <Text style={styles.error} testID="change-master-error">{changeError}</Text> : null}
        <Pressable testID="change-master-save-button" style={styles.primaryBtn} onPress={submitChange} disabled={changeMut.isPending}>
          {changeMut.isPending ? (
            <ActivityIndicator color={colors.onBrandPrimary} />
          ) : (
            <Text style={styles.primaryBtnText}>حفظ</Text>
          )}
        </Pressable>
      </Sheet>
    </Screen>
  );
}
