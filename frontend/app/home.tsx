// Main screen: grid of box cards (role-filtered). Manager gets a toolbar
// (search / history / manage). Pull-to-refresh, loading and empty states.

import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, qk } from "@/src/api";
import { BoxCard } from "@/src/components/box-card";
import { Icon } from "@/src/components/icon";
import { Screen } from "@/src/components/screen";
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
  toolbar: { flexDirection: "row-reverse", gap: spacing.sm },
  toolBtn: {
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
  const { user, ready, signOut } = useUser();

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
            <Text style={styles.subtitle}>{isManager ? "إدارة كاملة لكل الصناديق" : `أهلاً ${user.name}`}</Text>
          </View>
          <Pressable testID="logout-button" accessibilityLabel="تسجيل خروج" style={styles.iconBtn} onPress={logout}>
            <Icon name="log-out" size={22} color={colors.errorText} />
          </Pressable>
        </View>
        {isManager ? (
          <View style={styles.toolbar}>
            <ToolBtn testID="home-search-button" icon="search" label="بحث" onPress={() => router.push("/search")} />
            <ToolBtn testID="home-history-button" icon="document-text" label="السجل" onPress={() => router.push("/history")} />
            <ToolBtn testID="home-manage-button" icon="settings" label="الإدارة" onPress={() => router.push("/manage")} />
          </View>
        ) : null}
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
    </Screen>
  );
}
