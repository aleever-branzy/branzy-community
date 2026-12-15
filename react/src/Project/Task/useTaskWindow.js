import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { closeOpenTask } from "./openTasksStore";
import { getTaskAncestors } from "./useOpenTask";

const ANIMATION_MS = 300;
let openedTaskShellsCount = 0;
let previousBodyOverflow = "";

function lockTaskShellBodyScroll() {
  if (openedTaskShellsCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  openedTaskShellsCount += 1;
  return () => {
    openedTaskShellsCount -= 1;
    if (openedTaskShellsCount === 0) {
      document.body.style.overflow = previousBodyOverflow;
    }
  };
}

export default function useTaskWindow({ taskId, active, expanded, disableEscapeClose }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [entered, setEntered] = useState(false);
  const [exited, setExited] = useState(!expanded);
  const [exitAction, setExitAction] = useState(null);
  const windowStateRef = useRef(null);
  const pendingCloseRef = useRef(false);
  const finishedExitRef = useRef(false);

  useLayoutEffect(() => {
    windowStateRef.current = { active, expanded };
    return () => { windowStateRef.current = null; };
  }, [active, expanded]);

  useEffect(() => {
    if (!expanded) {
      setEntered(false);
      const timer = setTimeout(() => setExited(true), ANIMATION_MS + 50);
      return () => clearTimeout(timer);
    }

    setExited(false);
    const unlock = lockTaskShellBodyScroll();
    let secondFrame;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      unlock();
    };
  }, [expanded]);

  useEffect(() => {
    finishedExitRef.current = false;
    if (!active) {
      setExitAction(null);
    } else if (pendingCloseRef.current) {
      pendingCloseRef.current = false;
      setExitAction("close");
    }
  }, [active]);

  const minimizeTaskModal = useCallback(() => {
    if (windowStateRef.current?.active) setExitAction((action) => action || "minimize");
  }, []);

  const closeTaskModal = useCallback(() => {
    const state = windowStateRef.current;
    if (!state) return;
    if (state.active) {
      setExitAction("close");
    } else if (state.expanded) {
      // An ancestor may be deleted while its child is open. Leave the child in place.
      pendingCloseRef.current = true;
    } else {
      closeOpenTask(taskId);
    }
  }, [taskId]);

  const finishExit = useCallback(() => {
    if (!active || !exitAction || finishedExitRef.current) return;
    finishedExitRef.current = true;

    if (getTaskAncestors(location.state).length > 0) {
      navigate(-1);
    } else {
      const search = new URLSearchParams(location.search);
      search.delete("task");
      search.delete("taskChat");
      search.delete("taskRepeats");
      document.title = "Branzy";
      navigate({ pathname: location.pathname, search: search.toString(), hash: location.hash }, { replace: true });
    }
    if (exitAction === "close") closeOpenTask(taskId);
  }, [active, exitAction, location, navigate, taskId]);

  useEffect(() => {
    if (!active || !exitAction) return;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(finishExit, reducedMotion ? 0 : ANIMATION_MS + 40);
    return () => clearTimeout(timer);
  }, [active, exitAction, finishExit]);

  useEffect(() => {
    if (!active || disableEscapeClose) return;
    const onKey = (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) minimizeTaskModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, disableEscapeClose, minimizeTaskModal]);

  return {
    visible: entered && !(active && exitAction),
    hiddenFromView: !expanded && exited,
    minimizeTaskModal,
    closeTaskModal,
    onModalTransitionEnd(event) {
      if (event.target === event.currentTarget) finishExit();
    },
  };
}
