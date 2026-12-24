import { useLayoutEffect, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { swipeOutcome, SWIPE_ACTION_WIDTH, SWIPE_COMPLETE_AT } from '../lib/swipe';
import { Icon, type IconName } from './icon';
import { font, radius, useTheme } from './theme';

export interface SwipeAction {
  key: string;
  label: string;
  icon: IconName;
  color: string;
  onPress: () => void;
}

interface SwipeConfig {
  actionsWidth: number;
  onSwipeRight?: () => void;
  onOpenChange: (open: boolean) => void;
}

/**
 * The gesture, outside React: one per row, it keeps the drag offset and reads the row's latest
 * props through `configure` (called after each render).
 */
class SwipeController {
  readonly x = new Animated.Value(0);
  private offset = 0;
  private armed = false;
  private config: SwipeConfig = { actionsWidth: 0, onOpenChange: () => undefined };

  configure(config: SwipeConfig) {
    this.config = config;
  }

  settle = (to: number) => {
    this.offset = to;
    this.config.onOpenChange(to !== 0);
    Animated.spring(this.x, { toValue: to, useNativeDriver: true, bounciness: 4 }).start();
  };

  readonly responder = PanResponder.create({
    // Only clear horizontal drags: vertical ones still scroll the list.
    onMoveShouldSetPanResponder: (_, g) =>
      Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
    onPanResponderMove: (_, g) => {
      const { actionsWidth, onSwipeRight } = this.config;
      const value = Math.max(
        -actionsWidth - 24,
        Math.min(onSwipeRight ? SWIPE_COMPLETE_AT + 40 : 0, this.offset + g.dx),
      );
      this.x.setValue(value);
      const over = value >= SWIPE_COMPLETE_AT;
      if (over !== this.armed) {
        this.armed = over;
        if (over) Vibration.vibrate(8);
      }
    },
    onPanResponderRelease: (_, g) => {
      const { actionsWidth, onSwipeRight } = this.config;
      this.armed = false;
      const outcome = swipeOutcome(this.offset + g.dx, actionsWidth, Boolean(onSwipeRight));
      if (outcome === 'complete') {
        this.settle(0);
        onSwipeRight?.();
      } else this.settle(outcome === 'open' ? -actionsWidth : 0);
    },
    onPanResponderTerminate: () => {
      this.armed = false;
      this.settle(0);
    },
  });
}

/**
 * Row that reacts to horizontal swipes (core PanResponder, no native module): to the right it
 * completes (`onSwipeRight`), to the left it uncovers `actions` (e.g. «Mañana», «Borrar»).
 * Screen readers get the same actions from the row itself (`accessibilityActions`).
 */
export function SwipeRow({
  children,
  onSwipeRight,
  rightLabel,
  actions = [],
}: {
  children: ReactNode;
  onSwipeRight?: () => void;
  rightLabel?: string;
  actions?: SwipeAction[];
}) {
  const theme = useTheme();
  const [swipe] = useState(() => new SwipeController());
  const [open, setOpen] = useState(false);
  const actionsWidth = actions.length * SWIPE_ACTION_WIDTH;
  useLayoutEffect(() => {
    swipe.configure({ actionsWidth, onSwipeRight, onOpenChange: setOpen });
  }, [swipe, actionsWidth, onSwipeRight]);
  const { x, settle, responder } = swipe;

  // Uncovered only while the row moves: at rest no color peeks out at the rounded corners.
  const actionsOpacity = x.interpolate({
    inputRange: [-1, 0],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const completeOpacity = x.interpolate({
    inputRange: [0, SWIPE_COMPLETE_AT],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.wrap}>
      {onSwipeRight && (
        <Animated.View
          style={[
            styles.under,
            styles.left,
            { backgroundColor: theme.accent, opacity: completeOpacity },
          ]}
          importantForAccessibility="no-hide-descendants"
        >
          <Icon name="checkmark-circle" size={22} color={theme.onAccent} />
          <Text style={[styles.underText, { color: theme.onAccent }]}>{rightLabel}</Text>
        </Animated.View>
      )}
      {actions.length > 0 && (
        <Animated.View style={[styles.under, styles.right, { opacity: actionsOpacity }]}>
          {actions.map((action) => (
            <Pressable
              key={action.key}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              // Hidden from screen readers until uncovered; they use the row's actions instead.
              importantForAccessibility={open ? 'yes' : 'no-hide-descendants'}
              onPress={() => {
                settle(0);
                action.onPress();
              }}
              style={[styles.action, { backgroundColor: action.color }]}
            >
              <Icon name={action.icon} size={20} color="#ffffff" />
              <Text style={styles.actionText} numberOfLines={1}>
                {action.label}
              </Text>
            </Pressable>
          ))}
        </Animated.View>
      )}
      <Animated.View style={{ transform: [{ translateX: x }] }} {...responder.panHandlers}>
        {children}
        {open && (
          // Tapping the row while its actions are showing closes them.
          <Pressable
            style={StyleSheet.absoluteFill}
            importantForAccessibility="no"
            onPress={() => settle(0)}
          />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.md, overflow: 'hidden' },
  under: { ...StyleSheet.absoluteFill, flexDirection: 'row', alignItems: 'center' },
  left: { gap: 8, paddingHorizontal: 18, justifyContent: 'flex-start' },
  right: { justifyContent: 'flex-end' },
  underText: { fontFamily: font.semibold, fontSize: 15 },
  action: {
    width: SWIPE_ACTION_WIDTH,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionText: { color: '#ffffff', fontFamily: font.semibold, fontSize: 12 },
});
