import { useCallback, useEffect, useRef, useState } from "react";
import useSocketEvent from "../socket/useSocketEvent";

const MAX_REMINDERS = 3;

function normalizeReminder(payload) {
  if (!payload || payload.type !== "meeting_reminder") return null;

  const data = payload.data && typeof payload.data === "object" ? payload.data : {};
  const id = String(payload.id || data.reminderId || "").trim();
  const meetingId = Number(data.meetingId || payload.meetingId || 0);

  if (!id || !Number.isFinite(meetingId) || meetingId <= 0) return null;

  return {
    id,
    type: payload.type,
    title: String(payload.title || "Напоминание о встрече"),
    subtitle: String(payload.subtitle || ""),
    data: data,
  };
}

export default function useAppReminders() {
  const [reminders, setReminders] = useState([]);
  const timersRef = useRef({});
  const dismissedIdsRef = useRef(new Set());

  const dismiss = useCallback(function (id) {
    const key = String(id || "");
    if (!key) return;

    dismissedIdsRef.current.add(key);
    setReminders(function (previous) {
      return previous.filter(function (reminder) {
        return reminder.id !== key;
      });
    });

    if (timersRef.current[key]) {
      clearTimeout(timersRef.current[key]);
      delete timersRef.current[key];
    }
  }, []);

  useSocketEvent("app_reminder", function (payload) {
    const reminder = normalizeReminder(payload);
    if (!reminder || dismissedIdsRef.current.has(reminder.id)) return;

    const startAt = Date.parse(reminder.data.startAt);
    if (Number.isFinite(startAt) && startAt <= Date.now()) return;

    setReminders(function (previous) {
      const withoutCurrent = previous.filter(function (item) {
        return item.id !== reminder.id;
      });
      return [reminder].concat(withoutCurrent).slice(0, MAX_REMINDERS);
    });

    if (timersRef.current[reminder.id]) {
      clearTimeout(timersRef.current[reminder.id]);
    }

    if (Number.isFinite(startAt)) {
      const delay = Math.max(0, startAt - Date.now());
      timersRef.current[reminder.id] = setTimeout(function () {
        dismiss(reminder.id);
      }, delay);
    }
  });

  useEffect(function () {
    return function () {
      Object.keys(timersRef.current).forEach(function (id) {
        clearTimeout(timersRef.current[id]);
      });
      timersRef.current = {};
    };
  }, []);

  return { reminders: reminders, dismiss: dismiss };
}
