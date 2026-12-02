import { useEffect, useRef } from "react";
import Icon from "./Icon.jsx";

/** Slide-over panel from the right (the prototype's profile panel). Escape or the scrim closes it. */
export default function Panel({ open, onClose, kicker, title, children, footer }) {
  const ref = useRef(null);
  const back = useRef(null);

  useEffect(() => {
    if (!open) return;
    back.current = document.activeElement;
    ref.current?.querySelector("button, input, select, textarea, a")?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      back.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <>
      <div className="panel-scrim" onClick={onClose} />
      <aside ref={ref} className="panel" role="dialog" aria-modal="true" aria-labelledby="panel-title">
        <div className="panel-head">
          <div style={{ minWidth: 0 }}>
            {kicker && <p className="faint small">{kicker}</p>}
            <h2 id="panel-title" className="panel-title">{title}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div className="panel-body">{children}</div>
        {footer && <div className="panel-foot">{footer}</div>}
      </aside>
    </>
  );
}
