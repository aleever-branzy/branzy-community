import React from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Button from "../../Components/Button";
const clipPathValue =
  "polygon(74.1% 44.1%, 100% 61.6%, 97.5% 26.9%, 85.5% 0.1%, 80.7% 2%, 72.5% 32.5%, 60.2% 62.4%, 52.4% 68.1%, 47.5% 58.3%, 45.2% 34.5%, 27.5% 76.7%, 0.1% 64.9%, 17.9% 100%, 27.6% 76.8%, 76.1% 97.7%, 74.1% 44.1%)";

const SUPPORT_USER_ID = 3;

function FeedbackTab() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  function openSupportChat() {
    navigate(`/web_app/messages?action=start_direct_chat&userId=${SUPPORT_USER_ID}`);
  }

  return (
    <div className="bg-slate-950 text-slate-300 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 blur-3xl"
      >
        <div
          className="absolute bg-gradient-to-tr from-green-400 to-emerald-500 mix-blend-screen"
          style={{
            top: "55%",
            left: "12%",
            width: "42rem",
            height: "26rem",
            transform: "translate(-50%, -50%) rotate(-18deg)",
            clipPath: clipPathValue,
            opacity: 0.55,
          }}
        />
        <div
          className="absolute bg-gradient-to-tr from-indigo-500 to-purple-500 mix-blend-screen"
          style={{
            top: "10%",
            left: "80%",
            width: "56rem",
            height: "32rem",
            transform: "translate(-50%, -50%) rotate(18deg)",
            clipPath: clipPathValue,
            opacity: 0.6,
          }}
        />
      </div>

      <main className="relative z-10 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg">
          <h1 className="text-3xl sm:text-5xl font-semibold mb-3 tracking-tight text-center">
            {t("globalSettings.feedbackTab.header.title")}
          </h1>
          <p className="text-slate-400 text-sm sm:text-base text-center mb-8">
            {t("globalSettings.feedbackTab.header.description")}
          </p>

          <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-8 flex flex-col items-center gap-5 text-center">
            <img
              src={`${import.meta.env.BASE_URL}images/support.png`}
              alt={t("globalSettings.feedbackTab.support.imageAlt")}
              className="h-24 w-24 rounded-full object-cover ring-4 ring-slate-800"
            />
            <h2 className="text-xl font-semibold text-slate-100">
              {t("globalSettings.feedbackTab.support.name")}
            </h2>
            <Button type="button" variant="primary" onClick={openSupportChat}>
              {t("globalSettings.feedbackTab.support.writeButton")}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}

export default FeedbackTab;
