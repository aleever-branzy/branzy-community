import React, { useState, useRef, useEffect } from "react";
import { FiPlusCircle } from "react-icons/fi";
import { MdAdd, MdTableChart } from "react-icons/md";
import { PlusIcon } from "@heroicons/react/24/outline";
import { useTranslation } from "react-i18next";
import ModalView from "../Components/ModalView";
import AutoResizeTextarea from "../Components/AutoResizeTextarea";
import Button from "../Components/Button";
import ImportModal from "../Import/ImportModal";

function SparkIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        d="M11.8525 4.21651L11.7221 3.2387C11.6906 3.00226 11.4889 2.82568 11.2504 2.82568C11.0118 2.82568 10.8102 3.00226 10.7786 3.23869L10.6483 4.21651C10.2658 7.0847 8.00939 9.34115 5.14119 9.72358L4.16338 9.85396C3.92694 9.88549 3.75037 10.0872 3.75037 10.3257C3.75037 10.5642 3.92694 10.7659 4.16338 10.7974L5.14119 10.9278C8.00938 11.3102 10.2658 13.5667 10.6483 16.4349L10.7786 17.4127C10.8102 17.6491 11.0118 17.8257 11.2504 17.8257C11.4889 17.8257 11.6906 17.6491 11.7221 17.4127L11.8525 16.4349C12.2349 13.5667 14.4913 11.3102 17.3595 10.9278L18.3374 10.7974C18.5738 10.7659 18.7504 10.5642 18.7504 10.3257C18.7504 10.0872 18.5738 9.88549 18.3374 9.85396L17.3595 9.72358C14.4913 9.34115 12.2349 7.0847 11.8525 4.21651Z"
        fill="currentColor"
      />
      <path
        d="M4.6519 14.7568L4.82063 14.2084C4.84491 14.1295 4.91781 14.0757 5.00037 14.0757C5.08292 14.0757 5.15582 14.1295 5.1801 14.2084L5.34883 14.7568C5.56525 15.4602 6.11587 16.0108 6.81925 16.2272L7.36762 16.3959C7.44652 16.4202 7.50037 16.4931 7.50037 16.5757C7.50037 16.6582 7.44652 16.7311 7.36762 16.7554L6.81926 16.9241C6.11587 17.1406 5.56525 17.6912 5.34883 18.3946L5.1801 18.9429C5.15582 19.0218 5.08292 19.0757 5.00037 19.0757C4.91781 19.0757 4.84491 19.0218 4.82063 18.9429L4.65191 18.3946C4.43548 17.6912 3.88486 17.1406 3.18147 16.9241L2.63311 16.7554C2.55421 16.7311 2.50037 16.6582 2.50037 16.5757C2.50037 16.4931 2.55421 16.4202 2.63311 16.3959L3.18148 16.2272C3.88486 16.0108 4.43548 15.4602 4.6519 14.7568Z"
        fill="currentColor"
      />
    </svg>
  );
}

// С чего начать проект: пустой или перенос задач из CSV (в том числе выгрузок Asana и Jira).
const START_OPTIONS = [
  {
    id: "empty",
    Icon: MdAdd,
    key: "taskImport.startEmpty",
    label: "Empty project",
    hintKey: "taskImport.startEmptyHint",
    hint: "Start from a clean board",
  },
  {
    id: "import",
    Icon: MdTableChart,
    key: "taskImport.fromCsv",
    label: "Import from CSV",
    hintKey: "taskImport.fromCsvHint",
    hint: "Migrate from Asana / Jira",
  },
];

function StepDots(props) {
  const step = props.step;
  const total = props.total || 2;

  return (
    <div
      className="mt-6 mb-6 flex items-center justify-center gap-2"
      aria-label="Progress"
    >
      {Array.from({ length: total }).map(function (_, i) {
        const active = i === step;
        return (
          <span
            key={i}
            className={[
              "h-2 w-2 rounded-full transition",
              active
                ? "bg-indigo-600 dark:bg-indigo-400"
                : "bg-gray-300 dark:bg-gray-700",
            ].join(" ")}
            aria-hidden="true"
          />
        );
      })}
    </div>
  );
}

