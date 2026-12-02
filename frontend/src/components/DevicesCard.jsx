import Icon from "./Icon.jsx";

const ONLINE_WITHIN_S = 15 * 60;
const NAME = { home: ["Home unit", "router"], band: ["Smriti band", "watch"] };

export const ago = (ts) => {
  const s = Math.max(0, Date.now() / 1000 - ts);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};

/** Band and home unit: online or not, last heard from, battery. */
export default function DevicesCard({ devices = [] }) {
  const sorted = [...devices].sort((a, b) => (a.kind === "home" ? -1 : 1) - (b.kind === "home" ? -1 : 1));
  return (
    <section className="card">
      <div className="card-head"><h2 className="card-title">Devices</h2><Icon name="devices" className="faint" /></div>
      {sorted.length === 0 ? (
        <p className="muted small">No devices paired yet.</p>
      ) : (
        <ul className="device-list">
          {sorted.map((d) => {
            const online = d.last_seen && Date.now() / 1000 - d.last_seen < ONLINE_WITHIN_S;
            const [name, icon] = NAME[d.kind] || [d.device_id, "devices"];
            return (
              <li key={d.device_id}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span className="device-name"><Icon name={icon} className="sm text-accent" />{name}</span>
                  <span className={`badge tone-${online ? "ok" : "info"}`}>{online ? "Online" : "Offline"}</span>
                </div>
                <p className="faint xs">
                  {d.last_seen ? `Last heard from ${ago(d.last_seen)}` : "Not heard from yet"}
                  {d.battery != null && ` · battery ${d.battery}%`}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      <p className="faint xs" style={{ marginTop: 12 }}>If the internet is down, the home unit sends fall and SOS alerts by SMS.</p>
    </section>
  );
}
