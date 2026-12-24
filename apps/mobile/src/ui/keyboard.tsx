import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Keyboard,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { scrollTargetFor } from '../lib/keyboard';

/**
 * Height of the open keyboard (0 when closed). Android draws the app edge to edge, so the window
 * no longer shrinks when the keyboard opens: screens make room themselves with this.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (e) =>
      setHeight(e.endCoordinates.height),
    );
    const hidden = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return height;
}

/**
 * Empty box as tall as the keyboard. Put it last in a screen (inside its bottom safe area): what
 * is above it, such as the «Agregar una tarea» field, rises over the keyboard.
 */
export function KeyboardSpacer({ height }: { height?: number }) {
  const measured = useKeyboardHeight();
  const value = height ?? measured;
  return value > 0 ? <View style={{ height: value }} /> : null;
}

/**
 * Scroll view of a form: it shrinks over the keyboard and scrolls to the field being written in,
 * so it is never hidden behind the keyboard.
 */
export function KeyboardAwareScrollView({
  children,
  contentContainerStyle,
}: {
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const viewport = useRef(0);
  const keyboard = useKeyboardHeight();

  useEffect(() => {
    if (keyboard === 0) return;
    // After the spacer below has shrunk the scroll view (one layout pass).
    const timer = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput();
      const inner = ref.current?.getInnerViewRef();
      if (!input || !inner) return;
      input.measureLayout(
        inner,
        (_x, top, _width, height) => {
          const target = scrollTargetFor({
            top,
            height,
            scrollY: scrollY.current,
            viewport: viewport.current,
          });
          if (target !== null) ref.current?.scrollTo({ y: target, animated: true });
        },
        () => undefined,
      );
    }, 100);
    return () => clearTimeout(timer);
  }, [keyboard]);

  return (
    <>
      <ScrollView
        ref={ref}
        style={{ flex: 1 }}
        contentContainerStyle={contentContainerStyle}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
        }}
        onLayout={(e) => {
          viewport.current = e.nativeEvent.layout.height;
        }}
      >
        {children}
      </ScrollView>
      <KeyboardSpacer height={keyboard} />
    </>
  );
}
