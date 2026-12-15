import { useState, useCallback } from "react";

const STORAGE_KEY = "branzy_terms_accepted";

function readStored() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch (e) {
    return false;
  }
}

// Согласие с Terms/Privacy принимается один раз на первом экране и помнится в браузере.
export default function useTermsConsent() {
  const [accepted, setAccepted] = useState(readStored);

  const accept = useCallback(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch (e) {
      // без localStorage согласие живёт только до перезагрузки
    }
    setAccepted(true);
  }, []);

  return [accepted, accept];
}
