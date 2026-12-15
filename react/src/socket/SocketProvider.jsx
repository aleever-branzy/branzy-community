import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import io from "socket.io-client";
import axios from "axios";
import { desktop, isDesktop } from "../desktop/desktopBridge";

export const SocketContext = createContext(null);

function getCookie(name) {
  if (typeof document === "undefined") return null;
  var value = "; " + document.cookie;
  var parts = value.split("; " + name + "=");
  if (parts.length === 2) {
    return parts.pop().split(";").shift();
  }
  return null;
}

export function SocketProvider({ host, children, showSnackbar, t }) {
  const socketRef = useRef(null);
  const heartbeatTimerRef = useRef(null);
  const heartbeatInFlightRef = useRef(false);
  const heartbeatPromiseRef = useRef(null);
  const lastHeartbeatOkRef = useRef(Date.now());
  const restartCooldownRef = useRef(0);
  const restartingRef = useRef(false);
  const recoveryPromiseRef = useRef(null);
  const lastRecoveryAtRef = useRef(0);
  const healthyRef = useRef(false);

  // ✅ UI state (минимум, чтобы не триггерить лишние ререндеры)
  const [connected, setConnected] = useState(false);
  const [healthy, setHealthy] = useState(false);
  const [socketId, setSocketId] = useState(null);
  const [recoveryEpoch, setRecoveryEpoch] = useState(0);
  const [showSocketAlert, setShowSocketAlert] = useState(false);
  const [socketAlertInfo, setSocketAlertInfo] = useState("");

  // ✅ refs for stable callbacks
  const snackbarRef = useRef(showSnackbar || function () {});
  const tRef = useRef(
    t ||
      function (x) {
        return x;
      },
  );

  useEffect(() => {
    snackbarRef.current = showSnackbar || function () {};
  }, [showSnackbar]);

  useEffect(() => {
    tRef.current =
      t ||
      function (x) {
        return x;
      };
  }, [t]);

  // ---- token manager ----
  const tokenStateRef = useRef({ current: null, refreshing: null });

  async function refreshAccessToken() {
    if (isDesktop) {
      var desktopToken = await desktop.auth.refresh();
      tokenStateRef.current.current = desktopToken;
      return desktopToken;
    }
    var csrfRefresh = getCookie("csrf_refresh_token");
    var headers = {};
    if (csrfRefresh) headers["X-CSRF-TOKEN"] = csrfRefresh;

    var response = await axios.get(host + "/api/refresh_token", {
      withCredentials: true,
      headers: headers,
    });

    var access_token =
      response && response.data ? response.data.access_token : null;
    tokenStateRef.current.current = access_token;
    return access_token;
  }

  function getFreshToken(force) {
    var ts = tokenStateRef.current;
    if (!force && ts.current) return Promise.resolve(ts.current);
    if (ts.refreshing) return ts.refreshing;
    // важный момент: если force=true, сбрасываем current
    if (force) ts.current = null;
    ts.refreshing = refreshAccessToken().finally(function () {
      tokenStateRef.current.refreshing = null;
    });
    return ts.refreshing;
  }

  function stopHeartbeat() {
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
  }

  function heartbeatPing() {
    pingOnce(8000).then(function (ok) {
      if (!ok) restartSocket("heartbeat_failed");
    });
  }

  // This is an application-level probe, not merely a Socket.IO transport check.
  // Keep it side-effect free: callers may share the same in-flight promise, and
  // recovery must not depend on which caller happened to start the probe first.
  function pingOnce(timeoutMs) {
    const s = socketRef.current;
    if (!s || !s.connected) return Promise.resolve(false);
    if (heartbeatPromiseRef.current) return heartbeatPromiseRef.current;

    heartbeatInFlightRef.current = true;

    const promise = new Promise(function (resolve) {
      let done = false;
      const tmr = setTimeout(function () {
        if (done) return;
        done = true;
        resolve(false);
      }, timeoutMs);

      try {
        s.emit("ping_app", {}, function (ack) {
          if (done) return;
          done = true;
          clearTimeout(tmr);
          var ok = Boolean(
            ack && ack.status === "ok" && ack.authenticated === true,
          );
          if (ok) lastHeartbeatOkRef.current = Date.now();
          resolve(ok);
        });
      } catch (e) {
        if (done) return;
        done = true;
        clearTimeout(tmr);
        resolve(false);
      }
    }).finally(function () {
      heartbeatInFlightRef.current = false;
      heartbeatPromiseRef.current = null;
    });

    heartbeatPromiseRef.current = promise;
    return promise;
  }

  const checkHeartbeat = useCallback(function (opts) {
    opts = opts || {};
    var timeoutMs =
      typeof opts.timeoutMs === "number" ? opts.timeoutMs : 6000;
    return pingOnce(timeoutMs);
  }, []);

  const waitForConnect = useCallback(function (s, timeoutMs) {
    if (s && s.connected) return Promise.resolve(true);

    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(finish, timeoutMs || 12000, false);

      function cleanup() {
        clearTimeout(timer);
        try {
          s.off("connect", onConnect);
          s.off("connect_error", onConnectError);
        } catch (e) {}
      }

      function finish(ok) {
        if (done) return;
        done = true;
        cleanup();
        resolve(ok);
      }

      function onConnect() {
        finish(true);
      }

      function onConnectError() {
        finish(false);
      }

      try {
        s.once("connect", onConnect);
        s.once("connect_error", onConnectError);
      } catch (e) {
        finish(false);
      }
    });
  }, []);

  const reconnectWithFreshToken = useCallback(
    async function () {
      var s = socketRef.current;
      if (!s) return false;

      var fresh = await getFreshToken(true);
      if (!fresh || socketRef.current !== s) return false;

      s.auth = { token: fresh };
      try {
        if (s.connected) s.disconnect();
        s.connect();
      } catch (e) {
        return false;
      }

      return waitForConnect(s, 12000);
    },
    [waitForConnect],
  );

  // The only owner of browser-resume recovery. It deliberately serializes
  // visibility/focus/online/pageshow storms into one probe/reconnect sequence.
  const recover = useCallback(
    function (reason, options) {
      options = options || {};
      if (recoveryPromiseRef.current) return recoveryPromiseRef.current;

      var now = Date.now();
      if (!options.force && now - lastRecoveryAtRef.current < 1000) {
        return Promise.resolve(healthyRef.current);
      }
      lastRecoveryAtRef.current = now;

      var recovery = (async function () {
        var s = socketRef.current;
        if (!s) return false;

        var ok =
          !options.force && s.connected ? await pingOnce(4000) : false;

        if (!ok) {
          healthyRef.current = false;
          setHealthy(false);
          var cooldownNow = Date.now();
          if (cooldownNow < restartCooldownRef.current) return false;
          restartCooldownRef.current = cooldownNow + 3000;

          try {
            ok = await reconnectWithFreshToken();
          } catch (e) {
            ok = false;
          }
        }

        if (!ok) {
          setShowSocketAlert(true);
          setSocketAlertInfo(tRef.current("project.socket.status.reauthRequired"));
          return false;
        }

        healthyRef.current = true;
        setHealthy(true);
        // Consumers use this epoch to idempotently restore server-side rooms
        // and then reconcile their REST snapshots after every browser resume.
        setRecoveryEpoch(function (prev) {
          return prev + 1;
        });
        return true;
      })().finally(function () {
        recoveryPromiseRef.current = null;
      });

      recoveryPromiseRef.current = recovery;
      return recovery;
    },
    [reconnectWithFreshToken],
  );

  function restartSocket(reason) {
    if (restartingRef.current) return;
    restartingRef.current = true;
    void recover(reason, { force: true }).finally(function () {
      restartingRef.current = false;
    });
  }

  function startHeartbeat() {
    stopHeartbeat();
    if (typeof document === "undefined") return;

    heartbeatTimerRef.current = setInterval(function () {
      if (document.visibilityState !== "visible") return;
      if (heartbeatInFlightRef.current) return;
      heartbeatPing();
    }, 5000);
  }

  // subscriptions that can be registered before socket is ready
  const pendingSubsRef = useRef([]);

  function attachPendingSubs(s) {
    const pending = pendingSubsRef.current || [];
    if (!pending.length) return;
    pending.forEach(function (sub) {
      try {
        s.on(sub.eventName, sub.handler);
      } catch (e) {}
    });
  }

  // ✅ create socket ONCE
  useEffect(() => {
    let destroyed = false;

    async function init() {
      try {
        const token = await getFreshToken();
        if (destroyed) return;

        const s = io(host, {
          path: "/socket.io",
          transports: ["websocket", "polling"],
          autoConnect: false,
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 800,
          reconnectionDelayMax: 15000,
          randomizationFactor: 0.5,
          timeout: 10000,
          auth: { token: token },
        });

        socketRef.current = s;

        // attach pre-registered handlers immediately
        attachPendingSubs(s);

        // базовые события
        s.on("connect", function () {
          setConnected(true);
          healthyRef.current = true;
          setHealthy(true);
          setSocketId(s.id || null);
          setShowSocketAlert(false);
          setSocketAlertInfo("");
        });

        s.on("disconnect", function () {
          setConnected(false);
          healthyRef.current = false;
          setHealthy(false);
          setSocketId(null);
        });

        // token expired -> refresh -> reconnect
        s.on("connect_error", function (err) {
          var errMessage = (err && (err.message || err.toString())) || "";
          var errData = (err && err.data) || null;
          var raw = (errData || errMessage || "").toString().toLowerCase();

          var isTokenExpired =
            errMessage === "token_expired" ||
            (errData && errData.code === "token_expired") ||
            raw.indexOf("token_expired") >= 0;

          if (!isTokenExpired) return;

          tokenStateRef.current.current = null;
          void recover("token_expired", { force: true });
        });

        s.connect();
      } catch (e) {
        setShowSocketAlert(true);
        setSocketAlertInfo(
          tRef.current("project.socket.status.reauthRequired"),
        );
      }
    }

    init();

    return () => {
      destroyed = true;
      if (socketRef.current) {
        try {
          socketRef.current.off();
          socketRef.current.close();
        } catch (e) {}
      }
      stopHeartbeat();
      heartbeatInFlightRef.current = false;
      heartbeatPromiseRef.current = null;
      socketRef.current = null;
      setConnected(false);
      healthyRef.current = false;
      setHealthy(false);
      setSocketId(null);
      setShowSocketAlert(false);
      setSocketAlertInfo("");
    };
  }, [host, recover]);

  useEffect(() => {
    if (connected) {
      startHeartbeat();
    } else {
      stopHeartbeat();
    }
  }, [connected]);

  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined") {
      return undefined;
    }

    function canRecover() {
      return document.visibilityState === "visible" && navigator.onLine !== false;
    }

    function onVisibilityChange() {
      if (canRecover()) void recover("visibility");
    }

    function onFocus() {
      if (canRecover()) void recover("focus");
    }

    function onOnline() {
      if (document.visibilityState === "visible") void recover("online");
    }

    function onPageShow(event) {
      if (event && event.persisted && canRecover()) void recover("pageshow");
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    window.addEventListener("pageshow", onPageShow);
    return function () {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [recover]);

  const emit = useCallback((eventName, payload, ackCb) => {
    const s = socketRef.current;
    if (!s) return false;

    try {
      if (typeof ackCb === "function") {
        s.emit(eventName, payload, ackCb);
      } else {
        s.emit(eventName, payload);
      }
      return true;
    } catch (e) {
      return false;
    }
  }, []);

  const emitSafe = useCallback((eventName, payload, ackCb, opts) => {
    if (typeof ackCb === "object" && !opts) {
      opts = ackCb;
      ackCb = null;
    }

    opts = opts || {};

    var timeoutMs = typeof opts.timeoutMs === "number" ? opts.timeoutMs : 12000;
    var requireConnection =
      typeof opts.requireConnection === "boolean"
        ? opts.requireConnection
        : true;

    var msgs = opts.messages || {};
    var onTimeout =
      typeof opts.onTimeout === "function" ? opts.onTimeout : null;
    var onNoConnection =
      typeof opts.onNoConnection === "function" ? opts.onNoConnection : null;
    var onEmitError =
      typeof opts.onEmitError === "function" ? opts.onEmitError : null;

    var msgNoConnection =
      typeof msgs.noConnection === "string"
        ? msgs.noConnection
        : tRef.current("project.socket.status.noConnection");

    var msgTimeout =
      typeof msgs.timeout === "string"
        ? msgs.timeout
        : tRef.current("project.socket.status.serverNotResponding");

    var msgEmitError =
      typeof msgs.emitError === "string"
        ? msgs.emitError
        : tRef.current("project.socket.status.emitError");

    var s = socketRef.current;

    if (!s || !s.connected) {
      if (requireConnection) {
        snackbarRef.current(msgNoConnection, "warning");
      }
      if (onNoConnection) {
        onNoConnection();
      }
      return false;
    }

    if (typeof ackCb !== "function") {
      try {
        s.emit(eventName, payload);
        return true;
      } catch (e) {
        snackbarRef.current(msgEmitError, "warning");
        if (onEmitError) {
          onEmitError(e);
        }
        return false;
      }
    }

    var done = false;

    var tmr = setTimeout(function () {
      if (done) return;
      done = true;
      snackbarRef.current(msgTimeout, "warning");
      if (onTimeout) {
        onTimeout();
      }
    }, timeoutMs);

    try {
      s.emit(eventName, payload, function (ack) {
        if (done) return;
        done = true;
        clearTimeout(tmr);
        ackCb(ack);
      });
      return true;
    } catch (e) {
      if (done) return false;
      done = true;
      clearTimeout(tmr);
      snackbarRef.current(msgEmitError, "warning");
      if (onEmitError) {
        onEmitError(e);
      }
      return false;
    }
  }, []);

  // ✅ stable subscribe helper
  const on = useCallback((eventName, handler) => {
    if (typeof handler !== "function") return function () {};

    const s = socketRef.current;

    // socket already exists
    if (s) {
      s.on(eventName, handler);
      return function () {
        try {
          s.off(eventName, handler);
        } catch (e) {}
      };
    }

    // socket not ready yet -> store, then attach later
    const entry = { eventName: eventName, handler: handler };
    pendingSubsRef.current = (pendingSubsRef.current || []).concat(entry);

    return function () {
      pendingSubsRef.current = (pendingSubsRef.current || []).filter(
        function (x) {
          return !(x.eventName === eventName && x.handler === handler);
        },
      );

      const s2 = socketRef.current;
      if (s2) {
        try {
          s2.off(eventName, handler);
        } catch (e) {}
      }
    };
  }, []);

  const handleSocketDisconnect = useCallback(() => {
    return recover("manual", { force: true });
  }, [recover]);

  const value = useMemo(() => {
    return {
      socketRef: socketRef,
      connected: connected,
      healthy: healthy,
      socketId: socketId,
      recoveryEpoch: recoveryEpoch,
      showSocketAlert: showSocketAlert,
      socketAlertInfo: socketAlertInfo,
      handleSocketDisconnect: handleSocketDisconnect,
      emit: emit,
      emitSafe: emitSafe,
      checkHeartbeat: checkHeartbeat,
      recover: recover,
      on: on,
    };
  }, [
    connected,
    healthy,
    socketId,
    recoveryEpoch,
    showSocketAlert,
    socketAlertInfo,
    handleSocketDisconnect,
    emit,
    emitSafe,
    checkHeartbeat,
    recover,
    on,
  ]);

  return (
    <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
  );
}
