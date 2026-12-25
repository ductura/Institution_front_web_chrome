import { KindIcon } from "../n09/KindIcon";
import { EventIcon } from "../work-overview/EventIcon";
import type { Way } from "./chapters";

export default function WayIcon({ way, size }: { way: Way; size?: number }) {
  if (way === "none") return null;
  if (way === "type") return <KindIcon name="type" size={size} />;
  return way === "other" ? <KindIcon name="add" size={size} /> : <EventIcon kind={way} />;
}
