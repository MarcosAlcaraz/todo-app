import { cx } from '@ds/ui';
import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';

interface GrowingFieldProps extends Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'onChange' | 'value' | 'rows'
> {
  value: string;
  onChange: (value: string) => void;
}

/** Fits the height to the text, borders included. */
function fit(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
}

/**
 * One-line text (a title) that wraps and grows downwards instead of scrolling sideways. It behaves like
 * an `<input>`: Enter submits its form and pasted line breaks become spaces.
 */
export function GrowingField({ value, onChange, className, ...rest }: GrowingFieldProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    if (ref.current) fit(ref.current);
  }, [value]);

  // A different width (rotated phone, resized window) wraps the text differently.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let width = el.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (el.offsetWidth === width) return;
      width = el.offsetWidth;
      fit(el);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <textarea
      enterKeyHint="done"
      {...rest}
      ref={ref}
      rows={1}
      className={cx('growing-field', className)}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/[\r\n]+/g, ' '))}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
        e.preventDefault();
        e.currentTarget.form?.requestSubmit();
      }}
    />
  );
}
