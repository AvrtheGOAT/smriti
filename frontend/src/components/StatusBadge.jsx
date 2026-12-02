export const LEVEL = {
  ok: { label: "Steady", tone: "ok" },
  watch: { label: "Watching", tone: "warn" },
  flag: { label: "Change noticed", tone: "warn" },
  urgent: { label: "Needs attention now", tone: "urgent" },
  learning: { label: "Learning their usual", tone: "info" },
  waiting: { label: "Waiting for data", tone: "info" },
};

export default function StatusBadge({ level }) {
  const l = LEVEL[level] || { label: level, tone: "info" };
  return <span className={`badge tone-${l.tone}`}>{l.label}</span>;
}
