import React, { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

const CODE_LENGTH = 6;

export default function EmailCodeInput({ value = "", onChange, onSubmit, onResend, resendIn = 0, isResending = false, disabled = false, error = "" }) {
  const { t } = useTranslation();
  const refs = useRef([]);
  const digits = String(value).replace(/\D/g, "").slice(0, CODE_LENGTH).split("");
  while (digits.length < CODE_LENGTH) digits.push("");
  useEffect(() => { refs.current[0]?.focus(); }, []);
  function update(next) {
    const code = next.join("");
    onChange?.(code);
    if (code.length === CODE_LENGTH) onSubmit?.(code);
  }
  function change(index, raw) {
    const pasted = String(raw || "").replace(/\D/g, "");
    const next = digits.slice();
    pasted.slice(0, CODE_LENGTH).split("").forEach((digit, offset) => { if (index + offset < CODE_LENGTH) next[index + offset] = digit; });
    update(next);
    if (pasted) refs.current[Math.min(CODE_LENGTH - 1, index + pasted.length)]?.focus();
  }
  function keyDown(index, event) {
    if (event.key === "Backspace" && !digits[index] && index > 0) refs.current[index - 1]?.focus();
    if (event.key === "ArrowLeft" && index > 0) refs.current[index - 1]?.focus();
    if (event.key === "ArrowRight" && index < CODE_LENGTH - 1) refs.current[index + 1]?.focus();
  }
  return <div className="space-y-5">
    <div className="flex justify-center gap-2 sm:gap-3" role="group" aria-label={t("auth.emailCode.fields.code", "Email confirmation code")}>
      {digits.map((digit, index) => <input key={index} ref={(node) => { refs.current[index] = node; }} inputMode="numeric" pattern="[0-9]*" maxLength={CODE_LENGTH} value={digit} aria-label={t("auth.emailCode.fields.digit", `Digit ${index + 1}`, { count: index + 1 })} onChange={(event) => change(index, event.target.value)} onKeyDown={(event) => keyDown(index, event)} disabled={disabled} className="h-14 w-12 min-w-0 rounded-lg border border-[#e6e3dc] bg-white text-center text-2xl font-semibold text-slate-900 outline-none focus:border-[#7955d9] focus:ring-2 focus:ring-[#7955d9]/20 sm:h-16 sm:w-14" />)}
    </div>
    {error ? <p className="text-center text-sm text-rose-600" role="alert">{error}</p> : null}
    <button type="button" onClick={onResend} disabled={disabled || isResending || resendIn > 0} className="mx-auto block text-sm font-medium text-[#6541c3] hover:underline disabled:cursor-not-allowed disabled:text-slate-400">
      {isResending ? t("auth.emailCode.states.resending", "Sending...") : resendIn > 0 ? t("auth.emailCode.actions.resendIn", "Send again in {{seconds}} s", { seconds: resendIn }) : t("auth.emailCode.actions.resend", "Send code again")}
    </button>
  </div>;
}
