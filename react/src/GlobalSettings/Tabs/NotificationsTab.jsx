import React from "react";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import rest from "../../http/axios";
import Checkbox from "../../Components/Checkbox";
import { isSoundEnabled, setSoundEnabled } from "../../Messenger/notifications/soundManager";

export default function NotificationsTab() {
  var { t } = useTranslation();

  var [settingsLoading, setSettingsLoading] = useState(true);
  var [savingChannel, setSavingChannel] = useState("");
  var [loadError, setLoadError] = useState("");
  var [workMailNotification, setWorkMailNotification] = useState(false);
  var [privateMailNotification, setPrivateMailNotification] = useState(false);
  var [soundEnabled, setSoundEnabledState] = useState(function () {
    return isSoundEnabled();
  });

  useEffect(
    function () {
      var cancelled = false;

      async function loadSettings() {
        try {
          setLoadError("");
          setSettingsLoading(true);
          var resp = await rest.get("/load_notification_settings");
          var data = resp && resp.data ? resp.data : null;

          if (!cancelled && data) {
            setWorkMailNotification(Boolean(data.mailNotification));
            setPrivateMailNotification(Boolean(data.privateMailNotification));
          }
        } catch (e) {
          if (!cancelled) {
            setLoadError(
              t(
                "globalSettings.notificationsTab.errors.load",
                "Failed to load notification settings",
              ),
            );
          }
        } finally {
          if (!cancelled) setSettingsLoading(false);
        }
      }

      loadSettings();

      return function () {
        cancelled = true;
      };
    },
    [t],
  );

  async function saveSetting(channel, nextValue) {
    setSavingChannel(channel);
    try {
      await rest.post("/update_notification_settings", {
        notificationChannel: channel,
        notificationStatus: Boolean(nextValue),
      });
      return true;
    } catch (e) {
      return false;
    } finally {
      setSavingChannel("");
    }
  }

  return (
    <div className="divide-y divide-gray-200 dark:divide-white/10">
      {/* Рабочие уведомления: задачи, встречи */}
      <div className="grid max-w-6xl grid-cols-1 gap-x-8 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <h2 className="text-base/7 font-semibold text-gray-900 dark:text-white">
            {t("globalSettings.notificationsTab.work.title", "Work notifications")}
          </h2>
          <p className="mt-1 text-sm/6 text-gray-500 dark:text-gray-400">
            {t("globalSettings.notificationsTab.work.subtitle", "Tasks and meetings.")}
          </p>
        </div>

        <div className="md:col-span-2">
          {loadError ? (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-200">
              {loadError}
            </div>
          ) : null}

          <Checkbox
            checked={Boolean(workMailNotification)}
            disabled={settingsLoading || savingChannel === "mail"}
            onChange={function (e) {
              var next = e.target.checked;
              setWorkMailNotification(next);

              (async function () {
                var ok = await saveSetting("mail", next);
                if (!ok) setWorkMailNotification(!next);
              })();
            }}
            className="py-2"
            label={t("globalSettings.notificationsTab.work.mail.label", "Receive work notifications by email")}
            description={t(
              "globalSettings.notificationsTab.work.mail.description",
              "Email notifications about tasks and meetings are delivered to your inbox and open the correct page when clicked.",
            )}
            labelClassName="text-sm font-medium text-gray-800 dark:text-slate-300"
            descriptionClassName="text-xs text-gray-500 dark:text-gray-400"
          />
        </div>
      </div>

      {/* Личные уведомления: личные сообщения и группы */}
      <div className="grid max-w-6xl grid-cols-1 gap-x-8 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <h2 className="text-base/7 font-semibold text-gray-900 dark:text-white">
            {t("globalSettings.notificationsTab.private.title", "Private notifications")}
          </h2>
          <p className="mt-1 text-sm/6 text-gray-500 dark:text-gray-400">
            {t("globalSettings.notificationsTab.private.subtitle", "Direct messages and groups.")}
          </p>
        </div>

        <div className="md:col-span-2">
          <Checkbox
            checked={Boolean(privateMailNotification)}
            disabled={settingsLoading || savingChannel === "private_mail"}
            onChange={function (e) {
              var next = e.target.checked;
              setPrivateMailNotification(next);

              (async function () {
                var ok = await saveSetting("private_mail", next);
                if (!ok) setPrivateMailNotification(!next);
              })();
            }}
            className="py-2"
            label={t("globalSettings.notificationsTab.private.mail.label", "Receive private notifications by email")}
            description={t(
              "globalSettings.notificationsTab.private.mail.description",
              "Email notifications about direct messages and groups are delivered to your inbox and open the correct page when clicked.",
            )}
            labelClassName="text-sm font-medium text-gray-800 dark:text-slate-300"
            descriptionClassName="text-xs text-gray-500 dark:text-gray-400"
          />
        </div>
      </div>

      {/* Звук в браузере — отдельный раздел, не зависит от email/push */}
      <div className="grid max-w-6xl grid-cols-1 gap-x-8 gap-y-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <h2 className="text-base/7 font-semibold text-gray-900 dark:text-white">
            {t("globalSettings.notificationsTab.sound.title", "Sound")}
          </h2>
          <p className="mt-1 text-sm/6 text-gray-500 dark:text-gray-400">
            {t(
              "globalSettings.notificationsTab.sound.subtitle",
              "Sound alerts when sending and receiving messages in this browser.",
            )}
          </p>
        </div>

        <div className="md:col-span-2">
          <Checkbox
            checked={Boolean(soundEnabled)}
            onChange={function (e) {
              var next = e.target.checked;
              setSoundEnabledState(next);
              setSoundEnabled(next);
            }}
            label={t(
              "globalSettings.notificationsTab.sound.label",
              "Sound notifications",
            )}
            description={t(
              "globalSettings.notificationsTab.sound.description",
              "Play a sound when new messages arrive.",
            )}
            labelClassName="text-sm font-medium text-gray-800 dark:text-slate-300"
            descriptionClassName="text-xs text-gray-500 dark:text-gray-400"
          />
        </div>
      </div>
    </div>
  );
}
