import { useState, type ReactNode, type Ref } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import { Icon, type IconName } from './icon';
import { font, radius, useTheme } from './theme';

export interface TextFieldProps extends Omit<TextInputProps, 'ref'> {
  ref?: Ref<TextInputInstance>;
  /** Shown above the field and read by screen readers. */
  label?: string;
  /** Short help under the field: what to write, an example or what happens next. */
  hint?: string;
  /** Replaces the hint in red when something is wrong. */
  error?: string | null;
  icon?: IconName;
  /** Something at the right end of the box (a clear button, a counter…). */
  trailing?: ReactNode;
  large?: boolean;
  /** One-line text that wraps and grows downwards; Enter still submits and never adds a line. */
  grow?: boolean;
  /** Screen-reader name when there is no visible label. */
  accessibleName?: string;
}

/**
 * Text field with a visible label, an icon, a highlighted border while writing, and a hint or error
 * underneath, so it says what goes in it.
 */
export function TextField({
  ref,
  label,
  hint,
  error,
  icon,
  trailing,
  large,
  grow,
  accessibleName,
  multiline,
  onChangeText,
  style,
  onFocus,
  onBlur,
  ...input
}: TextFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? theme.danger : focused ? theme.accent : theme.border;
  return (
    <View style={styles.field}>
      {label ? <Text style={[styles.label, { color: theme.text2 }]}>{label}</Text> : null}
      <View
        style={[
          styles.box,
          multiline && styles.boxMultiline,
          { backgroundColor: theme.surface, borderColor, borderWidth: focused || error ? 1.5 : 1 },
        ]}
      >
        {icon ? (
          <View style={multiline ? styles.iconTop : undefined}>
            <Icon name={icon} size={18} color={focused ? theme.accent : theme.text2} />
          </View>
        ) : null}
        <TextInput
          ref={ref}
          accessibilityLabel={accessibleName ?? label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={theme.text2}
          multiline={multiline || grow}
          submitBehavior={grow ? 'blurAndSubmit' : undefined}
          onChangeText={
            grow ? (text) => onChangeText?.(text.replace(/[\r\n]+/g, ' ')) : onChangeText
          }
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            large && styles.large,
            multiline && styles.multiline,
            { color: theme.text },
            style,
          ]}
          {...input}
        />
        {trailing}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[styles.hint, { color: theme.danger }]}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={[styles.hint, { color: theme.text2 }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontFamily: font.semibold, fontSize: 13, letterSpacing: 0.2 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  boxMultiline: { alignItems: 'flex-start', paddingVertical: 10 },
  iconTop: { paddingTop: 2 },
  input: { flex: 1, fontFamily: font.regular, fontSize: 16, paddingVertical: 10 },
  large: { fontFamily: font.semibold, fontSize: 20 },
  multiline: { minHeight: 96, textAlignVertical: 'top', paddingVertical: 0 },
  hint: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
});
