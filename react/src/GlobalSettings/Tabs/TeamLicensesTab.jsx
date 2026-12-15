import React, { useEffect, useState } from "react";
import rest from "../../http/axios";
import LicensePurchase from "../Payment/LicensePurchase";

function TeamLicensesTab() {
  var [teamLicenses, setTeamLicenses] = useState([]);
  var [loading, setLoading] = useState(true);

  useEffect(function () {
    var cancelled = false;
    rest
      .get("/licenses/mine")
      .then(function (response) {
        if (cancelled) return;
        var owned = response && response.data && Array.isArray(response.data.owned)
          ? response.data.owned
          : [];
        setTeamLicenses(owned.filter(function (item) { return item.licenseType === "team"; }));
      })
      .catch(function () {
        if (!cancelled) setTeamLicenses([]);
      })
      .finally(function () {
        if (!cancelled) setLoading(false);
      });
    return function () { cancelled = true; };
  }, []);

  return (
    <div className="space-y-5">
      {loading ? <p className="text-sm text-slate-500 dark:text-slate-300">Загружаем групповые лицензии…</p> : null}
      {!loading && teamLicenses.length ? (
        <section className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
          <h2 className="font-semibold text-slate-900 dark:text-white">Ваши групповые лицензии</h2>
          <div className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
            {teamLicenses.map(function (item) {
              return <div key={item.id}>Лицензия на {item.seatsCount} мест · {item.status}</div>;
            })}
          </div>
        </section>
      ) : null}
      <LicensePurchase mode="team" />
    </div>
  );
}

export default TeamLicensesTab;
