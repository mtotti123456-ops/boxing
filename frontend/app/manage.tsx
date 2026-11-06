// Manager-only management screen: add box, edit box (name / code / assigned
// technicians), add a new material type.

import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, qk } from "@/src/api";
import type { BoxSummary } from "@/src/api";
import { Icon } from "@/src/components/icon";
import { Screen, AppHeader } from "@/src/components/screen";
import { Sheet } from "@/src/components/sheet";
import { useToast } from "@/src/components/toast";
import { makeStyles, rtlText, spacing, useTheme } from "@/src/theme";
import { useUser } from "@/src/user";

const useStyles = makeStyles((colors) => ({
  scroll: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl },
  actionRow: { flexDirection: "row-reverse", gap: spacing.sm },
  actionBtn: {
    flex: 1,
    height: 54,
    borderRadius: 999,
    backgroundColor: colors.brandPrimary,
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  actionBtnSecondary: { backgroundColor: colors.surfaceTertiary },
  actionBtnText: { ...rtlText, color: colors.onBrandPrimary, fontFamily: "Almarai-ExtraBold", fontSize: 16 },
  actionBtnTextSecondary: { color: colors.onSurface },
  sectionTitle: { ...rtlText, color: colors.onSurfaceTertiary, fontFamily: "Almarai-Bold", fontSize: 14 },
  boxRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  iconWrap: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  boxRowInfo: { flex: 1 },
  boxRowName: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-ExtraBold", fontSize: 17 },
  boxRowSub: { ...rtlText, color: colors.muted, fontFamily: "Almarai", fontSize: 12, marginTop: 2 },
  label: { ...rtlText, color: colors.onSurfaceTertiary, fontFamily: "Almarai-Bold", fontSize: 13, marginBottom: 8 },
  input: {
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.surfaceTertiary,
    color: colors.onSurface,
    fontFamily: "Almarai-Bold",
    fontSize: 16,
    textAlign: "right",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  primaryBtn: {
    height: 56,
    borderRadius: 999,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  primaryBtnText: { color: colors.onBrandPrimary, fontFamily: "Almarai-ExtraBold", fontSize: 17 },
  techRow: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingVertical: 8 },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: colors.brandPrimary },
  techName: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-Bold", fontSize: 16, flex: 1 },
  matWrap: { flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm },
  matChip: {
    borderRadius: 999,
    backgroundColor: colors.surfaceTertiary,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  matChipText: { ...rtlText, color: colors.onSurfaceSecondary, fontFamily: "Almarai", fontSize: 13 },
  center: { alignItems: "center", justifyContent: "center", paddingVertical: 40 },
  sectionGap: { marginTop: 8 },
  error: { ...rtlText, color: colors.errorText, fontFamily: "Almarai-Bold", fontSize: 14, textAlign: "center", marginBottom: 8 },
}));

export default function ManageScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, ready } = useUser();
  const toast = useToast();
  const queryClient = useQueryClient();

  const boxesQuery = useQuery({
    queryKey: qk.boxes("manager", ""),
    queryFn: () => api.boxes("manager", ""),
    enabled: !!user && user.role === "manager",
  });
  const materialsQuery = useQuery({ queryKey: qk.materials(), queryFn: api.materials, enabled: !!user && user.role === "manager" });
  const techQuery = useQuery({ queryKey: qk.technicians(), queryFn: api.technicians, enabled: !!user && user.role === "manager" });

  const [addBoxOpen, setAddBoxOpen] = useState(false);
  const [newName, setNewName] = useState("");

  const [editBox, setEditBox] = useState<BoxSummary | null>(null);
  const [editName, setEditName] = useState("");
  const [editAssigned, setEditAssigned] = useState<string[]>([]);

  const [masterOpen, setMasterOpen] = useState(false);
  const [masterCurrent, setMasterCurrent] = useState("");
  const [masterNew, setMasterNew] = useState("");

  const [addMatOpen, setAddMatOpen] = useState(false);
  const [matName, setMatName] = useState("");
  // Errors shown inside the open sheet (toasts sit behind the modal backdrop).
  const [sheetError, setSheetError] = useState("");

  const technicians = techQuery.data?.technicians ?? [];

  function refreshLists() {
    queryClient.invalidateQueries({ queryKey: ["boxes"] });
    queryClient.invalidateQueries({ queryKey: ["box"] });
    queryClient.invalidateQueries({ queryKey: ["materials"] });
  }

  const createBoxMut = useMutation({
    mutationFn: () => api.createBox({ name: newName }),
    onSuccess: () => {
      refreshLists();
      setAddBoxOpen(false);
      setNewName("");
      toast.show("تمت إضافة الصندوق", "success");
    },
    onError: (e: Error) => setSheetError(e.message),
  });

  const updateBoxMut = useMutation({
    mutationFn: () => api.updateBox(editBox!.id, { name: editName, assigned: editAssigned }),
    onSuccess: () => {
      refreshLists();
      setEditBox(null);
      toast.show("تم الحفظ", "success");
    },
    onError: (e: Error) => setSheetError(e.message),
  });

  const createMatMut = useMutation({
    mutationFn: () => api.createMaterial(matName),
    onSuccess: () => {
      refreshLists();
      setAddMatOpen(false);
      setMatName("");
      toast.show("تمت إضافة المادة لكل الصناديق", "success");
    },
    onError: (e: Error) => setSheetError(e.message),
  });

  const masterMut = useMutation({
    mutationFn: () => api.changeMasterCode(masterCurrent, masterNew),
    onSuccess: () => {
      setMasterOpen(false);
      setMasterCurrent("");
      setMasterNew("");
      toast.show("تم تغيير الرمز الرئيسي", "success");
    },
    onError: (e: Error) => setSheetError(e.message),
  });

  if (!ready) return null;
  if (!user || user.role !== "manager") return <Redirect href="/" />;

  const boxes = boxesQuery.data ?? [];
  const materials = materialsQuery.data ?? [];

  function openEdit(box: BoxSummary) {
    setEditBox(box);
    setEditName(box.name);
    setEditAssigned([...box.assigned]);
    setSheetError("");
  }

  return (
    <Screen>
      <AppHeader title="الإدارة" subtitle="أضف صناديق، عدّل الرموز وخصّص الفنيين" onBack={() => router.back()} />

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + spacing.xl }]} showsVerticalScrollIndicator={false}>
        <View style={styles.actionRow}>
          <Pressable testID="add-box-button" style={styles.actionBtn} onPress={() => {
              setSheetError("");
              setAddBoxOpen(true);
            }}>
            <Icon name="add" size={20} color={colors.onBrandPrimary} />
            <Text style={styles.actionBtnText}>إضافة صندوق</Text>
          </Pressable>
          <Pressable
            testID="add-material-button"
            style={[styles.actionBtn, styles.actionBtnSecondary]}
            onPress={() => {
              setSheetError("");
              setAddMatOpen(true);
            }}
          >
            <Icon name="add" size={20} color={colors.onSurface} />
            <Text style={[styles.actionBtnText, styles.actionBtnTextSecondary]}>إضافة مادة</Text>
          </Pressable>
        </View>

        <Pressable
          testID="master-code-button"
          style={styles.boxRow}
          onPress={() => {
            setSheetError("");
            setMasterCurrent("");
            setMasterNew("");
            setMasterOpen(true);
          }}
        >
          <View style={[styles.iconWrap, { backgroundColor: colors.brandTertiary }]}>
            <Icon name="key" size={20} color={colors.onBrandTertiary} />
          </View>
          <View style={styles.boxRowInfo}>
            <Text style={styles.boxRowName}>الرمز الرئيسي للمدير</Text>
            <Text style={styles.boxRowSub}>يفتح التعديل في كل الصناديق · اضغط للتغيير</Text>
          </View>
          <Icon name="pencil" size={18} color={colors.muted} />
        </Pressable>

        <Text style={[styles.sectionTitle, styles.sectionGap]}>الصناديق ({boxes.length})</Text>
        {boxesQuery.isLoading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.brandSecondary} />
          </View>
        ) : (
          boxes.map((box) => (
            <Pressable key={box.id} testID={`manage-box-${box.name.toLowerCase()}`} style={styles.boxRow} onPress={() => openEdit(box)}>
              <View style={[styles.iconWrap, { backgroundColor: `${box.color}26` }]}>
                <Icon name={box.icon} size={20} color={box.color} />
              </View>
              <View style={styles.boxRowInfo}>
                <Text style={styles.boxRowName}>{box.name}</Text>
                <Text style={styles.boxRowSub}>
                  كود {box.code} · {box.assigned.length} فني
                </Text>
              </View>
              <Icon name="pencil" size={18} color={colors.muted} />
            </Pressable>
          ))
        )}

        <Text style={[styles.sectionTitle, styles.sectionGap]}>المواد ({materials.length})</Text>
        <View style={styles.matWrap}>
          {materials.map((m) => (
            <View key={m.name} style={styles.matChip}>
              <Text style={styles.matChipText}>{m.name}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <Sheet visible={addBoxOpen} onClose={() => setAddBoxOpen(false)} title="إضافة صندوق جديد">
        <Text style={styles.label}>اسم الصندوق</Text>
        <TextInput
          testID="box-name-input"
          style={styles.input}
          value={newName}
          onChangeText={setNewName}
          placeholder="مثال: BOX33"
          placeholderTextColor={colors.muted}
          autoCapitalize="characters"
        />
        <Text style={styles.boxRowSub}>الرمز يُنشأ تلقائياً: رقم البوكس مرتين (مثال: BOX33 ← 3333)</Text>
        <View style={{ height: 12 }} />
        {sheetError ? <Text style={styles.error} testID="sheet-error">{sheetError}</Text> : null}
        <Pressable testID="box-create-button" style={styles.primaryBtn} onPress={() => createBoxMut.mutate()} disabled={createBoxMut.isPending}>
          <Text style={styles.primaryBtnText}>إضافة</Text>
        </Pressable>
      </Sheet>

      <Sheet visible={!!editBox} onClose={() => setEditBox(null)} title={`تعديل ${editBox?.name ?? ""}`}>
        <Text style={styles.label}>اسم الصندوق</Text>
        <TextInput testID="box-edit-name-input" style={styles.input} value={editName} onChangeText={setEditName} autoCapitalize="characters" />
        <Text style={styles.label}>الرمز (تلقائي)</Text>
        <Text style={[styles.boxRowName, { marginBottom: 12 }]} testID="box-edit-auto-code">
          {editName.replace(/\D/g, "") ? editName.replace(/\D/g, "").repeat(2) : editBox?.code}
        </Text>
        <Text style={styles.label}>الفنيين المخصصين</Text>
        {technicians.map((t, i) => {
          const checked = editAssigned.includes(t);
          return (
            <Pressable
              key={t}
              testID={`tech-check-${i}`}
              style={styles.techRow}
              onPress={() => {
                setEditAssigned((prev) => (checked ? prev.filter((x) => x !== t) : [...prev, t]));
              }}
            >
              <View style={[styles.checkbox, checked && styles.checkboxOn]}>
                {checked ? <Icon name="checkmark" size={16} color={colors.onBrandPrimary} /> : null}
              </View>
              <Text style={styles.techName}>{t}</Text>
            </Pressable>
          );
        })}
        {sheetError ? <Text style={styles.error} testID="sheet-error">{sheetError}</Text> : null}
        <Pressable testID="box-save-button" style={styles.primaryBtn} onPress={() => updateBoxMut.mutate()} disabled={updateBoxMut.isPending}>
          <Text style={styles.primaryBtnText}>حفظ</Text>
        </Pressable>
      </Sheet>

      <Sheet visible={addMatOpen} onClose={() => setAddMatOpen(false)} title="إضافة مادة جديدة">
        <Text style={styles.label}>اسم المادة</Text>
        <TextInput
          testID="material-name-input"
          style={styles.input}
          value={matName}
          onChangeText={setMatName}
          placeholder="مثال: سبليتر 2"
          placeholderTextColor={colors.muted}
        />
        {sheetError ? <Text style={styles.error} testID="sheet-error">{sheetError}</Text> : null}
        <Pressable testID="material-create-button" style={styles.primaryBtn} onPress={() => createMatMut.mutate()} disabled={createMatMut.isPending}>
          <Text style={styles.primaryBtnText}>إضافة</Text>
        </Pressable>
      </Sheet>

      <Sheet visible={masterOpen} onClose={() => setMasterOpen(false)} title="تغيير الرمز الرئيسي">
        <Text style={styles.label}>الرمز الحالي</Text>
        <TextInput
          testID="master-current-input"
          style={styles.input}
          value={masterCurrent}
          onChangeText={setMasterCurrent}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={8}
        />
        <Text style={styles.label}>الرمز الجديد (4 إلى 8 أرقام)</Text>
        <TextInput
          testID="master-new-input"
          style={styles.input}
          value={masterNew}
          onChangeText={setMasterNew}
          keyboardType="number-pad"
          maxLength={8}
        />
        {sheetError ? <Text style={styles.error} testID="sheet-error">{sheetError}</Text> : null}
        <Pressable testID="master-save-button" style={styles.primaryBtn} onPress={() => masterMut.mutate()} disabled={masterMut.isPending}>
          <Text style={styles.primaryBtnText}>حفظ</Text>
        </Pressable>
      </Sheet>
    </Screen>
  );
}
