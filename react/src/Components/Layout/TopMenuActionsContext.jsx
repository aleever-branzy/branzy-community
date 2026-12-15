import React, { createContext, useCallback, useContext, useState } from "react";

const TopMenuActionsContext = createContext({
  actions: null,
  mobileActions: null,
  inlineMobileActions: null,
  headerTitle: null,
  headerImage: null,
  headerMode: "default",
  hasProvider: false,
  setActions: function () {},
  setHeader: function () {},
  closeMobileMenu: function () {},
  _setCloseMobileMenu: function () {},
});

export function TopMenuActionsProvider({ children }) {
  const [actions, setActionsState] = useState(null);
  const [mobileActions, setMobileActionsState] = useState(null);
  const [inlineMobileActions, setInlineMobileActionsState] = useState(null);
  const [headerTitle, setHeaderTitle] = useState(null);
  const [headerImage, setHeaderImage] = useState(null);
  const [headerMode, setHeaderMode] = useState("default");
  const [closeMobileMenu, setCloseMobileMenuFn] = useState(function () {
    return function () {};
  });

  const setActions = useCallback(function (desktop, mobile, inlineMobile) {
    setActionsState(desktop || null);
    setMobileActionsState(mobile || desktop || null);
    setInlineMobileActionsState(inlineMobile || null);
  }, []);

  const setHeader = useCallback(function (next) {
    if (!next || typeof next !== "object") {
      setHeaderTitle(null);
      setHeaderImage(null);
      setHeaderMode("default");
      return;
    }

    setHeaderTitle(
      typeof next.title === "string" && next.title.trim() !== ""
        ? next.title
        : null,
    );
    setHeaderImage(
      typeof next.image === "string" && next.image.trim() !== ""
        ? next.image
        : null,
    );
    setHeaderMode(next.mode === "title" ? "title" : "default");
  }, []);

  const _setCloseMobileMenu = useCallback(function (fn) {
    setCloseMobileMenuFn(function () {
      return fn;
    });
  }, []);

  return (
    <TopMenuActionsContext.Provider
      value={{
        actions,
        mobileActions,
        inlineMobileActions,
        headerTitle,
        headerImage,
        headerMode,
        hasProvider: true,
        setActions,
        setHeader,
        closeMobileMenu,
        _setCloseMobileMenu,
      }}
    >
      {children}
    </TopMenuActionsContext.Provider>
  );
}

export function useTopMenuActions() {
  return useContext(TopMenuActionsContext);
}
