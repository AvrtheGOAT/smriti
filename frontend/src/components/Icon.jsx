/** Material Symbols Outlined icon. Decorative unless a label is given. */
export default function Icon({ name, filled = false, className = "", label, style }) {
  return (
    <span
      className={`icon ${filled ? "filled" : ""} ${className}`}
      style={style}
      aria-hidden={label ? undefined : "true"}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      {name}
    </span>
  );
}
