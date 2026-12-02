/*
 * The Smriti mark: the band (a ring) with her weekly line running through it. The line stays level inside the
 * ring (her usual), then rises and breaks out (a lasting change), ending in a dot where the family is told.
 * Ring and wordmark use the ink colour; the line uses the one accent. Colours come from the theme tokens.
 */
export function LogoMark({ size = 28, title }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 32 32" fill="none"
      role={title ? "img" : undefined} aria-hidden={title ? undefined : "true"} aria-label={title}>
      <circle cx="14" cy="17" r="10.5" stroke="currentColor" strokeWidth="2.4" />
      <path d="M5 18.5 L9 17.5 L12 19 L15 16.8 L18 18 L21.5 13 L27 6.5"
        stroke="rgb(var(--accent))" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="27" cy="6.5" r="2.6" fill="rgb(var(--accent))" />
    </svg>
  );
}

/** Mark plus the word "Smriti". */
export default function Logo({ size = 28 }) {
  return (
    <span className="logo">
      <LogoMark size={size} />
      <span className="logo-word">Smriti</span>
    </span>
  );
}
