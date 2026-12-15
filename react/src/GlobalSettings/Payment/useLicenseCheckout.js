import { useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import BasicContext from "../../Context/BasicContext";
import rest from "../../http/axios";
import { openPaddleCheckout } from "./paddleCheckout";
import { trackGaEvent } from "../../UsefullFunctions";

/**
 * Shared purchase flow: create the pending license (with the company name for
 * team plans) and open the Paddle checkout. Used by the plan page for personal
 * plans and by the company-name page for team plans.
 */
export default function useLicenseCheckout() {
  var { t } = useTranslation();
  var navigate = useNavigate();
  var basicContext = useContext(BasicContext) || {};
  var showSnackbar = typeof basicContext.showSnackbar === "function"
    ? basicContext.showSnackbar
    : function () {};
  var [purchasing, setPurchasing] = useState(false);
  var [partnerAvailable, setPartnerAvailable] = useState(false);
  var purchaseKeysRef = useRef({});
  var purchasedCodeRef = useRef(null);

  useEffect(function () {
    var cancelled = false;
    rest.get("/licenses/paddle-config")
      .then(function (response) {
        if (!cancelled) setPartnerAvailable(Boolean(response && response.data && response.data.clientToken));
      })
      .catch(function () {
        if (!cancelled) setPartnerAvailable(false);
      });
    return function () { cancelled = true; };
  }, []);

  useEffect(function () {
    function handlePaddleEvent(event) {
      var detail = event && event.detail;
      if (!detail) return;
      if (detail.name === "checkout.closed") setPurchasing(false);
      if (detail.name === "checkout.completed") {
        var data = detail.data || {};
        var totals = data.totals || {};
        trackGaEvent("purchase", {
          transaction_id: data.transaction_id || undefined,
          currency: data.currency_code || undefined,
          value: typeof totals.total === "number" ? totals.total : undefined,
          items: [{ item_id: purchasedCodeRef.current || "license" }],
        });
        setPurchasing(false);
        showSnackbar(
          t("globalSettings.licensePurchase.notifications.processing", "Оплата подтверждается, лицензия скоро появится в аккаунте"),
          "success",
        );
        navigate("/web_app/people?section=subscription", { replace: true });
      }
    }
    window.addEventListener("branzy:paddle-event", handlePaddleEvent);
    return function () { window.removeEventListener("branzy:paddle-event", handlePaddleEvent); };
  }, [navigate, showSnackbar, t]);

  function getIdempotencyKey(catalogCode, companyName) {
    var mapKey = catalogCode + "|" + (companyName || "");
    if (purchaseKeysRef.current[mapKey]) return purchaseKeysRef.current[mapKey];
    var key = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : "license-" + Date.now() + "-" + Math.random().toString(16).slice(2);
    purchaseKeysRef.current[mapKey] = key;
    return key;
  }

  function buy(selection, companyName) {
    if (!selection || !selection.catalogCode || purchasing) return;
    // Payment availability is checked only here, right before checkout, so the
    // earlier screens (plan choice, company name) stay reachable without Paddle.
    if (!partnerAvailable) {
      showSnackbar(
        t("globalSettings.licensePurchase.errors.unavailable", "Оплата сейчас недоступна. Попробуйте позже."),
        "error",
      );
      return;
    }
    setPurchasing(true);
    purchasedCodeRef.current = selection.catalogCode;
    var idempotencyKey = getIdempotencyKey(selection.catalogCode, companyName);
    rest
      .post(
        "/licenses",
        {
          catalogCode: selection.catalogCode,
          autoRenew: true,
          ...(companyName ? { companyName: companyName } : {}),
        },
        { headers: { "Idempotency-Key": idempotencyKey } },
      )
      .then(function (response) {
        if (response && response.data && response.data.alreadyPaid) {
          setPurchasing(false);
          showSnackbar(
            t("globalSettings.licensePurchase.notifications.processing", "Оплата подтверждается, лицензия скоро появится в аккаунте"),
            "success",
          );
          navigate("/web_app/people?section=subscription", { replace: true });
          return null;
        }
        var checkout = response && response.data && response.data.checkout;
        if (!checkout || !checkout.priceId || !checkout.clientToken) {
          throw new Error("Paddle checkout was not configured");
        }
        return openPaddleCheckout(checkout);
      })
      .catch(function (requestError) {
        delete purchaseKeysRef.current[selection.catalogCode + "|" + (companyName || "")];
        setPurchasing(false);
        var message = requestError && requestError.response && requestError.response.data && requestError.response.data.message;
        showSnackbar(
          message || t("globalSettings.licensePurchase.errors.purchase", "Не удалось подключить лицензию"),
          "error",
        );
      });
  }

  return { buy: buy, purchasing: purchasing, partnerAvailable: partnerAvailable };
}
