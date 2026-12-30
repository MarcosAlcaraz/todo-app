import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, Text, View, type ViewInstance } from 'react-native';
import { RowDragController, type DragConfig, type DragState } from './row-drag-controller';
import { font, radius, useTheme } from './theme';

/** How long a row is held before it lifts. */
export const LIFT_MS = 350;
/** Two-level drag of the rows of a list. Put the list inside `RowDragFrame` and give it `list`. */
export function useRowDrag({ rows, enabled, onDrop }: DragConfig) {
  const [state, setState] = useState<DragState | null>(null);
  const [controller] = useState(() => new RowDragController(setState));
  useLayoutEffect(() => {
    controller.configure({ rows, enabled, onDrop });
  }, [controller, rows, enabled, onDrop]);
  useEffect(() => controller.stop, [controller]);
  return { state, controller };
}

export type RowDrag = ReturnType<typeof useRowDrag>;

/** Around the list: takes the touch while dragging and draws the lifted row over it. */
export function RowDragFrame({
  drag: { state, controller },
  title,
  children,
}: {
  drag: RowDrag;
  /** Text of the lifted row. */
  title: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  const { setFrame, onFrameLayout, responder, offset } = controller;
  return (
    <View
      ref={setFrame}
      collapsable={false}
      style={styles.frame}
      onLayout={onFrameLayout}
      {...responder.panHandlers}
    >
      {children}
      {state && (
        <Animated.View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.lifted,
            state.box,
            {
              backgroundColor: theme.surface,
              borderColor: theme.accent,
              transform: offset.getTranslateTransform(),
            },
          ]}
        >
          <Text numberOfLines={2} style={[styles.title, { color: theme.text }]}>
            {title}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}

/**
 * A row that can be lifted. The bar shows where the dragged row will land: long when it stays a
 * task, shorter and indented when it becomes a subtask of the task above.
 */
export function DragRow({
  drag: { state, controller },
  id,
  children,
}: {
  drag: RowDrag;
  id: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  const target = state?.target?.line.rowId === id ? state.target : null;
  const [setNode] = useState(() => (node: ViewInstance | null) => controller.setRow(id, node));
  return (
    <View ref={setNode} collapsable={false}>
      <View style={state?.id === id && styles.origin}>{children}</View>
      {target && (
        <View
          pointerEvents="none"
          style={[
            styles.bar,
            target.line.edge === 'top' ? styles.barTop : styles.barBottom,
            target.level === 'subtask' && styles.barSubtask,
            { backgroundColor: theme.accent },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1 },
  lifted: {
    position: 'absolute',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderRadius: radius.md,
    opacity: 0.92,
    elevation: 6,
  },
  title: { fontFamily: font.regular, fontSize: 16 },
  origin: { opacity: 0.35 },
  // Centered in the 8-point gap between rows.
  bar: { position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 2 },
  barTop: { top: -6 },
  barBottom: { bottom: -6 },
  barSubtask: { left: 40 },
});
