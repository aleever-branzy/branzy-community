import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useCall } from "./CallContext";

/**
 * /web_app/call/<key> у авторизованного пользователя: открывает экран входа и
 * оставляет его в разделе видеозвонков.
 */
export default function CallDeepLinkRoute() {
  const { roomKey } = useParams();
  const { openCall } = useCall();
  const navigate = useNavigate();

  useEffect(
    function () {
      if (roomKey) openCall({ roomKey: roomKey });
      navigate("/web_app/calls", { replace: true });
    },
    [roomKey, openCall, navigate],
  );

  return null;
}
