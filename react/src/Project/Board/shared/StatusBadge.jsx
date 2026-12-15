import React from "react";
import "./StatusBadge.css";

export function StatusDot({ color, className = "" }) {
  return <span aria-hidden="true" className={`track-status-dot ${className}`} style={color ? { backgroundColor: color } : undefined} />;
}

export default function StatusBadge({ name, color }) {
  return <span className="track-status-badge" style={color ? { backgroundColor: `${color}20` } : undefined}>
    <StatusDot color={color} />
    <span className="track-status-name">{name || "—"}</span>
  </span>;
}
