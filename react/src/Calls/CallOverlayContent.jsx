import React from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { RoomContext } from "@livekit/components-react";
import { useCall } from "./CallContext";
import CallPreJoinModal from "./CallPreJoinModal";
import CallRoomView from "./CallRoomView";
import CallPill from "./CallPill";

/** Всё, что видно во время звонка: экран входа, комната и свёрнутая плашка. */
export default function CallOverlayContent() {
  const { room, phase, minimized } = useCall();
  const { t } = useTranslation();
  const inCall = !!room && (phase === "connected" || phase === "reconnecting");

  return (
    <>
      <CallPreJoinModal />
      {inCall ? (
        <RoomContext.Provider value={room}>
          {createPortal(
            <>
              {/* Свёрнутый звонок остаётся смонтированным, иначе пропадёт звук. */}
              <div
                role="region"
                aria-label={t("videoCalls.room.title", "Video call")}
                aria-hidden={minimized}
                {...(minimized ? { inert: "" } : {})}
                className={
                  "fixed inset-0 z-[120] " +
                  (minimized ? "pointer-events-none opacity-0" : "opacity-100")
                }
              >
                <CallRoomView />
              </div>
              <CallPill />
            </>,
            document.body,
          )}
        </RoomContext.Provider>
      ) : null}
    </>
  );
}
