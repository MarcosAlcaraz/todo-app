/** Logo of It's Done - ToDo (packages/shared/brand/mark.svg); it takes the current text colour. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={4}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 13.5l4 4 8-8.5" />
      <path d="M24 14h18" />
      <circle cx="12" cy="26" r="2.5" fill="currentColor" stroke="none" />
      <path d="M24 26h18" />
      <circle cx="12" cy="37.5" r="2.5" fill="currentColor" stroke="none" />
      <path d="M24 37.5h12" />
    </svg>
  );
}
