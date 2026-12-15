import React from "react";
import { useTranslation } from "react-i18next";

// Универсальная функция чтения куки (из axios.js)
export function getCookie(name) {
  if (typeof document === "undefined") {
    return null;
  }
  const value = "; " + document.cookie;
  const parts = value.split("; " + name + "=");
  if (parts.length === 2) {
    return parts.pop().split(";").shift();
  }
  return null;
}