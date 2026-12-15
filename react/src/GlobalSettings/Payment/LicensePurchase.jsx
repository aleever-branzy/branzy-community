import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import Paywall from "../../Components/Paywall";
import rest from "../../http/axios";
import useLicenseCheckout from "./useLicenseCheckout";

/** Settings-specific data container for the reusable Paywall component. */
function LicensePurchase(props) {
  var { t } = useTranslation();
  var navigate = useNavigate();
  var checkout = useLicenseCheckout();
  var [catalog, setCatalog] = useState([]);
  var [loading, setLoading] = useState(true);
  var [error, setError] = useState("");

  useEffect(function () {
    var cancelled = false;
    rest
      .get("/licenses/catalog")
      .then(function (response) {
        if (cancelled) return;
        setCatalog(
          response && response.data && Array.isArray(response.data.items)
            ? response.data.items
            : [],
        );
      })
      .catch(function () {
        if (!cancelled) {
          setError(t("components.paywall.errors.load", "Unable to load subscription options."));
        }
      })
      .finally(function () {
        if (!cancelled) setLoading(false);
      });
    return function () { cancelled = true; };
  }, [t]);

  function selectLicense(selection) {
    if (!selection || !selection.catalogCode || checkout.purchasing) return;
    var item = catalog.find(function (entry) { return entry.code === selection.catalogCode; });
    // A team subscription belongs to a company: name it on a separate page
    // first, then continue to payment.
    if (item && item.licenseType === "team") {
      // The company may already exist (created in People): then the
      // subscription is attached to it and there is nothing to name.
      rest.get("/companies/mine")
        .then(function (response) {
          if (response && response.data && response.data.company) {
            checkout.buy(selection, "");
          } else {
            navigate("/web_app/subscription/company?plan=" + encodeURIComponent(selection.catalogCode));
          }
        })
        .catch(function () {
          navigate("/web_app/subscription/company?plan=" + encodeURIComponent(selection.catalogCode));
        });
      return;
    }
    checkout.buy(selection, "");
  }

  return (
    <Paywall
      catalog={catalog}
      loading={loading}
      error={error}
      compact={props && props.compact}
      onFreeSelect={function () {
        navigate("/web_app/tasks");
      }}
      onProSelect={selectLicense}
      purchasing={checkout.purchasing}
    />
  );
}

export default LicensePurchase;
