// Box detail: ALL materials (zero qty shown in red "خلص - 0"), quick +/-
// buttons, manager-only manual edit. Technicians must enter the box code.

import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from "react-native";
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

const useStyles = makeStyles((colors) => ({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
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

  const [codeInput, setCodeInput] = useState("");
  const [code, setCode] = useState(() => codeCache.get(id) ?? "");
  const [pinError, setPinError] = useState(false);
  const [editing, setEditing] = useState<MaterialItem | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editError, setEditError] = useState("");

  const isManager = user?.role === "manager";

  const detailQuery = useQuery({
    queryKey: qk.box(id, code),
    queryFn: () => api.box(id, user!.role, user!.name, code),
    enabled: !!user && (isManager || code.length > 0),
    retry: false,
  });

  // Technician entered a wrong code -> reopen the gate with an error.
  useEffect(() => {
    const err = detailQuery.error;
    if (err instanceof ApiError && err.status === 403 && code) {
      codeCache.delete(id);
      setCode("");
      setCodeInput("");
      setPinError(true);
    }
  }, [detailQuery.error, code, id]);

  // Correct code -> remember it for this session.
  useEffect(() => {
    if (detailQuery.data && code) codeCache.set(id, code);
  }, [detailQuery.data, code, id]);

  const qtyMut = useMutation({
    mutationFn: (vars: { material: string; action: "inc" | "dec" | "set"; value: number }) =>
      api.changeQty(id, { ...vars, user: user!.name, role: user!.role }),
    onSuccess: (res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["box", id] });
      queryClient.invalidateQueries({ queryKey: ["boxes"] });
      if (!res.changed && vars.action === "dec") toast.show("الكمية صفر بالفعل", "info");
      if (res.changed && vars.action === "set") toast.show("تم تحديث الكمية", "success");
    },
    onError: (e: Error, vars) => {
      if (vars.action !== "set") toast.show(e.message, "error");
    },
  });

  function inc(material: MaterialItem) {
    Haptics.selectionAsync().catch(() => {});
    qtyMut.mutate({ material: material.name, action: "inc", value: 1 });
  }

  function dec(material: MaterialItem) {
    Haptics.selectionAsync().catch(() => {});
    qtyMut.mutate({ material: material.name, action: "dec", value: 1 });
  }

  function saveEdit() {
    const value = parseInt(editValue, 10);
    if (!/^\d+$/.test(editValue.trim()) || Number.isNaN(value) || value < 0) {
      setEditError("أدخل رقماً صحيحاً");
      return;
    }
    setEditError("");
    qtyMut.mutate(
      { material: editing!.name, action: "set", value },
      {
        onSuccess: () => setEditing(null),
        onError: (e: Error) => setEditError(e.message),
      },
    );
  }

  if (!ready) return null;
  if (!user) return <Redirect href="/" />;

  const detail = detailQuery.data;
  const needPin = !isManager && code.length === 0;

  return (
    <Screen>
      <AppHeader
        title={detail?.name ?? "الصندوق"}
        subtitle={detail ? `الرمز: ${detail.code}` : undefined}
        onBack={() => router.back()}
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
          renderItem={({ item, index }) => (
            <MaterialRow
              index={index}
              material={item}
              busy={qtyMut.isPending}
              canEdit={!!isManager}
              onInc={() => inc(item)}
              onDec={() => dec(item)}
              onEdit={() => {
                setEditing(item);
                setEditValue(String(item.qty));
                setEditError("");
              }}
            />
          )}
        />
      ) : (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.brandSecondary} />
        </View>
      )}

      <Sheet
        visible={needPin}
        onClose={() => router.back()}
        title={`رمز الصندوق ${detail?.name ?? ""}`}
      >
        <Text style={styles.sheetHint}>هذا الصندوق محمي برمز خاص، اطلب الرمز من المدير</Text>
        <TextInput
          testID="pin-input"
          style={styles.bigInput}
          value={codeInput}
          onChangeText={(t) => {
            setCodeInput(t);
            setPinError(false);
          }}
          secureTextEntry
          keyboardType="number-pad"
          maxLength={8}
          placeholder="••••"
          placeholderTextColor={colors.muted}
        />
        {pinError ? <Text style={styles.error} testID="pin-error">الرمز غير صحيح</Text> : null}
        <Pressable
          testID="pin-submit-button"
          style={styles.primaryBtn}
          onPress={() => setCode(codeInput)}
          disabled={codeInput.length === 0}
        >
          <Text style={styles.primaryBtnText}>فتح الصندوق</Text>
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