export default function AddProject(props) {
  const { t } = useTranslation();

  const [showModal, setShowModal] = useState(false);
  const [isEmptyProject, setIsEmptyProject] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [step, setStep] = useState(0);

  const [projectName, setProjectName] = useState("");
  const [businessContext, setBusinessContext] = useState("");

  const isLoading = props.isLoading === true;

  const openerRef = useRef(null);
  const nameInputRef = useRef(null);
  const descRef = useRef(null);

  function resetForm() {
    setIsEmptyProject(false);
    setStep(0);
    setProjectName("");
    setBusinessContext("");
  }

  function openModal() {
    if (isLoading) return;
    setShowModal(true);
  }

  function requestCloseModal() {
    if (isLoading) return;
    setShowModal(false);
    resetForm();

    if (openerRef.current) {
      try {
        openerRef.current.focus();
      } catch (e) {}
    }
  }

  useEffect(() => {
    if (!showModal) return;

    if (step === 0 && nameInputRef.current) {
      nameInputRef.current.focus();
    }
    if (step === 1 && descRef.current) {
      descRef.current.focus();
    }
  }, [showModal, isEmptyProject, step]);

  function canGoNext() {
    if (step === 0) return projectName.trim() !== "";
    return true;
  }

  function canCreate() {
    return projectName.trim() !== "";
  }

  const totalSteps = 2;

  function goNext() {
    if (isLoading) return;
    if (!canGoNext()) return;
    setStep(function (s) {
      return Math.min(totalSteps - 1, s + 1);
    });
  }

  function goBack() {
    if (isLoading) return;
    if (step === 0) {
      setIsEmptyProject(false);
      return;
    }
    setStep(function (s) {
      return Math.max(0, s - 1);
    });
  }

  async function submit(options) {
    if (isLoading) return;
    if (!canCreate()) return;

    const skipContext = options && options.skipContext === true;
    const context = skipContext ? "" : businessContext.trim();

    const payload = {
      name: projectName.trim(),
    };
    if (context !== "") {
      payload.business_context = context;
    }

    if (typeof props.createProjectEvent !== "function") return;

    try {
      await props.createProjectEvent(payload);
      setShowModal(false);
      resetForm();

      if (openerRef.current) {
        try {
          openerRef.current.focus();
        } catch (e) {}
      }
    } catch (e) {
      // parent shows snackbar; keep modal open
    }
  }

  function chooseStart(id) {
    if (id === "empty") {
      setIsEmptyProject(true);
      return;
    }
    setShowModal(false);
    resetForm();
    setShowImport(true);
  }

  function StepTitle() {
    if (step === 0) return t("projectList.modal.nameTitle", "What should we call the project?");
    return t("projectList.modal.descriptionTitle", "Briefly describe the project");
  }

  function StepBody() {
    if (step === 0) {
      return (
        <div className="mt-2 w-full">
          <AutoResizeTextarea
            ref={nameInputRef}
            placeholder={t("projectList.modal.namePlaceholder", "Enter a name...")}
            maxRows={4}
            minRows={2}
            value={projectName}
            onChange={function (e) {
              setProjectName(e);
            }}
          />
        </div>
      );
    }

    return (
      <div className="mt-2 w-full">
        <AutoResizeTextarea
          ref={descRef}
          placeholder={t("projectList.modal.descriptionPlaceholder", "For example: launch ad campaigns for several brands, produce content, and coordinate creative approvals")}
          maxRows={5}
          minRows={3}
          value={businessContext}
          onChange={function (value) {
            setBusinessContext(value);
          }}
        />
        <span className="mt-5 block text-xs text-gray-600 dark:text-slate-400">
          {t("projectList.modal.descriptionHelp", "The system will use this description to build the most suitable project columns.")}
        </span>
      </div>
    );
  }

  // Кнопки визарда в footer ModalView (рядом со стандартной "Close")
  const wizardFooter = (
    <div className="flex items-center gap-3">
        <button
          type="button"
          className="
            cursor-pointer inline-flex items-center rounded-2xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700
            transition hover:bg-gray-50 active:scale-[0.99]
            disabled:cursor-not-allowed disabled:opacity-50
            dark:border-gray-700 dark:bg-gray-900 dark:text-slate-300 dark:hover:bg-slate-800
          "
          onClick={goBack}
          disabled={isLoading}
        >
          Назад
        </button>

      {step < totalSteps - 1 ? (
        <button
          type="button"
          className="
            cursor-pointer inline-flex items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white
            transition hover:bg-indigo-700 active:scale-[0.99]
            disabled:cursor-not-allowed disabled:opacity-50
            dark:bg-indigo-500 dark:hover:bg-indigo-600
          "
          onClick={goNext}
          disabled={!canGoNext() || isLoading}
          title={!canGoNext() ? "Заполните текущий шаг" : ""}
        >
          Далее
        </button>
      ) : (
        <React.Fragment>
          <button
            type="button"
            className="
              cursor-pointer inline-flex items-center rounded-2xl px-4 py-2 text-sm font-medium text-gray-600
              transition hover:bg-gray-50 active:scale-[0.99]
              disabled:cursor-not-allowed disabled:opacity-50
              dark:text-slate-400 dark:hover:bg-slate-800
            "
            onClick={function () {
              submit({ skipContext: true });
            }}
            disabled={!canCreate() || isLoading}
          >
            {t("projectList.modal.skip", "Skip")}
          </button>

          <button
            type="button"
            className="
    cursor-pointer inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white
    transition hover:bg-indigo-700 active:scale-[0.99]
    disabled:cursor-not-allowed disabled:opacity-50
    dark:bg-indigo-500 dark:hover:bg-indigo-600
  "
          onClick={function () {
            submit();
          }}
          disabled={!canCreate() || isLoading}
          title={!canCreate() ? t("projectList.modal.createDisabled", "Enter a project name") : ""}
        >
          {isLoading ? (
            <span
              className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
              aria-hidden="true"
            />
          ) : (
            <SparkIcon />
          )}

          {isLoading ? "Создание..." : t("projectList.modal.create", "Create")}
        </button>
        </React.Fragment>
      )}
    </div>
  );

  const openerClassName = [
    "group isolate relative overflow-hidden",
    "focus:outline-none",
    "transition-colors duration-150",
    "hover:border-slate-400/70 focus-visible:ring-2 focus-visible:ring-indigo-500/60",
    isLoading ? "cursor-not-allowed opacity-60" : "cursor-pointer",
    typeof props.className === "string" && props.className.trim() !== ""
      ? props.className
      : [
          "rounded-2xl border border-dashed border-slate-300 bg-slate-50",
          "dark:border-white/15 dark:bg-white/[0.02]",
        ].join(" "),
  ].join(" ");

  const isButtonVariant = props.variant === "button";

  return (
    <React.Fragment>
      {props.variant === "icon" ? (
        <button
          type="button"
          ref={openerRef}
          onClick={openModal}
          disabled={isLoading}
          aria-haspopup="dialog"
          aria-expanded={showModal ? "true" : "false"}
          aria-label={t("navigation.leftMenu.projects.create", "Create project")}
          title={t("navigation.leftMenu.projects.create", "Create project")}
          className="rounded-md p-1 text-slate-400 transition hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <PlusIcon className="h-5 w-5" aria-hidden="true" />
        </button>
      ) : isButtonVariant ? (
        <Button
          ref={openerRef}
          variant="primary"
          onClick={openModal}
          disabled={isLoading}
          aria-haspopup="dialog"
          aria-expanded={showModal ? "true" : "false"}
          className={props.className}
        >
          {t("projectList.addProject", "Добавить проект")}
        </Button>
      ) : (
      <button
        type="button"
        ref={openerRef}
        className={[
          openerClassName,
          typeof props.triggerClassName === "string" ? props.triggerClassName : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={openModal}
        aria-haspopup="dialog"
        aria-expanded={showModal ? "true" : "false"}
        disabled={isLoading}
        {...(props.triggerProps || {})}
      >
        <div className="relative z-10 flex min-h-[96px] flex-col items-center justify-center gap-3 px-4 py-4 text-center sm:min-h-[100px]">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white/70 text-slate-400 transition-colors duration-200 group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-indigo-600 dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-400 dark:group-hover:border-indigo-400/30 dark:group-hover:bg-white/10 dark:group-hover:text-indigo-200">
            <FiPlusCircle className="h-5 w-5" />
          </span>
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 transition-colors duration-200 dark:text-slate-100 sm:text-base">
              {t("projectList.trigger.title", "Create a new project")}
            </h2>
          </div>
        </div>
      </button>
      )}

      {showModal ? (
        <ModalView
          title={t("projectList.modal.title", "Create project")}
          footer={isEmptyProject ? wizardFooter : null}
          closeOnBackdrop={!isLoading}
          stickyFooter={true}
          variant="auto"
          smWidth="48rem"
          onClose={function () {
            // ModalView вызывает onClose ПОСЛЕ анимации
            requestCloseModal();
          }}
        >
          {isEmptyProject ? (
            <React.Fragment>
              <div className="pb-2">
                <p className="mt-1 text-sm text-gray-700 dark:text-slate-200">
                  {StepTitle()}
                </p>
              </div>

              <div>{StepBody()}</div>
              <StepDots step={step} total={totalSteps} />
            </React.Fragment>
          ) : (
            <div className="mx-auto grid max-w-sm grid-cols-2 gap-3">
              {START_OPTIONS.map(function (option) {
                return (
                  <Button
                    key={option.id}
                    variant="tile"
                    layout="stacked"
                    size="tile"
                    rounded="xl"
                    className="aspect-square !gap-3"
                    onClick={function () { chooseStart(option.id); }}
                  >
                    <option.Icon className="h-12 w-12" aria-hidden="true" />
                    <span className="flex flex-col gap-0.5">
                      <span className="text-base font-semibold leading-tight">{t(option.key, option.label)}</span>
                      <span className="text-xs font-normal leading-tight text-slate-500 dark:text-slate-400">
                        {t(option.hintKey, option.hint)}
                      </span>
                    </span>
                  </Button>
                );
              })}
            </div>
          )}
        </ModalView>
      ) : null}

      {showImport ? (
        <ImportModal
          onBack={function () {
            setShowImport(false);
            setShowModal(true);
          }}
          onClose={function () { setShowImport(false); }}
        />
      ) : null}
    </React.Fragment>
  );
}
