import React from "react";
import { Link } from "react-router-dom";
import AuthImageRotator from "./AuthImageRotator";
import AuthLanguageSwitcher from "./AuthLanguageSwitcher";

export default function AuthLayout({ children, embedded = false, logoHref }) {
  const logo = (
    <img
      src={`${import.meta.env.BASE_URL}images/branzy_logo.png`}
      alt="Branzy"
      className="h-16 w-16 rounded-2xl object-cover"
    />
  );

  const form = (
    <div className="mx-auto w-full max-w-[400px]">
      <header className="relative z-10 mb-9 flex items-start justify-between gap-3 sm:mb-10">
        {logoHref ? <Link to={logoHref} className="rounded-2xl">{logo}</Link> : logo}
        <AuthLanguageSwitcher />
      </header>
      {children}
    </div>
  );

  if (embedded) return <div className="w-full text-[#24232d]">{form}</div>;

  return (
    <main className="grid min-h-dvh bg-white text-[#24232d] lg:grid-cols-2">
      <div className="px-6 py-8 sm:px-10 lg:flex lg:items-center lg:py-12">
        <div className="w-full lg:min-h-[590px]">{form}</div>
      </div>
      <div className="hidden lg:sticky lg:top-0 lg:block lg:h-dvh lg:p-4">
        <div className="h-full overflow-hidden rounded-[1.75rem]">
          <AuthImageRotator />
        </div>
      </div>
    </main>
  );
}
