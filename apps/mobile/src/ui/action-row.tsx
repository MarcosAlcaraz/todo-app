import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from './icon';
import { font, radius, useTheme } from './theme';

/**
 * A setting of a task as one tappable row: icon, what it is and its value. Empty, it reads
 * «＋ Añadir …» with a line on what it is for, so the detail stays short until something is set.
 */
export function ActionRow({
  icon,
  label,
  value,
  addLabel,
  hint,
  onPress,
  onClear,
  clearLabel,
  disabled,
}: {
  icon: IconName;
  label: string;
  /** null = not set: the row shows `addLabel` instead. */
  value: string | null;
  addLabel: string;
  hint?: string;
  onPress: () => void;
  onClear?: () => void;
  clearLabel?: string;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const empty = value === null;
  return (
    <View style={[styles.actionRow, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={empty ? addLabel : `${label}: ${value}`}
        accessibilityHint={hint}
        accessibilityState={{ disabled: Boolean(disabled) }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.actionMain,
          { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
        ]}
      >
        <Icon name={icon} size={20} color={empty ? theme.accent : theme.text2} />
        <View style={styles.main}>
          {empty ? (
            <Text style={[styles.title, { color: theme.accent }]}>{addLabel}</Text>
          ) : (
            <>
              <Text style={[styles.small, { color: theme.text2 }]}>{label}</Text>
              <Text style={[styles.title, { color: theme.text }]}>{value}</Text>
            </>
          )}
          {hint && empty && (
            <Text style={[styles.small, styles.hint, { color: theme.text2 }]}>{hint}</Text>
          )}
        </View>
      </Pressable>
      {!empty && onClear && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={clearLabel}
          hitSlop={10}
          onPress={onClear}
          style={styles.clear}
        >
          <Icon name="close-circle" size={20} color={theme.text2} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  main: { flex: 1, gap: 2 },
  title: { fontFamily: font.regular, fontSize: 16 },
  small: { fontFamily: font.regular, fontSize: 12 },
  hint: { fontSize: 13, lineHeight: 18 },
  clear: { paddingHorizontal: 4, paddingVertical: 4 },
});
