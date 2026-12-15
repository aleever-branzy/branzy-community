import React from "react";
import {
  MdArrowDropDownCircle,
  MdCalendarToday,
  MdChecklist,
  MdPerson,
  MdTag,
  MdTextFields,
} from "react-icons/md";

// Реестр типов кастомных полей: иконка и подпись. Редакторы значений — в TaskCustomFields.jsx.
export const CUSTOM_FIELD_TYPES = [
  { type: "text", icon: MdTextFields, labelKey: "project.customFields.types.text", fallback: "Text" },
  { type: "number", icon: MdTag, labelKey: "project.customFields.types.number", fallback: "Number" },
  { type: "date", icon: MdCalendarToday, labelKey: "project.customFields.types.date", fallback: "Date" },
  { type: "select", icon: MdArrowDropDownCircle, labelKey: "project.customFields.types.select", fallback: "List" },
  { type: "multiselect", icon: MdChecklist, labelKey: "project.customFields.types.multiselect", fallback: "Multi-select" },
  { type: "person", icon: MdPerson, labelKey: "project.customFields.types.person", fallback: "Person" },
];

export const isListType = (type) => type === "select" || type === "multiselect";

export function typeMeta(type) {
  return CUSTOM_FIELD_TYPES.find((item) => item.type === type) || CUSTOM_FIELD_TYPES[0];
}

export function TypeIcon({ type, className }) {
  const Icon = typeMeta(type).icon;
  return <Icon className={className || "h-4 w-4"} aria-hidden="true" />;
}

// Те же цвета, что у меток (pillPalette).
export const OPTION_COLORS = [
  "dark-grey", "red", "blue", "green", "orange", "violet", "grey",
  "dark-red", "dark-blue", "dark-green", "dark-orange", "dark-violet",
  "electric-grey", "electric-red", "electric-blue", "electric-green", "electric-orange", "electric-violet",
];

export function formatNumber(value, field) {
  if (value === null || value === undefined || value === "") return "";
  const number = Number(value);
  if (Number.isNaN(number)) return String(value);
  const text = Number.isInteger(field.decimals)
    ? number.toLocaleString(undefined, { minimumFractionDigits: field.decimals, maximumFractionDigits: field.decimals })
    : number.toLocaleString(undefined, { maximumFractionDigits: 8 });
  return field.unit ? `${text} ${field.unit}` : text;
}
