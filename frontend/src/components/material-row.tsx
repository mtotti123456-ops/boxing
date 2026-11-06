// Material row inside a box detail: name (+ note), big quantity number and
// quick +/-/edit buttons. qty > 0 -> green number, qty 0 -> red "خلص - 0".

import { Pressable, Text, View } from "react-native";

import type { MaterialItem } from "@/src/api";
import { Icon } from "@/src/components/icon";
import { makeStyles, rtlText, useTheme } from "@/src/theme";

type Props = {
  index: number;
  material: MaterialItem;
  busy: boolean;
  canEdit: boolean;
  onInc: () => void;
  onDec: () => void;
  onEdit: () => void;
};

const useStyles = makeStyles((colors) => ({
  row: {
    flexDirection: "row-reverse",
    alignItems: "center",
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
  },
  info: { flex: 1 },
  name: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-Bold", fontSize: 17 },
  note: { ...rtlText, color: colors.muted, fontFamily: "Almarai", fontSize: 12, marginTop: 2 },
  qtyWrap: { minWidth: 86, alignItems: "center" },
  qty: { fontFamily: "Almarai-ExtraBold", fontSize: 26, color: colors.successText, textAlign: "center" },
  qtyZero: { ...rtlText, fontFamily: "Almarai-Bold", fontSize: 16, color: colors.errorText },
  actions: { flexDirection: "row-reverse", gap: 8 },
  btn: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  btnDisabled: { opacity: 0.5 },
  btnDec: { backgroundColor: colors.surfaceTertiary },
  btnInc: { backgroundColor: colors.brandPrimary },
  btnEdit: { backgroundColor: colors.surfaceTertiary },
}));

export function MaterialRow({ index, material, busy, canEdit, onInc, onDec, onEdit }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const isEmpty = material.qty <= 0;
  return (
    <View style={styles.row} testID={`material-row-${index}`}>
      <View style={styles.info}>
        <Text style={styles.name}>{material.name}</Text>
        {material.note ? <Text style={styles.note}>{material.note}</Text> : null}
      </View>
      <View style={styles.qtyWrap}>
        {isEmpty ? (
          <Text style={styles.qtyZero} testID={`material-qty-${index}`}>
            خلص - 0
          </Text>
        ) : (
          <Text style={styles.qty} testID={`material-qty-${index}`}>
            {material.qty}
          </Text>
        )}
      </View>
      <View style={styles.actions}>
        <Pressable
          testID={`material-dec-${index}`}
          accessibilityLabel={`أنقص ${material.name}`}
          onPress={onDec}
          disabled={busy}
          style={[styles.btn, styles.btnDec, busy && styles.btnDisabled]}
        >
          <Icon name="remove" size={20} color={colors.onSurface} />
        </Pressable>
        <Pressable
          testID={`material-inc-${index}`}
          accessibilityLabel={`أضف ${material.name}`}
          onPress={onInc}
          disabled={busy}
          style={[styles.btn, styles.btnInc, busy && styles.btnDisabled]}
        >
          <Icon name="add" size={22} color={colors.onBrandPrimary} />
        </Pressable>
        {canEdit ? (
          <Pressable
            testID={`material-edit-${index}`}
            accessibilityLabel={`تعديل كمية ${material.name}`}
            onPress={onEdit}
            disabled={busy}
            style={[styles.btn, styles.btnEdit, busy && styles.btnDisabled]}
          >
            <Icon name="pencil" size={18} color={colors.onSurfaceTertiary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
