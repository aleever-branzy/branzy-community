import { useEffect, useMemo, useSyncExternalStore } from "react";
import {
  subscribe,
  getVersion,
  getEntry,
  acquire,
  release,
} from "./presenceStore";

function normalizeIds(userIds) {
  if (!userIds) return [];
  const arr = Array.isArray(userIds) ? userIds : [userIds];
  const seen = {};
  const out = [];
  arr.forEach(function (u) {
    const n = Number(u);
    if (!n || seen[n]) return;
    seen[n] = true;
    out.push(n);
  });
  out.sort(function (a, b) {
    return a - b;
  });
  return out;
}

// usePresence(userIds) -> { [uid]: { online: bool, lastSeen: number|null } }
//
// Подписка на онлайн-статусы набора пользователей. Реф-каунт в сторе делает так,
// что повторные подписки на тех же uid не плодят сетевых запросов.
export default function usePresence(userIds) {
  const idsKey = useMemo(
    function () {
      return normalizeIds(userIds).join(",");
    },
    [
      Array.isArray(userIds)
        ? userIds.join(",")
        : String(userIds == null ? "" : userIds),
    ],
  );

  const ids = useMemo(
    function () {
      return idsKey ? idsKey.split(",").map(Number) : [];
    },
    [idsKey],
  );

  useEffect(
    function () {
      if (!ids.length) return undefined;
      acquire(ids);
      return function () {
        release(ids);
      };
    },
    [idsKey], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const version = useSyncExternalStore(subscribe, getVersion, getVersion);

  return useMemo(
    function () {
      const out = {};
      ids.forEach(function (u) {
        out[u] = getEntry(u);
      });
      return out;
    },
    [idsKey, version], // eslint-disable-line react-hooks/exhaustive-deps
  );
}
