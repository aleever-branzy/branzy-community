import React, { useEffect, useState } from "react";

export default function MobileChatSheet(props) {
  const isOpen = props.isOpen === true;
  const onClose = typeof props.onClose === "function" ? props.onClose : null;
  const [mounted, setMounted] = useState(isOpen);
  const [visible, setVisible] = useState(false);

  useEffect(
    function () {
      var raf1 = null;
      var raf2 = null;

      if (isOpen) {
        setMounted(true);
        raf1 = requestAnimationFrame(function () {
          raf2 = requestAnimationFrame(function () {
            setVisible(true);
          });
        });
      } else {
        setVisible(false);
      }

      return function () {
        if (raf1) cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    },
    [isOpen],
  );

  useEffect(
    function () {
      if (!mounted) return;

      function onKeyDown(event) {
        if (event.key === "Escape" && onClose) {
          onClose();
        }
      }

      window.addEventListener("keydown", onKeyDown);
      return function () {
        window.removeEventListener("keydown", onKeyDown);
      };
    },
    [mounted, onClose],
  );

  if (!mounted) return null;

  return (
    <div
      className={[
        "fixed inset-0 z-[9999] flex items-end bg-black/60 backdrop-blur-[1px]",
        "transition-opacity duration-300",
        visible ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none",
      ].join(" ")}
      onClick={function () {
        if (onClose) onClose();
      }}
      onTransitionEnd={function (event) {
        if (event.target !== event.currentTarget) return;
        if (!isOpen) {
          setMounted(false);
        }
      }}
      aria-hidden={!visible}
    >
      <div
        className={[
          "flex h-full w-full min-h-0 flex-col overflow-hidden",
          "bg-white shadow-2xl dark:bg-gray-900",
          "transform-gpu transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)]",
          visible ? "translate-y-0" : "translate-y-full",
        ].join(" ")}
        onClick={function (event) {
          event.stopPropagation();
        }}
      >
        {props.children}
      </div>
    </div>
  );
}
