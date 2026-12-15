import React from "react";
import InViewStart from "./InViewStart";

export default function RevealOnView(props) {
  const {
    children,
    once = true,
    threshold = 0.35,
    rootMargin = "0px 0px -10% 0px",
    delayMs = 0,
    className = "",
  } = props;

  return (
    <InViewStart once={once} threshold={threshold} rootMargin={rootMargin}>
      {(active) => (
        <div
          className={
            className +
            " transform-gpu transition-all duration-700 ease-out will-change-transform " +
            (active ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4")
          }
          style={{
            transitionDelay: active ? delayMs + "ms" : "0ms",
          }}
        >
          {children}
        </div>
      )}
    </InViewStart>
  );
}
