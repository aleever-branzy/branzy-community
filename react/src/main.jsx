import React from "react";
import ReactDOM from "react-dom";
import App from "./App.jsx";

import "./i18n/i18n";
import { applyPrimaryColor, getStoredPrimaryColor } from "./utils/primaryColor";

import "./styles/DescriptionStyles.css";
import "./styles/Tailwind.css";
import "./styles/iosStyles.css";
import "react-split-pane/styles.css";

import { startAppUpdates } from "./PWA/appUpdate";

applyPrimaryColor(getStoredPrimaryColor());

// В приложении интерфейс локальный: service worker не нужен.
if (!window.branzyDesktop) startAppUpdates();

const rootEl = document.getElementById("root");

function setAppVh() {
  if (typeof window === "undefined") return;
  const debugVh = 1;
  document.documentElement.style.setProperty("--app-vh", `${debugVh}vh`);
}

setAppVh();

ReactDOM.render(
  // <React.StrictMode>
  <App />,
  // </React.StrictMode>
  rootEl,
);
