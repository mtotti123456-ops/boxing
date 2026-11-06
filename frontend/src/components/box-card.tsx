// Box card for the main grid: unique color + icon (from the DB), box name,
// total materials count and the box code. RTL layout.

import { Pressable, Text, View } from "react-native";

import type { BoxSummary } from "@/src/api";
import { Icon } from "@/src/components/icon";
import { makeStyles, rtlText } from "@/src/theme";

const useStyles = makeStyles((colors) => ({
  card: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 10,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  topRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  iconWrap: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  codeChip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  codeChipText: { fontFamily: "Almarai-Bold", fontSize: 12 },
  name: { ...rtlText, color: colors.onSurface, fontFamily: "Almarai-ExtraBold", fontSize: 21 },
  totalRow: { flexDirection: "row-reverse", alignItems: "baseline", gap: 6 },
  totalNum: { fontFamily: "Almarai-ExtraBold", fontSize: 34 },
  totalLabel: { ...rtlText, color: colors.muted, fontFamily: "Almarai", fontSize: 14 },
  hint: { ...rtlText, color: colors.onSurfaceTertiary, fontFamily: "Almarai", fontSize: 11 },
}));

export function BoxCard({ box, onPress }: { box: BoxSummary; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      testID={`box-card-${box.name.toLowerCase()}`}
      accessibilityLabel={`فتح صندوق ${box.name}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.topRow}>
        <View style={[styles.iconWrap, { backgroundColor: `${box.color}26` }]}>
          <Icon name={box.icon} size={24} color={box.color} />
        </View>
        <View style={[styles.codeChip, { backgroundColor: `${box.color}1A` }]}>
          <Text style={[styles.codeChipText, { color: box.color }]}>كود {box.code}</Text>
        </View>
      </View>
      <Text style={styles.name}>{box.name}</Text>
      <View style={styles.totalRow}>
        <Text style={[styles.totalNum, { color: box.color }]}>{box.total}</Text>
        <Text style={styles.totalLabel}>مادة</Text>
      </View>
      <Text style={styles.hint} testID={`box-code-hint-${box.name.toLowerCase()}`}>
        الرمز هو رقم البوكس مرتين
      </Text>
    </Pressable>
  );
}
