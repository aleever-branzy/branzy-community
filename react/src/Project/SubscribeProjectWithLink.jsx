import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import rest from "../http/axios";

export default function SubscribeProjectWithLink() {
  const { accessType, key } = useParams();
  const [loaded, setLoaded] = useState(false);
  const { t } = useTranslation();

  const navigate = useNavigate();
  useEffect(() => {
    if (!accessType || !key) return;
    rest
      .post(`/access_project_with_link`, {
        accessType: accessType,
        key: key,
      })
      .then((response) => {
        setLoaded(true);
        const resp = response.data;
        navigate(`/web_app/project/${resp.projectId}`);
      })
      .catch((error) => {
        setLoaded(true);
      });
  }, []);

  return (
    <React.Fragment>
      {loaded ? (
        <React.Fragment>
          <div className="row">
            <p className="text text-slate-800 dark:text-slate-300 transition-colors duration-200">
              {t("project.shell.linkUnavailable", "The project link is no longer available")}
            </p>
          </div>
          <div className="row">
            <Link
              to="/web_app/tasks"
              className="text-slate-700 dark:text-slate-200 hover:text-gray-900 dark:hover:text-slate-50 underline transition-colors duration-200"
            >
              {t("project.shell.backToProjectList", "Back to project list")}
            </Link>
          </div>
        </React.Fragment>
      ) : (
        <div className="row">
          <p className="text text-slate-800 dark:text-slate-300 transition-colors duration-200">
            {t("project.shell.checkingProjectAvailability", "Checking project availability")}
          </p>
        </div>
      )}
    </React.Fragment>
  );
}
