import React, { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";

export const BoardContext = createContext(null);

export const useBoard = () => {
  const { t } = useTranslation();

  void t;

  return useContext(BoardContext);
};
