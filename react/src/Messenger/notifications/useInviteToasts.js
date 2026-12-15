import { useCallback, useRef, useState } from "react";
import useSocketEvent from "../../socket/useSocketEvent";
import {
  removeInvitation,
  upsertInvitation,
} from "../../ProjectList/invitationsStore";

// Приглашения редки и требуют действия, поэтому висят заметно дольше
// сообщений: десяти секунд на «принять или отклонить» не хватает.
var TOAST_TTL = 30000;
var MAX_TOASTS = 3;

export default function useInviteToasts() {
  var [toasts, setToasts] = useState([]);
  var timersRef = useRef({});

  var dismiss = useCallback(function (invitationId) {
    var id = Number(invitationId);

    setToasts(function (prev) {
      return prev.filter(function (item) {
        return item.id !== id;
      });
    });

    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
  }, []);

  useSocketEvent("project_invitation", function (payload) {
    if (!payload || payload.id == null) return;

    var id = Number(payload.id);
    if (!id) return;

    if (payload.action === "revoked") {
      removeInvitation(id);
      dismiss(id);
      return;
    }

    // Стор — источник правды для всех поверхностей; тост лишь показывает
    // то же приглашение поверх текущего экрана.
    upsertInvitation(payload);

    var toast = {
      id: id,
      projectId: Number(payload.projectId) || 0,
      projectName: String(payload.projectName || ""),
      projectPic:
        typeof payload.projectPic === "string" ? payload.projectPic : "",
      inviterName: String(payload.inviterName || ""),
    };

    setToasts(function (prev) {
      var without = prev.filter(function (item) {
        return item.id !== id;
      });
      return [toast].concat(without).slice(0, MAX_TOASTS);
    });

    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
    }

    timersRef.current[id] = setTimeout(function () {
      dismiss(id);
    }, TOAST_TTL);
  });

  return { toasts: toasts, dismiss: dismiss };
}
