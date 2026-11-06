// Box detail: ALL materials (zero qty shown in red "خلص - 0"), quick +/-
// buttons, manager-only manual edit. Anyone can view; any add / remove / edit
// needs the box code (box number twice) or the manager master code.

import { useRef, useState } from "react";
import { ActivityIndicator, FlatList, Platform, Pressable, Text, TextInput, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { api, ApiError, qk } from "@/src/api";
import type { MaterialItem } from "@/src/api";
import { Icon } from "@/src/components/icon";
import { MaterialRow } from "@/src/components/material-row";
import { Screen, AppHeader } from "@/src/components/screen";
import { Sheet } from "@/src/components/sheet";
import { useToast } from "@/src/components/toast";
import { makeStyles, rtlText, spacing, useTheme } from "@/src/theme";
import { codeCache, useUser } from "@/src/user";

const CODE_HINT = "الرمز هو رقم البوكس مرتين";
const WRONG_CODE = "الرمز خطأ";

const useStyles = makeStyles((colors) => ({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  lockBanner: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surfaceTertiary,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  lockBannerText: { flex: 1 },
  lockTitle: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-Bold", fontSize: 14 },
  lockHint: { ...rtlText, color: colors.onSurfaceTertiary, fontFamily: "Almarai", fontSize: 12, marginTop: 2 },
  totalChip: {
    backgroundColor: colors.surfaceTertiary,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: "center",
  },
  totalChipLabel: { ...rtlText, color: colors.muted, fontFamily: "Almarai", fontSize: 11 },
  totalChipValue: { color: colors.onSurface, fontFamily: "Almarai-ExtraBold", fontSize: 20 },
  sheetHint: { ...rtlText, color: colors.muted, fontFamily: "Almarai", fontSize: 13, marginBottom: 12 },
  bigInput: {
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

export default function BoxDetail() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = params.id ?? "";
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, ready } = useUser();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [editing, setEditing] = useState<MaterialItem | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editError, setEditError] = useState("");

  // Code unlock: entered once per box per session (cleared on logout).
  const [unlockCode, setUnlockCode] = useState(() => codeCache.get(id) ?? "");
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [codeError, setCodeError] = useState("");
  const pendingAction = useRef<((code: string) => void) | null>(null);

  const isManager = user?.role === "manager";

  const detailQuery = useQuery({
    queryKey: qk.box(id, ""),
    queryFn: () => api.box(id, user!.role, user!.name, ""),
    enabled: !!user,
    retry: false,
  });

  function lock() {
    codeCache.delete(id);
    setUnlockCode("");
  }

  // Run `action` with a valid code, asking for it first if the box is locked.
  function withCode(action: (code: string) => void) {
    if (unlockCode) {
      action(unlockCode);
      return;
    }
    pendingAction.current = action;
    setCodeInput("");
    setCodeError("");
    setCodeOpen(true);
  }

  const verifyMut = useMutation({
    mutationFn: (code: string) => api.verifyCode(id, code),
    onSuccess: (_res, code) => {
      codeCache.set(id, code);
      setUnlockCode(code);
      setCodeOpen(false);
      const action = pendingAction.current;
      pendingAction.current = null;
      // iOS can't present a new Modal while the code sheet is still dismissing.
      setTimeout(() => action?.(code), Platform.OS === "ios" ? 450 : 0);
    },
    onError: (e: Error) => setCodeError(e instanceof ApiError && e.status === 403 ? WRONG_CODE : e.message),
  });

  const qtyMut = useMutation({
    mutationFn: (vars: { material: string; action: "inc" | "dec" | "set"; value: number; code: string }) =>
      api.changeQty(id, { ...vars, user: user!.name, role: user!.role }),
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["box", id] });
      queryClient.invalidateQueries({ queryKey: ["boxes"] });
      if (!res.changed && vars.action === "dec") toast.show("الكمية صفر بالفعل", "info");
      if (res.changed && vars.action === "set") toast.show("تم تحديث الكمية", "success");
    },
    onError: (e: Error, vars) => {
      const wrong = e instanceof ApiError && e.status === 403;
      if (wrong) lock();
      if (vars.action !== "set") toast.show(wrong ? WRONG_CODE : e.message, "error");
    },
  });

  function inc(material: MaterialItem) {
    Haptics.selectionAsync().catch(() => {});
    withCode((code) => qtyMut.mutate({ material: material.name, action: "inc", value: 1, code }));
  }

  function dec(material: MaterialItem) {
    Haptics.selectionAsync().catch(() => {});
    withCode((code) => qtyMut.mutate({ material: material.name, action: "dec", value: 1, code }));
  }

  function openEdit(material: MaterialItem) {
    withCode(() => {
      setEditing(material);
      setEditValue(String(material.qty));
      setEditError("");
    });
  }

  function saveEdit() {
    const value = parseInt(editValue, 10);
    if (!/^\d+$/.test(editValue.trim()) || Number.isNaN(value) || value < 0) {
      setEditError("أدخل رقماً صحيحاً");
      return;
    }
    setEditError("");
    qtyMut.mutate(
      { material: editing!.name, action: "set", value, code: unlockCode },
      {
        onSuccess: () => setEditing(null),
        onError: (e: Error) => setEditError(e instanceof ApiError && e.status === 403 ? WRONG_CODE : e.message),
      },
    );
  }

  if (!ready) return null;
  if (!user) return <Redirect href="/" />;

  const detail = detailQuery.data;

  return (
    <Screen>
      <AppHeader
        title={detail?.name ?? "الصندوق"}
        subtitle={detail ? `الرمز: ${detail.code}` : undefined}
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/home"))}
        right={
          detail ? (
            <View style={styles.totalChip} testID="box-detail-total">
              <Text style={styles.totalChipLabel}>الإجمالي</Text>
              <Text style={styles.totalChipValue}>{detail.total}</Text>
            </View>
          ) : undefined
        }
      />

      {detail ? (
        <FlatList
          data={detail.materials}
          keyExtractor={(m) => m.name}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: insets.bottom + spacing.xl }}
          ListHeaderComponent={
            <View style={styles.lockBanner} testID="box-lock-banner">
              <Icon
                name={unlockCode ? "lock-open" : "lock-closed"}
                size={20}
                color={unlockCode ? colors.successText : colors.onSurfaceTertiary}
              />
              <View style={styles.lockBannerText}>
                <Text style={styles.lockTitle} testID="box-lock-status">
                  {unlockCode ? "مفتوح للتعديل" : "للعرض فقط — أدخل الرمز للتعديل"}
                </Text>
                <Text style={styles.lockHint} testID="box-code-hint">{CODE_HINT}</Text>
              </View>
            </View>
          }
          renderItem={({ item, index }) => (
            <MaterialRow
              index={index}
              material={item}
              busy={qtyMut.isPending}
              canEdit={!!isManager}
              onInc={() => inc(item)}
              onDec={() => dec(item)}
              onEdit={() => openEdit(item)}
            />
          )}
        />
      ) : (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brandSecondary} />
        </View>
      )}

      <Sheet
        visible={codeOpen}
        onClose={() => {
          pendingAction.current = null;
          setCodeOpen(false);
        }}
        title={`رمز ${detail?.name ?? "الصندوق"}`}
      >
        <Text style={styles.sheetHint} testID="code-sheet-hint">{CODE_HINT}</Text>
        <TextInput
          testID="box-code-input"
          style={styles.bigInput}
          value={codeInput}
          onChangeText={(t) => {
            setCodeInput(t);
            setCodeError("");
          }}
          secureTextEntry
          keyboardType="number-pad"
          maxLength={12}
          autoFocus
          placeholder="••••"
          placeholderTextColor={colors.muted}
          onSubmitEditing={() => codeInput && verifyMut.mutate(codeInput.trim())}
        />
        {codeError ? <Text style={styles.error} testID="box-code-error">{codeError}</Text> : null}
        <Pressable
          testID="box-code-submit-button"
          style={styles.primaryBtn}
          onPress={() => (codeInput ? verifyMut.mutate(codeInput.trim()) : setCodeError(WRONG_CODE))}
          disabled={verifyMut.isPending}
        >
          {verifyMut.isPending ? (
            <ActivityIndicator color={colors.onBrandPrimary} />
          ) : (
            <Text style={styles.primaryBtnText}>تأكيد</Text>
          )}
        </Pressable>
      </Sheet>

      <Sheet visible={!!editing} onClose={() => setEditing(null)} title={`تعديل كمية ${editing?.name ?? ""}`}>
        <Text style={styles.sheetHint}>الكمية الحالية: {editing?.qty ?? 0}</Text>
        <TextInput
          testID="qty-edit-input"
          style={styles.bigInput}
          value={editValue}
          onChangeText={setEditValue}
          keyboardType="number-pad"
          maxLength={6}
          autoFocus
          selectTextOnFocus
        />
        {editError ? <Text style={styles.error} testID="qty-edit-error">{editError}</Text> : null}
        <Pressable testID="qty-edit-save-button" style={styles.primaryBtn} onPress={saveEdit} disabled={qtyMut.isPending}>
          <Text style={styles.primaryBtnText}>حفظ</Text>
        </Pressable>
      </Sheet>
    </Screen>
  );
}
