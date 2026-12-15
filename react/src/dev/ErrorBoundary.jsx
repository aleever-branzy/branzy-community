import React from "react";
import { useTranslation } from "react-i18next";
import Button from "../Components/Button";

class ErrorBoundaryInner extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
    this.reloadPage = this.reloadPage.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("ErrorBoundary caught:", error, info);
  }

  reloadPage() {
    window.location.reload();
  }

  render() {
    const { t } = this.props;
    if (!this.state.error) return this.props.children;

    // Стек нужен только разработчику: в консоль он уже ушёл из
    // componentDidCatch, в интерфейсе показываем его лишь в dev-сборке.
    const stackText = String(
      (this.state.error && this.state.error.stack) || this.state.error,
    );

    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-slate-50 px-4 py-8 transition-colors duration-300 dark:bg-gray-900">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm transition-colors duration-300 dark:border-gray-700 dark:bg-gray-800">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-200">
            {t("dev.errorBoundary.header.title", "Something went wrong")}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {t(
              "dev.errorBoundary.content.description",
              "The app could not display this page. Reloading usually helps; your data is safe.",
            )}
          </p>

          <Button
            className="mt-5 w-full"
            rounded="lg"
            onClick={this.reloadPage}
          >
            {t("dev.errorBoundary.actions.reload", "Reload page")}
          </Button>

          {import.meta.env.DEV ? (
            <details className="mt-4 text-left">
              <summary className="cursor-pointer text-xs text-slate-500 dark:text-slate-400">
                {t(
                  "dev.errorBoundary.details.summary",
                  "Developer details",
                )}
              </summary>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-gray-200 bg-slate-50 p-3 text-xs text-red-700 dark:border-gray-700 dark:bg-gray-900 dark:text-red-400">
                {stackText}
              </pre>
            </details>
          ) : null}
        </div>
      </div>
    );
  }
}

export default function ErrorBoundary(props) {
  const { t } = useTranslation();
  return <ErrorBoundaryInner {...props} t={t} />;
}
