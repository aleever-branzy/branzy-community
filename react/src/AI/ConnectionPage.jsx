import React from "react";
import "./connection-page.css";

export default function ConnectionPage({ title, description, contentRef, className, children }) {
  return (
    <div className={`ai-connection-page min-h-full w-full px-6 sm:px-9 ${className}`}>
      <div className="ai-connection-content mx-auto w-full max-w-[860px]" ref={contentRef}>
        <section className="ai-connection-hero">
          <h1>{title}</h1>
          <p>{description}</p>
        </section>
        {children}
      </div>
    </div>
  );
}
