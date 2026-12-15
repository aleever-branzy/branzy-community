import React from "react";
import { useTranslation } from "react-i18next";

import Badge from "../Project/Task/Approval/Badge";

const STATUSES = {
  draft: ["grey", "Draft"],
  on_approval: ["amber", "In approval"],
  approved: ["green", "Approved"],
  rejected: ["red", "Not approved"],
  withdrawn: ["grey", "Withdrawn"],
};

export default function StatusBadge({ status }) {
  const { t } = useTranslation();
  const [tone, fallback] = STATUSES[status] || STATUSES.draft;
  return <Badge tone={tone}>{t(`requestForms.status.${status}`, fallback)}</Badge>;
}
