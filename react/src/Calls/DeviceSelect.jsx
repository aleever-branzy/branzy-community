import React from "react";
import { useTranslation } from "react-i18next";

/**
 * Выпадающий список устройств на pre-join. Общий для внутреннего экрана и для
 * страницы внешнего гостя.
 */
export default function DeviceSelect({
  label,
  value,
  devices,
  onChange,
  emptyLabel,
  // Страница гостя всегда тёмная и живёт вне тем приложения, поэтому цвета
  // переопределяются снаружи, а не через --studio-* переменные.
  labelClassName = "text-xs text-[var(--studio-text-secondary)]",
  selectClassName = "rounded-lg border border-[color:var(--studio-border-subtle)] bg-transparent px-3 py-2 text-sm",
}) {
  const { t } = useTranslation();
  return (
    <label className="flex flex-col gap-1">
      <span className={labelClassName}>{label}</span>
      <select
        value={value}
        onChange={function (e) {
          onChange(e.target.value);
        }}
        className={selectClassName}
      >
        {devices.length === 0 ? <option value="">{t("videoCalls.prejoin.noDevice", "Not found")}</option> : null}
        {devices.map(function (d) {
          return (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || emptyLabel}
            </option>
          );
        })}
      </select>
    </label>
  );
}
