export const de = {
  desktopUpdate: {
    available: "Version {{version}} ist verfügbar",
    downloading: "Update wird geladen… {{percent}} %",
    ready: "Version {{version}} ist bereit zur Installation",
    error: "Das Update konnte nicht geladen werden",
    afterCall: "Aktualisieren ist nach dem Anruf möglich",
    restart: "Neu starten",
  },
  repeats: {
    tab: "Wiederholungen", projected: "Künftige Wiederholung", loading: "Wird geladen…", loadError: "Wiederholungen konnten nicht geladen werden", retry: "Erneut versuchen",
    noDue: "Ohne Fälligkeit", completedOn: "Erledigt am {{date}}", more: "Frühere anzeigen",
    status: { cancelled: "Abgebrochen", inProgress: "In Arbeit", done: "Erledigt", onTime: "Pünktlich erledigt", late: "Verspätet erledigt" },
  },
  requestForms: {"formsTitle": "Antragsformulare", "title": "Anfragen", "create": "Neues Antragsformular", "hint": "Kollegen füllen einen Antrag aus, er durchläuft die Freigabe und wird zur Aufgabe.", "empty": "Noch keine Antragsformulare.", "noProject": "Kein Projekt gewählt", "enabled": "Nimmt Anfragen an", "disabled": "Aus", "name": "Name des Formulars", "description": "Wofür dieses Formular ist", "taskSection": "Wohin die Aufgabe kommt", "project": "Projekt", "chooseProject": "Projekt wählen", "column": "Spalte", "firstColumn": "Erste Spalte", "questions": "Fragen", "questionText": "Frage", "route": "Freigabe", "routeHint": "Die Stufen laufen nacheinander. Ohne Stufen wird die Anfrage sofort zur Aufgabe.", "executors": "Wer die Aufgabe erledigt", "executorsHint": "Sie werden der Aufgabe hinzugefügt, sobald die Anfrage freigegeben ist.", "addAssignee": "Person hinzufügen", "responsible": "Verantwortlich", "noResponsible": "Nicht gewählt", "delete": "Löschen", "types": {"list": "Liste", "number": "Zahl", "text": "Text"}, "targets": {"priority": "Priorität"}, "errors": {"generic": "Etwas ist schiefgelaufen. Versuchen Sie es erneut.", "bad_name": "Gib den Namen des Formulars ein.", "bad_description": "Die Beschreibung ist zu lang.", "bad_project": "Wählen Sie ein Projekt für die Aufgaben.", "bad_column": "Wählen Sie eine andere Spalte.", "project_access_denied": "Sie dürfen in diesem Projekt keine Aufgaben erstellen.", "access_denied": "Nur Firmenadmins können Antragsformulare ändern.", "bad_label": "Jede Frage braucht einen Text.", "bad_options": "Füllen Sie die Optionen aus: keine leeren oder doppelten.", "bad_questions": "Prüfen Sie die Fragen.", "no_executors": "Wählen Sie, wer die Aufgabe erledigt.", "unknown_user": "Jemand in den Antragseinstellungen ist nicht mehr in der Firma.", "unknown_team": "Eines der Teams gibt es nicht mehr.", "bad_responsible": "Die verantwortliche Person muss zu den Zuständigen gehören.", "too_many_executors": "Zu viele Zuständige.", "too_many_members": "Zu viele Personen in einer Stufe.", "too_many_forms": "Die Firma hat zu viele Antragsformulare.", "not_found": "Der Antrag ist nicht mehr verfügbar.", "no_questions": "Fügen Sie mindestens eine Frage hinzu.", "too_deep": "Der Baum ist zu tief.", "bad_term": "Wählen Sie eine andere Frist."}, "cancel": "Abbrechen", "confirmDelete": "Löschen? Erneut klicken", "multiple": "Mehrere Werte erlauben", "removeOption": "Option entfernen", "optionName": "Name der Option", "addOption": "Option hinzufügen", "newQuestion": "Neue Frage", "deleteForm": "Formular löschen", "answerType": "Antworttyp", "steps": {"form": "Formular", "questions": "Fragen", "task": "Aufgabe", "approval": "Freigabe", "activate": "Aktivieren"}, "start": "Start", "followUp": "Folgefrage hinzufügen", "numberHint": "Die Antwort ist eine ganze Zahl.", "textHint": "Die Antwort ist freier Text.", "next": "Weiter", "back": "Zurück", "done": "Fertig", "addTeam": "Team hinzufügen", "activateTitle": "Formular einschalten", "activateHint": "Nach dem Einschalten können Kollegen mit diesem Formular Anträge stellen.", "views": {"new": "Neuer Antrag", "mine": "Meine Anträge", "incoming": "Eingang"}, "status": {"draft": "Entwurf", "on_approval": "In Freigabe", "approved": "Freigegeben", "rejected": "Nicht freigegeben", "withdrawn": "Zurückgezogen"}, "choose": "Auswählen…", "submit": "Antrag senden", "saveAnswers": "Antworten speichern", "editAnswers": "Antworten ändern", "noAvailable": "Noch ist kein Antrag verfügbar. Ein Firmenadmin schaltet Anträge unter Company → Antragsformulare ein.", "noRequests": "Noch keine Anträge.", "projectUnavailable": "Die Aufgabe wurde nicht erstellt: Das Projekt dieses Antrags ist nicht verfügbar.", "requestErrors": {"form_unavailable": "Dieser Antrag wird nicht mehr angenommen.", "form_broken": "Der Antrag ist fehlerhaft eingerichtet. Die Firmenadmins wurden benachrichtigt.", "answer_required": "Beantworten Sie alle Fragen.", "bad_answer": "Der Antrag wurde geändert. Prüfen Sie Ihre Antworten.", "not_editable": "Dieser Antrag kann nicht mehr geändert werden.", "not_submittable": "Dieser Antrag wurde bereits gesendet.", "not_found": "Der Antrag ist nicht verfügbar."}, "term": "Frist", "noTerm": "Ohne Frist", "progress": {"title": "Stand der Aufgabe", "due": "Fällig am {{date}}", "noDue": "Kein Fälligkeitsdatum", "overdue": "Überfällig, Tage: {{count}}", "done": "Erledigt am {{date}}", "deleted": "Die Aufgabe wurde gelöscht."}, "search": "Anträge durchsuchen", "nothingFound": "Nichts gefunden.", "formsSearch": "Antragsformulare suchen"},
  approvals: {"cancel": "Abbrechen", "loading": "Wird geladen…", "tab": "Freigabe", "open": "Öffnen", "you": "Sie", "stage": "Stufe {{number}}", "round": "Runde {{number}}", "decision": {"approved": "Freigegeben", "rejected": "Nicht freigegeben", "auto": "Automatisch freigegeben", "autoRejected": "Nicht freigegeben (Frist abgelaufen)", "yourTurn": "Ihre Entscheidung fehlt", "waiting": "Ausstehend"}, "stageState": {"approved": "Bestanden", "rejected": "Abgelehnt", "activeUntil": "Bis {{date}}", "waiting": "Nach Stufe {{number}}"}, "panel": {"active": "In Freigabe", "approved": "Freigegeben", "rejected": "Nicht freigegeben", "dueToday": "Heute fällig", "startedBy": "Gestartet von {{name}}", "taskChanged": "Die Aufgabe wurde seit dem Versand geändert.", "comments": "Kommentare", "decisionPlaceholder": "Kommentar zur Entscheidung…", "approve": "Freigeben", "reject": "Ablehnen", "withdraw": "Zurückziehen", "withdrawText": "Die Freigabe wird gestoppt, und die Personen im Ablauf verlieren den Zugriff auf die Aufgabe. Der Ablauf bleibt erhalten: Sie können ihn ändern und erneut senden.", "resend": "Erneut senden", "newRoute": "Neuer Ablauf", "sharedForApproval": "Diese Aufgabe wurde Ihnen zur Freigabe gezeigt.", "daysLeft_one": "Noch {{count}} Tag", "daysLeft_other": "Noch {{count}} Tage", "withdrawn": "Zurückgezogen"}, "delegate": {"title": "Prüfer hinzufügen", "submit": "Hinzufügen"}, "send": {"title": "Zur Freigabe senden", "submit": "Senden", "hint": "Die Stufen laufen nacheinander, innerhalb einer Stufe wird parallel freigegeben. Unter einem Prüfer hinzugefügte Personen geben ihre Einschätzung, die Entscheidung bleibt beim Prüfer. Keine Antwort in der Frist gilt als Zustimmung.", "term": "Frist", "removeStage": "Stufe entfernen", "addStage": "Stufe hinzufügen", "notePlaceholder": "Was soll freigegeben werden…", "workingDays_one": "{{count}} Arbeitstag", "workingDays_other": "{{count}} Arbeitstage", "total_one": "Gesamt: {{count}} Arbeitstag", "total_other": "Gesamt: {{count}} Arbeitstage", "withdrawnHint": "Die Freigabe wurde zurückgezogen. Passen Sie den Ablauf an und senden Sie ihn erneut."}, "picker": {"addPerson": "Person hinzufügen…", "remove": "Entfernen", "done": "Fertig", "groupName": "Gruppenname", "companyWide": "Für das ganze Unternehmen verfügbar", "deleteGroup": "Gruppe löschen", "confirmDelete": "Zum Löschen erneut klicken", "editGroup": "Gruppe bearbeiten", "nothing": "Niemand gefunden"}, "errors": {"generic": "Etwas ist schiefgelaufen. Versuchen Sie es erneut.", "already_active": "Diese Aufgabe ist bereits in Freigabe.", "access_denied": "Dafür fehlt Ihnen die Berechtigung.", "unknown_user": "Eine dieser Personen kann nicht hinzugefügt werden: Sie ist weder im Projekt noch in Ihrem Unternehmen.", "unknown_group": "Die Gruppe ist nicht mehr verfügbar.", "empty_stage": "Jede Stufe braucht mindestens eine Person.", "too_many_members": "Zu viele Personen in einer Stufe.", "too_many_groups": "Sie haben zu viele Gruppen.", "bad_name": "Geben Sie einen Gruppennamen ein.", "no_company": "Sie gehören keinem Unternehmen an.", "not_your_turn": "Von Ihnen wird keine Entscheidung mehr erwartet.", "not_active": "Die Freigabe ist bereits abgeschlossen.", "already_decided": "Sie haben bereits entschieden.", "already_in_stage": "Diese Personen sind schon in der Stufe.", "too_deep": "Weiteres Weitergeben ist nicht möglich.", "not_rejected": "Nur eine abgelehnte Freigabe kann erneut gesendet werden."}, "list": {"title": "Freigaben", "pending": "Warten auf mich", "mine": "Von mir gestartet", "done": "Abgeschlossen", "all": "Alle Freigaben", "withdrawn": "Zurückgezogen", "emptyPending": "Nichts wartet auf Ihre Entscheidung.", "emptyMine": "Senden Sie eine Aufgabe über ihr Menü zur Freigabe.", "emptyDone": "Noch keine abgeschlossenen Freigaben."}, "groups": {"apply": "Gruppe anwenden", "save": "Als Gruppe speichern", "update": "Gruppe aktualisieren", "empty": "Noch keine gespeicherten Gruppen", "summary": "Stufen: {{stages}} · Personen: {{people}}"}, "assignments": {"title": "Aufträge", "routeHint": "Die Empfänger der Aufgaben stehen in der Route. Verschieben Sie sie, wenn die Reihenfolge wichtig ist.", "missing": "Entscheiden nicht in der Route: {{names}}. Ihre Aufträge bleiben Entwürfe.", "send": "An Ausführende senden", "sent": "Gesendet", "returned": "Zurückgegeben", "return": "Zurückgeben", "returnTitle": "Mit Kommentar zurückgeben", "returnPlaceholder": "Was passt nicht…", "after": "Nach: {{names}}", "accept": "Annehmen", "acceptTitle": "Auf Ihr Board übernehmen", "project": "Projekt", "noProjects": "Kein Projekt für diese Aufgabe. Legen Sie zuerst eines an.", "accepted": "Angenommen"}},
  phases: { all: "Alle Phasen", none: "Ohne Phase", allShort: "Alle", completed: "Abgeschlossen", create: "Neue Phase", name: "Name", description: "Beschreibung", start: "Beginn", end: "Ende", badDates: "Der Beginn darf nicht nach dem Ende liegen", color: "Farbe", delete: "Phase löschen", deleteConfirm: "Löschen? Aufgaben bleiben", saveError: "Phase konnte nicht gespeichert werden", assign: "Phase zuweisen", assignError: "Phase konnte nicht geändert werden", field: "Phase", edit: "Bearbeiten", complete: "Phase abschließen", reopen: "Phase wieder öffnen", archive: "Archivieren", archived: "Archiviert", done: "Abgeschlossen", progress: "Fortschritt", namePlaceholder: "Name der Phase", createFor: "Phase „{{name}}“ erstellen", ready: "Fertig" },
  chatEmptyPrompt: "Starte eine Diskussion mit deinem Team",
  agentChatEmpty: "Bearbeite diese Aufgabe gemeinsam mit {{name}}",
  agentDockTask: "Aufgabe",
  agentDockProject: "Projekt",
  agentDockNoContext: "Kein Kontext",
  agentDockOpen: "Chat mit {{name}}",
  agentDockClose: "Chat schließen",
  agentDockToTab: "Im Aufgaben-Tab anzeigen",
  agentDockFloat: "Im schwebenden Fenster öffnen",
  agentDockConnectMcp: "Branzy MCP verbinden",
  agentMcpChecking: "Branzy MCP wird geprüft…",
  agentMcpOk: "Branzy MCP ist verbunden",
  agentMcpMissing: "Branzy MCP ist nicht hinzugefügt",
  agentMcpAuth: "Branzy MCP erfordert eine Anmeldung",
  agentMcpFailed: "Branzy MCP antwortet nicht",
  agentMcpUnknown: "Branzy MCP konnte nicht geprüft werden",
  agentMcpStepsClaude: "Führe diesen Befehl im Terminal aus, starte dann claude, gib /mcp ein und melde dich bei Branzy an. Klicke danach auf Aktualisieren.",
  agentMcpStepsCodex: "Führe diese Befehle im Terminal aus, melde dich im Browser bei Branzy an und klicke auf Aktualisieren.",
  agentMcpRefresh: "Aktualisieren",
  agentMcpGuide: "Anleitung zu Branzy MCP",
  agentBridgeDownload: "Branzy herunterladen",
  agentBridgeStepCli: "Prüfe, ob Codex oder Claude Code auf deinem Computer installiert ist.",
  agentBridgeStepInstall: "Installiere die Branzy-App und öffne sie.",
  agentBridgeStepRefresh: "Klicke auf „Aktualisieren“.",
  agentDockConnect: "Agent verbinden",
  agentDockNotConnected: "Nicht verbunden",
  agentDockSettings: "Agent-Einstellungen",
  agentDockBack: "Zurück",
  agentDockConnector: "Konnektor",
  agentDockConnectTitle: "Mit einem KI-Agenten in Branzy arbeiten",
  agentDockConnectText: "Starte Branzy Bridge, wähle Claude Code oder Codex und verbinde Branzy MCP.",
  agentAvatarTitle: "Avatar",
  agentAvatarHeading: "Avatar für den Agenten wählen",
  agentAvatarText: "Er sitzt in der linken Spalte und öffnet dieses Fenster.",
  agentAvatarRobot: "Roboter",
  agentAvatarOwl: "Eule",
  agentAvatarCube: "Würfel",
  agentBridgeConnected: "Branzy Bridge ist verbunden",
  agentGeneralChatEmpty: "Frag {{name}} zu deiner Arbeit",
  agentUserTools: "Meine Claude-Tools",
  agentUserToolsDescription: "Deine Skills, Konnektoren und Chrome. Antworten verbrauchen mehr von deinem Limit.",
  projectsPage: { title: "Projekte", loading: "Projekte werden geladen…", error: "Projekte konnten nicht geladen werden.", retry: "Erneut versuchen", empty: "Noch keine Projekte.", unnamed: "Unbenanntes Projekt", settings: "Projekteinstellungen", settingsFor: "Einstellungen für {{name}}" },
  "globalSettings": {
    "settingsView": {
      "navigation": {
        "title": "Einstellungen",
        "ariaNav": "Einstellungsbereiche",
        "tabs": {
          "profile": "Profil",
          "notifications": "Benachrichtigungen",
          "feedback": "Feedback",
          "legal": "Rechtliche Hinweise",
          "subscription": "Abo"
        }
      },
      "actions": {
        "saveProfile": "Profil speichern"
      },
      "errors": {
        "namePartsRequired": "Geben Sie Vor- und Nachnamen an",
        "aboutMeTooLong": "Die Beschreibung darf höchstens 2000 Zeichen lang sein",
        "profileSaveFailed": "Profil konnte nicht gespeichert werden",
        "passwordChangeFailed": "Fehler beim Ändern des Passworts",
        "passwordsNotMatch": "Die Passwörter stimmen nicht überein"
      },
      "notifications": {
        "passwordChanged": "Passwort geändert"
      },
      "logoutModal": {
        "title": "Abmelden?",
        "description": "Möchten Sie sich wirklich abmelden? Für die erneute Anmeldung müssen Sie Ihre Zugangsdaten erneut eingeben.",
        "cancel": "Abbrechen",
        "confirm": "Ja, abmelden"
      }
    },
    "feedbackTab": {
      "header": {
        "title": "Feedback",
        "description": "Stellen Sie eine Frage oder melden Sie ein Problem direkt an unseren Support."
      },
      "support": {
        "name": "Branzy Support",
        "imageAlt": "Branzy-Support",
        "writeButton": "Schreiben"
      }
    },
    "profileView": {
      "appearance": {
        "title": "Darstellung",
        "subtitle": "Wählen Sie das Design: hell, dunkel oder automatisch (wie das Betriebssystem).",
        "system": {
          "aria": "Systemdesign",
          "label": "Wie das System",
          "description": "Das Design folgt den Systemeinstellungen"
        },
        "light": {
          "aria": "Helles Design",
          "label": "Hell",
          "description": "Weißer Hintergrund, dunkler Text"
        },
        "dark": {
          "aria": "Dunkles Design",
          "label": "Dunkel",
          "description": "Dunkler Hintergrund, heller Text"
        }
      },
      "language": {
        "title": "Sprache der Oberfläche",
        "subtitle": "Wählen Sie die Sprache, die in Branzy verwendet wird.",
        "option": {
          "ru": "Russisch",
          "en": "Englisch"
        }
      },
      "profile": {
        "firstNameLabel": "Vorname",
        "firstNamePlaceholder": "Vorname",
        "secondNameLabel": "Nachname",
        "secondNamePlaceholder": "Nachname",
        "editProfile": "Profil bearbeiten",
        "saveProfile": "Profil speichern",
        "aboutMePlaceholder": "Erzählen Sie ein wenig über sich",
        "emailChange": {
          "save": "E-Mail speichern",
          "edit": "E-Mail bearbeiten"
        },
        "emailVerification": {
          "verified": "Bestätigt",
          "sentLabel": "E-Mail gesendet",
          "action": "Bestätigen",
          "loading": "Wird geladen…",
          "sent": "E-Mail mit dem Code gesendet",
          "error": "E-Mail mit dem Code konnte nicht gesendet werden",
          "codeDescription": "Geben Sie den 6-stelligen Code ein, der an {{email}} gesendet wurde.",
          "invalidCode": "Code ist falsch",
          "cancel": "Abbrechen"
        }
      },
      "password": {
        "title": "Passwort ändern",
        "description": "Legen Sie zur Sicherheit Ihres Kontos ein sicheres Passwort fest.",
        "newPasswordLabel": "Neues Passwort",
        "repeatPasswordLabel": "Passwort wiederholen",
        "submitButton": "Passwort ändern"
      },
      "account": {
        "title": "Konto",
        "description": "Kontoverwaltung und Löschung.",
        "configure": "Einrichten"
      },
      "logout": {
        "title": "Vom Konto abmelden",
        "action": "Abmelden"
      }
    },
    "userImage": {
      "accessibility": {
        "avatar": "Profilbild des Nutzers",
        "preview": "Vorschau"
      },
      "actions": {
        "change": "Bild ändern",
        "save": "Speichern"
      },
      "modal": {
        "title": "Bildauswahl",
        "noImage": "Kein Bild ausgewählt",
        "selectButton": "Bild auswählen"
      },
      "notifications": {
        "uploaded": "Profilbild aktualisiert"
      }
    },
    "legalTab": {
      "header": {
        "title": "Rechtliche Hinweise",
        "subtitle": "Die Dokumente öffnen sich in einem neuen Tab auf branzy.app."
      },
      "documents": {
        "privacy": {
          "title": "Datenschutzerklärung",
          "description": "Wie wir Ihre personenbezogenen Daten erheben, verwenden und schützen."
        },
        "terms": {
          "title": "Nutzungsbedingungen",
          "description": "Regeln zur Nutzung der Plattform Branzy."
        },
        "cookies": {
          "title": "Cookie-Richtlinie",
          "description": "Welche Cookies wir verwenden und warum."
        }
      },
      "analytics": {
        "title": "Analyse-Cookies",
        "description": "Sie helfen uns, Branzy anhand von Nutzungsstatistiken zu verbessern (Yandex Metrica, Google Analytics). Sie können sie jederzeit deaktivieren."
      }
    },
    "notificationsTab": {
      "header": {
        "title": "Benachrichtigungseinstellungen",
        "subtitle": "Wählen Sie die Kanäle, über die Sie Benachrichtigungen erhalten möchten."
      },
      "errors": {
        "load": "Benachrichtigungseinstellungen konnten nicht geladen werden"
      },
      "work": {
        "title": "Arbeitsbenachrichtigungen",
        "subtitle": "Aufgaben und Meetings.",
        "mail": {
          "label": "Arbeitsbenachrichtigungen per E-Mail erhalten",
          "description": "E-Mails zu Aufgaben landen in Ihrem Postfach und öffnen beim Klick die passende Seite."
        }
      },
      "private": {
        "title": "Persönliche Benachrichtigungen",
        "subtitle": "Direktnachrichten und Gruppen.",
        "mail": {
          "label": "Persönliche Benachrichtigungen per E-Mail erhalten",
          "description": "E-Mails zu Direktnachrichten und Gruppen landen in Ihrem Postfach und öffnen beim Klick die passende Seite."
        }
      },
      "sound": {
        "title": "Ton",
        "subtitle": "Signaltöne beim Senden und Empfangen von Nachrichten in diesem Browser.",
        "label": "Tonbenachrichtigungen",
        "description": "Bei neuen Nachrichten einen Ton abspielen."
      }
    },
    "profileActiveIntegrations": {
      "header": {
        "title": "Integrationen",
        "subtitle": "Persönliche Verbindungen Ihres Kontos zu externen Diensten."
      },
      "states": {
        "loading": "Wird geladen…",
        "empty": "Noch keine aktiven persönlichen Integrationen.",
        "active": "Aktiv"
      },
      "actions": {
        "add": "Weitere unter Erweiterungen verbinden",
        "disconnect": "Trennen"
      },
      "notifications": {
        "disconnected": "Integration getrennt"
      },
      "errors": {
        "disconnect": "Integration konnte nicht getrennt werden"
      }
    },
    "licenseTabView": {
      "header": {
        "title": "Abos verwalten",
        "subtitle": "Wählen Sie einen persönlichen oder Team-Tarif und verwalten Sie Ihre gekauften Lizenzen."
      },
      "tabs": {
        "my": "Mein Abo",
        "team": "Teamlizenzen"
      }
    },
    "subscriptionPurchasePage": {
      "navigation": {
        "back": "Zurück"
      }
    },
    "companyPage": {
      "actions": {
        "back": "Zum Abo"
      },
      "states": {
        "loading": "Unternehmen wird geladen…",
        "error": "Unternehmen nicht verfügbar"
      },
      "name": {
        "title": "Name",
        "description": "So wird das Unternehmen im Abo genannt.",
        "label": "Name des Unternehmens",
        "save": "Speichern"
      },
      "admins": {
        "title": "Verantwortliche für das Abo",
        "hint": "Sie fügen Personen zum Abo hinzu und entfernen sie und bestimmen weitere Verantwortliche. Mindestens eine Person muss übrig bleiben.",
        "grant": "Ernennen",
        "revoke": "Entfernen"
      },
      "tokens": {
        "title": "Tokens",
        "hint": "Mit Tokens kann das Personalsystem des Unternehmens Mitarbeiterkonten automatisch anlegen und sperren.",
        "add": "Hinzufügen",
        "empty": "Noch keine Tokens",
        "issued": "Erstellt",
        "lastUsed": "Verwendet",
        "neverUsed": "noch nicht verwendet",
        "reissue": "Neu ausstellen",
        "revoke": "Widerrufen",
        "types": {
          "scim": "SCIM-Token"
        }
      },
      "reveal": {
        "title": "SCIM-Token erstellt",
        "close": "Fertig",
        "warning": "Das Token wird nur einmal angezeigt. Kopieren Sie es jetzt und fügen Sie es in die Einstellungen von Entra ID oder Okta ein.",
        "url": "SCIM Base URL",
        "token": "Secret Token"
      },
      "confirm": {
        "cancel": "Abbrechen",
        "reissueTitle": "Token neu ausstellen?",
        "revokeTitle": "Token widerrufen?",
        "reissueText": "Das alte Token funktioniert sofort nicht mehr. Das neue muss im Personalsystem eingetragen werden.",
        "revokeText": "Das Personalsystem kann keine Konten mehr anlegen oder sperren, bis Sie ein neues Token erstellen."
      },
      "notifications": {
        "renamed": "Name gespeichert",
        "tokenRevoked": "Token widerrufen"
      },
      "errors": {
        "rename": "Name konnte nicht gespeichert werden",
        "admin": "Verantwortliche konnten nicht geändert werden",
        "tokenCreate": "Token konnte nicht erstellt werden",
        "tokenRevoke": "Token konnte nicht widerrufen werden"
      }
    },
    "subscriptionCompanyPage": {
      "header": {
        "title": "Wie heißt Ihr Unternehmen?",
        "hint": "Das Abo wird auf das Unternehmen abgeschlossen, damit Sie es gemeinsam mit Ihrem Team verwalten können."
      },
      "fields": {
        "companyNamePlaceholder": "Name des Unternehmens"
      },
      "summary": {
        "plan": "Pro für {{count}} Nutzer",
        "periodYear": "pro Jahr",
        "periodMonth": "pro Monat"
      },
      "states": {
        "loading": "Tarif wird geladen…",
        "planMissing": "Tarif nicht gefunden. Wählen Sie ihn erneut aus."
      },
      "actions": {
        "toPlans": "Zu den Tarifen",
        "continue": "Weiter zur Zahlung"
      }
    },
    "licensePurchase": {
      "notifications": {
        "success": "Lizenz aktiviert"
      },
      "errors": {
        "unavailable": "Die Zahlung ist derzeit nicht verfügbar. Versuchen Sie es später erneut.",
        "purchase": "Lizenz konnte nicht aktiviert werden"
      }
    },
    "myLicenseTab": {
      "company": {
        "label": "Unternehmen",
        "manage": "Unternehmenseinstellungen"
      },
      "header": {
        "title": "Abo",
        "subtitle": "Lizenzen, Mitglieder und Verlängerung"
      },
      "states": {
        "loading": "Ihre Abos werden geladen…",
        "loadingMembers": "Mitglieder werden geladen…",
        "empty": "Sie haben noch kein aktives Abo."
      },
      "license": {
        "team": "Pro",
        "teamPlan": "Pro-Tarif",
        "seatSummary": "Plätze",
        "totalSlots": "Plätze insgesamt",
        "seatsInUse": "Belegte Plätze: {{count}}",
        "personal": "Personal Pro",
        "billingYear": "jährlich",
        "billingMonth": "monatlich",
        "pricePerYear": "/ Jahr",
        "pricePerMonth": "/ Monat",
        "seats": "{{count}} Plätze",
        "periodEnds": "Bezahlt bis: {{date}}",
        "paidThrough": "Bezahlt bis",
        "availableSlots": "Freie Plätze",
        "occupiedSeats": "{{used}}/{{total}} Plätze"
      },
      "status": {
        "pending": "Zahlung ausstehend",
        "active": "Aktiv",
        "pastDue": "Zahlung erforderlich",
        "cancelAtPeriodEnd": "Verlängerung deaktiviert",
        "expired": "Abgelaufen",
        "canceled": "Gekündigt"
      },
      "actions": {
        "updating": "Wird aktualisiert…",
        "resumeRenewal": "Automatische Verlängerung aktivieren",
        "cancelRenewal": "Abo kündigen",
        "cancelHint": "Der Zugang bleibt bis zum Ende des bezahlten Zeitraums bestehen",
        "buyLicense": "Lizenz kaufen",
        "buyAnotherPackage": "Anderes Paket kaufen",
        "paymentHistory": "Zahlungsverlauf",
        "modifySubscription": "Abo ändern",
        "choosePlan": "Lizenz auswählen",
        "addMember": "Mitglied hinzufügen",
        "add": "Hinzufügen",
        "removeMember": "Aus dem Abo entfernen",
        "closePicker": "Schließen"
      },
      "notifications": {
        "renewalResumed": "Automatische Verlängerung aktiviert",
        "renewalCanceled": "Automatische Verlängerung deaktiviert",
        "subscriptionModified": "Abo geändert",
        "memberAdded": "Mitglied zum Abo hinzugefügt",
        "memberRemoved": "Mitglied aus dem Abo entfernt"
      },
      "errors": {
        "renewal": "Automatische Verlängerung konnte nicht geändert werden",
        "memberAdd": "Mitglied konnte nicht hinzugefügt werden",
        "memberRemove": "Mitglied konnte nicht entfernt werden",
        "seatsLoad": "Plätze konnten nicht geladen werden. Erneut versuchen",
        "modifySubscription": "Abo konnte nicht geändert werden",
        "previewSubscription": "Kosten konnten nicht berechnet werden"
      },
      "members": {
        "title": "Mitglieder des Abos",
        "description": "Sie verwalten die Plätze dieser Lizenz",
        "owner": "Lizenzinhaber",
        "assigned": "Diese Lizenz wurde Ihnen vom Inhaber zugewiesen.",
        "pickerTitle": "Suchen Sie eine Person, um sie hinzuzufügen"
      },
      "cancelModal": {
        "title": "Abo kündigen?",
        "description": "Die automatische Verlängerung wird deaktiviert. Die Mitglieder behalten den Zugang bis zum Ende des bezahlten Zeitraums.",
        "cancel": "Nicht kündigen",
        "confirm": "Abo kündigen",
        "confirming": "Wird gekündigt…"
      },
      "memberRemoveModal": {
        "title": "Mitglied entfernen?",
        "description": "{{name}} verliert den Zugang zum Abo.",
        "cancel": "Abbrechen",
        "confirm": "Aus dem Abo entfernen",
        "removing": "Wird entfernt…"
      },
      "paymentHistory": {
        "title": "Zahlungsverlauf",
        "close": "Schließen",
        "loading": "Zahlungen werden geladen…",
        "empty": "Noch keine Zahlungen",
        "error": "Zahlungsverlauf konnte nicht geladen werden",
        "status": {
          "succeeded": "Erfolgreich",
          "failed": "Fehlgeschlagen"
        }
      },
      "modifyModal": {
        "title": "Abo ändern",
        "description": "Wählen Sie die Pro-Größe. Der Zahlungszeitraum bleibt unverändert.",
        "cancel": "Abbrechen",
        "confirm": "Änderungen übernehmen",
        "saving": "Wird gespeichert…",
        "loading": "Pakete werden geladen…",
        "calculating": "Kosten werden berechnet…",
        "loadError": "Pakete konnten nicht geladen werden",
        "package": "Paket",
        "assignedSeats": "Aktuell belegte Plätze: {{count}}",
        "currentPeriod": "Aufpreis für den laufenden Zeitraum",
        "nextPeriod": "Zahlung ab dem nächsten Zeitraum",
        "remainingDays": "Anteilig für die verbleibenden {{count}} Tage",
        "fullPrice": "Gesamtkosten des gewählten Pakets",
        "shrinkBlocked": "Das Paket kann nicht verkleinert werden, solange von Nutzern belegte Plätze nicht freigegeben sind."
      }
    },
    "subscriptionModification": {
      "title": "Pro ändern",
      "subtitle": "Ändern Sie die Anzahl der Plätze und sehen Sie die Kosten vorab.",
      "billing": {
        "year": "jährlich",
        "month": "monatlich"
      },
      "actions": {
        "back": "Zum Abo",
        "save": "Änderungen übernehmen",
        "saving": "Wird gespeichert…"
      },
      "states": {
        "loading": "Abo wird geladen…",
        "calculating": "Kosten werden berechnet…"
      },
      "errors": {
        "load": "Abo konnte nicht geladen werden",
        "preview": "Kosten konnten nicht berechnet werden",
        "save": "Abo konnte nicht geändert werden"
      },
      "notifications": {
        "saved": "Abo geändert"
      },
      "package": {
        "label": "Neues Paket",
        "occupied": "Belegte Plätze: {{count}}",
        "shrinkBlocked": "Geben Sie vor dem Verkleinern die von Nutzern belegten Plätze frei."
      },
      "prices": {
        "current": "Aufpreis für den laufenden Zeitraum",
        "next": "Zahlung ab dem nächsten Zeitraum",
        "discount": "Höhe des Rabatts",
        "discountAmount": "Rabatt {{amount}}",
        "remaining": "Anteilig für die verbleibenden {{count}} Tage",
        "full": "Gesamtkosten des gewählten Pakets",
        "discountPercent": "{{count}} % Rabatt auf den nächsten Zeitraum",
        "noDiscount": "Für das gewählte Paket gilt kein Rabatt"
      }
    },
    "subscriptionPayments": {
      "title": "Zahlungsverlauf",
      "subtitle": "Erfolgreiche und fehlgeschlagene Vorgänge dieses Abos.",
      "actions": {
        "back": "Zum Abo"
      },
      "states": {
        "loading": "Zahlungen werden geladen…",
        "error": "Zahlungsverlauf konnte nicht geladen werden",
        "empty": "Noch keine Zahlungen"
      },
      "status": {
        "succeeded": "Erfolgreich",
        "failed": "Fehlgeschlagen"
      }
    },
    "deleteAccountPage": {
      "navigation": {
        "back": "Zurück zum Profil"
      },
      "header": {
        "title": "Konto löschen",
        "warning": "Das Löschen des Kontos ist unwiderruflich. Sie verlieren den Zugang auf allen Geräten. Eine erneute Registrierung stellt Ihre Daten nicht wieder her."
      },
      "states": {
        "loading": "Zugehörige Daten werden geprüft…"
      },
      "actions": {
        "retry": "Erneut versuchen",
        "sendCode": "Code senden",
        "resend": "Code erneut senden",
        "sending": "Wird gesendet…",
        "submit": "Konto löschen",
        "deleting": "Wird entfernt…"
      },
      "data": {
        "removed": "Was gelöscht wird",
        "personalData": "Persönliche Profildaten, Profilbild, Anmeldemethoden, Push-Abonnements und persönliche Integrationen.",
        "summary": "Projekte ohne weitere Mitglieder: {{projects}}. Aufgaben: {{tasks}}. Ihre Nachrichten und Anhänge werden ebenfalls gelöscht.",
        "retained": "Was erhalten bleibt",
        "sharedData": "Projekte mit anderen Mitgliedern sowie deren Aufgaben und Dateien bleiben unverändert. Eigenständige Chats, Nachrichten und Meetings bleiben erhalten. Im Verlauf erscheinen Sie als gelöschter Nutzer. Die Inhaberschaft gemeinsamer Projekte wird nicht automatisch übertragen."
      },
      "confirmation": {
        "password": "Aktuelles Passwort",
        "emailHint": "Bestätigen Sie das Löschen mit dem Code, der an die bestätigte E-Mail-Adresse des Kontos gesendet wurde.",
        "codeSent": "Code gesendet. Er ist 10 Minuten gültig.",
        "code": "Code aus der E-Mail",
        "verifyEmail": "Bestätigen Sie zuerst Ihre E-Mail-Adresse im Profil oder legen Sie ein Passwort fest. Kehren Sie dann auf diese Seite zurück.",
        "confirmation": "Geben Sie DELETE ein, um das Löschen zu bestätigen"
      },
      "errors": {
        "loadFailed": "Die Datenliste konnte nicht abgerufen werden. Versuchen Sie es erneut.",
        "rateLimited": "Zu viele Versuche. Versuchen Sie es später erneut.",
        "codeFailed": "Der Code konnte nicht gesendet werden. Prüfen Sie die E-Mail-Bestätigung und versuchen Sie es erneut.",
        "previewChanged": "Die Daten haben sich geändert. Prüfen Sie die aktualisierte Liste und bestätigen Sie das Löschen erneut.",
        "invalidConfirmation": "Passwort oder Code ist falsch oder der Code ist abgelaufen.",
        "deleteFailed": "Das Löschen konnte nicht bestätigt werden. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut."
      }
    }
  },
  "auth": {
    desktop: {
      title: "Bei Branzy anmelden",
      subtitle: "Zur Anmeldung öffnen wir Ihren Browser. Danach kehren Sie hierher zurück.",
      button: "Im Browser anmelden",
      waiting: "Warten auf die Anmeldung im Browser…",
      failed: "Anmeldung fehlgeschlagen. Bitte versuchen Sie es erneut.",
    },
    desktopApprove: {
      title: "Bei der Branzy-App anmelden",
      as: "Der App Zugriff auf Ihr Konto erlauben",
      allow: "Erlauben",
      deny: "Abbrechen",
      done: "Fertig. Sie können zur App zurückkehren.",
      invalid: "Dieser Anmeldelink ist ungültig oder abgelaufen. Starten Sie die Anmeldung erneut aus der App.",
    },
    "emailCode": {
      "fields": {
        "code": "Code zur E-Mail-Bestätigung",
        "digit": "Ziffer {{count}}"
      },
      "actions": {
        "resend": "Code erneut senden",
        "resendIn": "Erneutes Senden in {{seconds}} s"
      },
      "states": {
        "resending": "Wird gesendet…"
      }
    },
    "authMethodsScreen": {
      "actions": {
        "submit": "Anmelden",
        "emailConfirm": "Passwort vergessen?",
        "signUp": "Kostenlos registrieren",
        "or": "oder"
      },
      "fields": {
        "email": "E-Mail",
        "emailPlaceholder": "sie@beispiel.de",
        "password": "Passwort",
        "passwordPlaceholder": "Passwort eingeben"
      },
      "states": {
        "loading": "Wird geladen…"
      },
      "accessibility": {
        "googleLogin": "Mit Google anmelden"
      },
      "account": {
        "noAccount": "Noch kein Konto?"
      },
      "header": {
        "title": "Machen Sie aus Kommunikation Ergebnisse",
        "description": "Projekte, Aufgaben und Meetings – alles an einem Ort."
      }
    },
    "termsAgreement": {
      "title": "Willkommen bei Branzy",
      "description": "Lesen Sie vor dem Start die rechtlichen Dokumente und stimmen Sie ihnen zu.",
      "accept": "Zustimmen und fortfahren",
      "prefix": "Mit dem Fortfahren akzeptiere ich die ",
      "terms": "Nutzungsbedingungen",
      "connector": " und die ",
      "privacy": "Datenschutzerklärung"
    },
    "emailConfirmLoginScreen": {
      "actions": {
        "back": "Zurück",
        "submit": "Code senden"
      },
      "fields": {
        "email": "E-Mail",
        "emailPlaceholder": "Geben Sie Ihre E-Mail-Adresse ein"
      },
      "header": {
        "title": "Anmeldung per E-Mail-Bestätigung",
        "description": "Wir senden Ihnen einen Code, damit Sie sich ohne Passwort anmelden können.",
        "codeDescription": "Geben Sie den 6-stelligen Code ein, der an {{email}} gesendet wurde."
      },
      "notifications": {
        "invalidEmail": "Geben Sie eine gültige E-Mail-Adresse ein",
        "invalidCode": "Code ist falsch",
        "restoreError": "E-Mail konnte nicht gesendet werden. Versuchen Sie es später erneut",
        "accountNotFound": "Kein Konto mit dieser E-Mail-Adresse gefunden"
      }
    },
    "googleNameScreen": {
      "actions": {
        "back": "Zurück",
        "submit": "Registrieren"
      },
      "fields": {
        "firstName": "Vorname",
        "firstNamePlaceholder": "Vorname eingeben",
        "secondName": "Nachname",
        "secondNamePlaceholder": "Nachnamen eingeben"
      },
      "header": {
        "title": "Wie heißen Sie?",
        "description": "Geben Sie Vor- und Nachnamen an, damit andere Nutzer wissen, mit wem sie schreiben.",
        "descriptionWithEmail": "Das Konto {{email}} existiert noch nicht. Geben Sie Vor- und Nachnamen an, um die Registrierung abzuschließen."
      },
      "errors": {
        "namePartsRequired": "Geben Sie Vor- und Nachnamen ein",
        "nameTooLong": "Vor- und Nachname dürfen jeweils höchstens 50 Zeichen lang sein"
      },
      "states": {
        "submitting": "Registrierung läuft…"
      }
    },
    "signUpScreen": {
      "actions": {
        "back": "Zurück",
        "backToLogin": "Zurück zur Anmeldung",
        "continue": "Weiter",
        "submit": "Registrieren",
        "next": "Weiter",
        "choosePhoto": "Foto auswählen",
        "skip": "Überspringen"
      },
      "notifications": {
        "codeSent": "Wir haben einen 6-stelligen Code an Ihre E-Mail-Adresse gesendet"
      },
      "fields": {
        "email": "E-Mail",
        "emailPlaceholder": "sie@beispiel.de",
        "password": "Passwort",
        "passwordPlaceholder": "Passwort festlegen",
        "passwordRepeat": "Passwort wiederholen",
        "passwordRepeatPlaceholder": "Passwort wiederholen",
        "firstName": "Vorname",
        "firstNamePlaceholder": "Vorname eingeben",
        "secondName": "Nachname",
        "secondNamePlaceholder": "Nachnamen eingeben"
      },
      "header": {
        "title": "Schnelle Registrierung",
        "codeDescription": "Geben Sie den 6-stelligen Code ein, der an {{email}} gesendet wurde.",
        "description": "Erstellen Sie per E-Mail ein Branzy-Konto und starten Sie sofort mit Aufgaben und Boards.",
        "passwordDescription": "Legen Sie ein Passwort für Ihr Konto fest.",
        "nameDescription": "Geben Sie Vor- und Nachnamen an, damit andere Nutzer wissen, mit wem sie schreiben.",
        "avatarTitle": "Profilbild hinzufügen",
        "avatarDescription": "So erkennen Ihre Kolleginnen und Kollegen Sie leichter. Sie können es später jederzeit ändern."
      },
      "success": {
        "title": "Danke für Ihre Registrierung bei Branzy!",
        "description": "Entdecken Sie Aufgaben und Meetings, um sich schneller zurechtzufinden und alle Möglichkeiten der App zu nutzen."
      },
      "captcha": {
        "hint": "Bestätigen Sie, dass Sie kein Roboter sind.",
        "sitekeyMissing": "reCAPTCHA ist nicht konfiguriert."
      },
      "errors": {
        "invalidEmail": "Geben Sie eine gültige E-Mail-Adresse ein",
        "nameRequired": "Vorname eingeben",
        "namePartsRequired": "Geben Sie Vor- und Nachnamen ein",
        "nameTooLong": "Vor- und Nachname dürfen jeweils höchstens 50 Zeichen lang sein",
        "passwordTooShort": "Das Passwort muss mindestens 6 Zeichen enthalten",
        "passwordsMismatch": "Die eingegebenen Passwörter unterscheiden sich",
        "requestFailed": "Fehler bei der Registrierung",
        "avatarUploadFailed": "Foto konnte nicht hochgeladen werden",
        "termsRequired": "Stimmen Sie den Nutzungsbedingungen zu, um fortzufahren"
      },
      "states": {
        "submitting": "Registrierung läuft…"
      }
    },
    "logoutScreen": {
      "states": {
        "inProgress": "…Abmeldung von Branzy"
      }
    },
    "loginView": {
      "notifications": {
        "authorized": "Anmeldung erfolgreich",
        "profileLoadFailed": "Das Profil konnte nach der Anmeldung nicht geladen werden",
        "invalidCredentials": "E-Mail oder Passwort ist falsch",
        "serverUnavailable": "Server nicht erreichbar. Versuchen Sie es später erneut.",
        "termsRequired": "Stimmen Sie den Nutzungsbedingungen zu, um fortzufahren"
      },
      "accessibility": {
        "logo": "Branzy"
      }
    },
    "authLanguageSwitcher": {
      "accessibility": {
        "label": "Sprache der Oberfläche"
      }
    }
  },
  "messenger": {
    "settings": {"privateChat": {"actions": {"share": "Teilen"}}, "shareContact": {"title": "Kontakt teilen", "send": "Senden", "success": "Kontakt gesendet", "error": "Der Kontakt konnte nicht gesendet werden. Tippen Sie erneut auf „Senden“."}},
    "soundBar": {
      "actions": {
        "cancel": "Aufnahme verwerfen",
        "stopAndSend": "Aufnahme beenden und senden"
      },
      "states": {
        "sending": "Wird gesendet…",
        "starting": "Wird gestartet…",
        "sendingVoice": "Sprachnachricht wird gesendet",
        "loading": "Wird geladen…"
      }
    },
    "slashCommandPopover": {
      "header": {
        "title": "Befehle"
      },
      "actions": {
        "settings": "Einstellungen"
      },
      "commands": {
        "task": {
          "label": "Aufgabe",
          "description": "Aufgabe erstellen und zuweisen"
        },
        "meeting": {
          "label": "Meeting",
          "description": "Meeting planen"
        },
        "call": {
          "label": "Anruf",
          "description": "Einen Video- oder Audioanruf in diesem Chat starten"
        },
        "gdrive": {
          "label": "Google Drive",
          "description": "Datei auf Google Drive hochladen und teilen"
        },
        "yadisk": {
          "label": "Yandex Disk",
          "description": "Datei auf Yandex Disk hochladen und teilen"
        },
        "dropbox": {
          "label": "Dropbox",
          "description": "Datei auf Dropbox hochladen und teilen"
        },
        "find": {
          "label": "Aufgabe finden",
          "description": "Eine Aufgabe auf dem Board finden und im Kanal veröffentlichen"
        }
      }
    },
    "inviteToast": {
      "header": {
        "title": "Einladung zu einem Projekt"
      },
      "states": {
        "invitedBy": "Eingeladen von {{name}}",
        "acceptError": "Einladung konnte nicht angenommen werden",
        "declineError": "Einladung konnte nicht abgelehnt werden"
      },
      "actions": {
        "dismiss": "Einladung ausblenden",
        "decline": "Ablehnen",
        "accept": "Annehmen"
      }
    },
    "chatComposer": {
      "actions": {
        "commands": "Befehle",
        "emoji": "Emojis",
        "stickers": "Sticker",
        "attachFile": "Datei anhängen",
        "voiceRecording": "Audioaufnahme"
      }
    },
    "widgets": {
      "callCard": {
        "header": {
          "call": "Anruf",
          "callNow": "Anruf · jetzt",
          "videoCall": "Videoanruf"
        },
        "states": {
          "expired": "Der Anruf ist abgelaufen",
          "ended": "Anruf beendet",
          "active": "Anruf läuft · {{participants}}",
          "empty": "Anruf gestartet – niemand im Raum",
          "public": "Für Externe geöffnet"
        },
        "participants": {
          "one": "{{count}} Teilnehmer",
          "few": "{{count}} Teilnehmer",
          "many": "{{count}} Teilnehmer"
        },
        "duration": {
          "hours": "{{hours}} Std. {{minutes}} Min.",
          "minutes": "{{count}} Min.",
          "seconds": "{{count}} Sek."
        },
        "actions": {
          "unavailable": "Anruf nicht verfügbar",
          "return": "Zum Anruf zurückkehren",
          "join": "Beitreten"
        }
      },
      "meetingCard": {
        "header": {
          "title": "Meeting"
        },
        "actions": {
          "open": "Öffnen →"
        }
      },
      "meetingWidget": {
        "currentUser": "Ich",
        "header": {
          "title": "Meeting"
        },
        "fields": {
          "titlePlaceholder": "Thema des Meetings",
          "dateTime": "Datum und Uhrzeit des Meetings",
          "call": "Anruf",
          "description": "Beschreibung",
          "descriptionPlaceholder": "Beschreibung"
        },
        "durations": {
          "fifteenMinutes": "15 Min.",
          "thirtyMinutes": "30 Min.",
          "oneHour": "1 Stunde",
          "twoHours": "2 Stunden"
        },
        "conference": {
          "branzy": "Branzy-Konferenz",
          "external": "Externe Videokonferenz"
        },
        "participants": {
          "one": "{{count}} Teilnehmer",
          "many": "{{count}} Teilnehmer"
        },
        "actions": {
          "close": "Schließen",
          "join": "Teilnehmen",
          "openLink": "Link öffnen",
          "removeConference": "Konferenz entfernen",
          "cancel": "Abbrechen",
          "create": "Meeting erstellen",
          "save": "Speichern"
        },
        "states": {
          "createError": "Meeting konnte nicht erstellt werden",
          "creating": "Wird erstellt…"
        },
        "modal": {
          "startTitle": "Beginn des Meetings"
        }
      },
      "findTaskWidget": {
        "header": {
          "title": "Aufgabe finden"
        },
        "fields": {
          "searchPlaceholder": "Geben Sie den Namen der Aufgabe ein"
        },
        "actions": {
          "close": "Schließen",
          "cancel": "Abbrechen",
          "publish": "Im Kanal veröffentlichen"
        }
      },
      "htmlCard": {
        "header": {
          "title": "E-Mail"
        },
        "actions": {
          "openInGmail": "In Gmail öffnen",
          "expand": "Erweitern",
          "collapse": "Reduzieren"
        },
        "states": {
          "truncated": "Die E-Mail wird nicht vollständig angezeigt"
        }
      },
      "contactCard": {
        "header": {
          "title": "Kontakt"
        },
        "actions": {
          "openProfile": "Profil öffnen"
        }
      },
      "taskCard": {
        "header": {
          "title": "Aufgabe"
        },
        "fields": {
          "assignee": "Verantwortlich",
          "dueDate": "Frist",
          "priority": "Priorität"
        },
        "priority": {
          "low": "Standard",
          "medium": "Mittel",
          "high": "Hoch",
          "critical": "Kritisch"
        },
        "actions": {
          "open": "Öffnen →"
        }
      },
      "taskWidget": {
        "header": {
          "title": "Aufgabe"
        },
        "fields": {
          "titlePlaceholder": "Name der Aufgabe",
          "project": "Projekt",
          "column": "Spalte",
          "participants": "Teilnehmer"
        },
        "states": {
          "noProject": "Nicht ausgewählt",
          "firstColumn": "Erster Status",
          "failedAllSubscribers": "Teilnehmer konnten der Aufgabe nicht hinzugefügt werden",
          "failedSubscribers": "Teilnehmer konnten nicht hinzugefügt werden: {{count}}"
        },
        "actions": {
          "close": "Schließen",
          "addParticipant": "Mitglied hinzufügen",
          "cancel": "Abbrechen",
          "create": "Aufgabe erstellen"
        }
      }
    }
  },
  "meetings": {
    "meetingsView": {
      "header": {
        "title": "Kalender"
      }
    },
    "colorPicker": {
      "label": "Farbe des Meetings",
      "default": "Standard",
      "colors": {
        "red": "Sonnenuntergang",
        "orange": "Glut",
        "amber": "Sand",
        "green": "Wiese",
        "teal": "Lagune",
        "blue": "Himmel",
        "violet": "Dämmerung",
        "pink": "Rosé"
      }
    },
    "meetingView": {
      "accessibility": {
        "close": "Meeting schließen",
        "save": "Änderungen speichern",
        "saveTitle": "Titel speichern",
        "settings": "Meeting-Einstellungen"
      },
      "fields": {
        "titlePlaceholder": "Thema des Meetings",
        "description": "Beschreibung",
        "descriptionEmpty": "Noch keine Beschreibung – zum Hinzufügen klicken",
        "members": "Teilnehmer",
        "durationChange": "zum Ändern klicken"
      },
      "rsvp": {
        "title": "Ihre Antwort",
        "accept": "Ich nehme teil",
        "decline": "Ich kann nicht"
      },
      "tabs": {
        "join": "Beitritt",
        "participants": "Teilnehmer",
        "summary": "Zusammenfassung",
        "transcript": "Transkript",
        "description": "Beschreibung"
      },
      "organizer": "Organisator",
      "status": {
        "accepted": "Nimmt teil",
        "declined": "Kann nicht",
        "pending": "Nicht geantwortet"
      },
      "emptyMembers": "Keine Teilnehmer",
      "actions": {
        "save": "Speichern",
        "cancelMeeting": "Meeting absagen",
        "copy": "Link kopieren",
        "delete": "Videokonferenz entfernen"
      },
      "cancel": {
        "confirm": "Meeting absagen? Das lässt sich nicht rückgängig machen."
      },
      "unsavedChanges": {
        "confirm": "Änderungen am Meeting speichern?"
      },
      "modal": {
        "dateTime": "Datum und Uhrzeit des Meetings",
        "duration": "Dauer"
      },
      "durations": {
        "minutes": "{{count}} Min.",
        "hour": "{{count}} Std.",
        "hoursMinutes": "{{hours}} Std. {{minutes}} Min."
      },
      "errors": {
        "load": "Meeting konnte nicht geladen werden",
        "save": "Änderungen konnten nicht gespeichert werden",
        "delete": "Meeting konnte nicht gelöscht werden",
        "respond": "Antwort konnte nicht gesendet werden",
        "externalAccess": "Der Zugang für externe Teilnehmer konnte nicht geöffnet werden"
      },
      "sendToChat": {
        "menuItem": "In den Chat senden",
        "title": "Meeting in den Chat senden"
      },
      "recurrence": {
        "menu": {
          "item": "Wiederholung"
        },
        "errors": {
          "createFailed": "Wiederkehrende Meetings konnten nicht erstellt werden"
        }
      }
    },
    "proposals": {
      "title": "Vorschläge",
      "decisions": "Entscheidungen",
      "preparing": "Die Zusammenfassung des Meetings wird erstellt…",
      "failed": "Das Transkript konnte nicht ausgewertet werden.",
      "empty": "Keine Vorschläge für dieses Meeting.",
      "createdIn": "Erstellt in",
      "project": "Projekt:",
      "changeProject": "Ändern",
      "agreed": "Vereinbart",
      "directives": "Aufträge ohne Bestätigung",
      "directivesHint": "Im Gespräch hat das niemand bestätigt. Prüfen Sie, ob sie Ihre sind.",
      "noteTasks": "Aufgaben",
      "noteTasksHint": "In „Meine Aufgaben“ erstellt",
      "calls": "Anrufe",
      "creating": "Wird erstellt…",
      "acceptAll": "Alle annehmen ({{count}})",
      "accept": "Annehmen",
      "okAlreadyCreated": "OK, bereits erstellt",
      "dismiss": "Verwerfen",
      "restore": "Wiederherstellen",
      "created": "Erstellt",
      "create": "Erstellen",
      "chooseProject": "Projekt auswählen",
      "onlyForYou": "nur für Sie",
      "dueDate": "bis {{date}}",
      "assignee": "Verantwortlich: {{names}}",
      "kind": {
        "task": "Aufgabe",
        "meeting": "Meeting",
        "reminder": "Erinnerung"
      },
      "errors": {
        "action": "Aktion konnte nicht ausgeführt werden"
      }
    },
    "meetingConferenceSection": {
      "ended": "Das Meeting ist beendet",
      "title": "Videokonferenz",
      "join": "Teilnehmen",
      "openLink": "Dem Anruf beitreten",
      "add": "Hinzufügen",
      "copy": "Link kopieren",
      "delete": "Videokonferenz entfernen",
      "saveError": "Link konnte nicht gespeichert werden"
    },
    "callRecording": {
      "rowReady": "{{duration}} · Transkript fertig",
      "rowReadyMany": "Aufnahmen: {{count}} · {{duration}} · Transkript fertig",
      "rowProcessing": "Wird verarbeitet…",
      "rowFailed": "Aufnahme konnte nicht verarbeitet werden",
      "button": "Anrufaufzeichnung",
      "processing": "Anrufaufzeichnung · wird verarbeitet",
      "failed": "Anrufaufzeichnung · Verarbeitungsfehler",
      "endedNoRecording": "Der Anruf ist beendet, keine Aufzeichnung",
      "title": "Anrufaufzeichnung",
      "close": "Schließen",
      "loading": "Aufnahme wird geladen…",
      "noAccess": "Kein Zugriff auf die Aufzeichnung dieses Anrufs",
      "notReady": "Die Aufnahme wird noch verarbeitet",
      "loadError": "Aufnahme konnte nicht geladen werden",
      "audioMissing": "Der Ton der Aufnahme ist nicht verfügbar",
      "part": "Aufnahme {{n}}",
      "participants": "Teilnehmer",
      "transcript": "Transkript",
      "empty": "In der Aufnahme wurde keine Sprache erkannt",
      "follow": "Zur aktuellen Stelle",
      "play": "Abspielen",
      "pause": "Pause",
      "guest": "Gast",
      "speed": "Geschwindigkeit"
    },
    "conferenceMenuButton": {
      "addTitle": "Videokonferenz hinzufügen",
      "conference": "Konferenz",
      "defaultTopic": "Meeting in Branzy"
    },
    "callAccessToggle": {
      "publicLabel": "Zugang für externe Nutzer öffnen",
      "externalParticipants": "Externe Teilnehmer zulassen",
      "externalDescription": "Jeder mit dem Link tritt dem Anruf ohne Branzy-Konto bei und wird als Gast gekennzeichnet.",
      "publicInfo": "Für externe Teilnehmer geöffnet",
      "changeError": "Der Zugang zum Anruf konnte nicht geändert werden"
    },
    "copyIconButton": {
      "copy": "Kopieren",
      "copied": "Kopiert"
    },
    "meetingParticipantsTable": {
      "currentUser": "Ich",
      "defaultMeeting": "Meeting",
      "fields": {
        "members": "Teilnehmer"
      },
      "schedule": {
        "current": "Aktuelles Meeting",
        "new": "Neues Meeting",
        "unavailable": "Zeitplan nicht verfügbar"
      },
      "accessibility": {
        "removeMember": "Teilnehmer entfernen",
        "removeEmail": "{{email}} entfernen"
      },
      "actions": {
        "addMember": "Mitglied hinzufügen"
      },
      "remove": {
        "title": "Mitglied entfernen?",
        "confirm": "Bestätigen"
      }
    },
    "durations": {
      "fifteen": "15 Min.",
      "thirty": "30 Min.",
      "oneHour": "1 Stunde",
      "twoHours": "2 Stunden",
      "threeHours": "3 Stunden",
      "oneDay": "1 Tag"
    },
    "meetingRecurrenceModal": {
      "header": {
        "title": "Wiederholung"
      },
      "actions": {
        "create": "Erstellen",
        "saving": "Wird erstellt…"
      },
      "period": {
        "label": "Verlängern um",
        "value": "{{count}} Mon.",
        "accessibility": "Wiederholungszeitraum in Monaten"
      },
      "frequency": {
        "label": "Alle",
        "week": "Woche",
        "twoWeeks": "2 Wochen",
        "month": "Monat"
      }
    },
    "meetingDeleteModal": {
      "header": {
        "title": "Meeting absagen?"
      },
      "description": "Das lässt sich nicht rückgängig machen.",
      "actions": {
        "confirm": "Meeting absagen",
        "deleting": "Wird abgesagt…"
      },
      "series": {
        "following": "Alle folgenden Meetings löschen"
      }
    }
  },
  "project": {
    socket: { status: { noConnection: "Warten auf Verbindung", serverNotResponding: "Server antwortet nicht", emitError: "Senden fehlgeschlagen. Versuchen Sie es erneut.", reauthRequired: "Sitzung abgelaufen. Bitte erneut anmelden." } },
    "column": { "editor": { "edit": "Status bearbeiten", "name": "Statusname", "delete": "Löschen", "confirmDelete": "Ja, löschen", "cancel": "Abbrechen", "notEmpty": "Zuerst Aufgaben verschieben oder löschen" } },
    "shell": { "filter": "Filter", "clearFilter": "Filter zurücksetzen", "notifications": "Benachrichtigungen", "moveToColumn": "Status ändern", "bulkStageError": "Einige Aufgaben konnten nicht aktualisiert werden. Bitte erneut versuchen.", "deleting": "Wird gelöscht", "moving": "Wird verschoben", "updating": "Wird aktualisiert" },
    "card": {
      "priority": {
        "low": "Standard"
      }
    },
    "filter": {
      "priority": {
        "low": "Standard"
      }
    },
    "menu": {
      "team": "Team",
      "settings": "Einstellungen",
      "open": "Projektmenü"
    },
    "task": {
      "header": {
        "addDueDate": "Frist hinzufügen",
        "noDueDate": "Keine Frist",
        "dueBy": "Bis {{date}}",
        "changeStatus": "Status ändern",
        "statusProgress": "Fortschritt der Aufgabe",
        "completeStage": "Aktuellen Status abschließen",
        "reopenStage": "Status wieder in Bearbeitung setzen",
        "countdown": {
          "remaining": {
            "one": "Noch {{count}} Tag",
            "few": "Noch {{count}} Tage",
            "many": "Noch {{count}} Tage"
          },
          "overdue": {
            "one": "{{count}} Tag überfällig",
            "few": "{{count}} Tage überfällig",
            "many": "{{count}} Tage überfällig"
          }
        }
      },
      "priority": {
        "selectTitle": "Priorität auswählen",
        "modal": {
          "title": "Priorität",
          "submit": "Auswählen"
        },
        "low": {
          "label": "Standard",
          "description": "Normaler Arbeitsablauf"
        },
        "medium": {
          "label": "Mittel",
          "description": "Erfordert Aufmerksamkeit"
        },
        "high": {
          "label": "Hoch",
          "description": "Zuerst erledigen"
        },
        "critical": {
          "label": "Kritisch",
          "description": "Erfordert sofortige Aufmerksamkeit"
        }
      },
      "messages": {
        "forward": "Weiterleiten",
        "forwardTitle": "Nachricht weiterleiten",
        "forwardSend": "Senden",
        "forwarded": "Nachricht weitergeleitet",
        "forwardError": "Nachricht konnte nicht weitergeleitet werden",
        "forwardedLabel": "Weitergeleitete Nachricht",
        "viaAgent": "Agent",
        "translation": {
          "title": "Nachrichten übersetzen",
          "menuOn": "Übersetzung: {{language}}",
          "off": "Aus",
          "readingIn": "Ich lese auf: {{language}}",
          "pickerTitle": "Diesen Chat lesen auf…",
          "hint": "Nachrichten anderer Teilnehmer werden in diese Sprache übersetzt. Ihre eigenen Nachrichten schreiben Sie wie gewohnt.",
          "auto": "Automatisch",
          "chooseTarget": "Übersetzen in…",
          "close": "Übersetzung ausschalten",
          "from": "Übersetzen aus",
          "to": "Übersetzen nach",
          "fromPickerTitle": "Originalsprache",
          "toPickerTitle": "Übersetzen in",
          "saveError": "Die Übersetzungssprache konnte nicht geändert werden",
          "translateMessage": "Übersetzen",
          "translating": "Wird übersetzt…",
          "failedRetry": "Übersetzung fehlgeschlagen · Erneut versuchen",
          "showOriginal": "Übersetzt · Original anzeigen",
          "showTranslation": "Übersetzung anzeigen"
        }
      },
      "date": {
        "relative": {
          "afterTomorrow": "Übermorgen",
          "tomorrow": "Morgen",
          "today": "Heute",
          "yesterday": "Gestern",
          "overdue": "Überfällig"
        },
        "progress": {
          "summary": "Vergangen: {{elapsed}} T. · Verbleibend: {{remaining}} T.",
          "overdue": "Überfällig: {{count}} T."
        }
      },
      "changes": {
        "noDate": "—",
        "createdLabel": "Erstellt",
        "spentTitle": "Zeit pro Status",
        "infoTitle": "Information"
      },
      "subscribers": {
        "sectionTitle": "Teilnehmer",
        "addParticipantTooltip": "Mitglied hinzufügen",
        "addToTaskTitle": "Zur Aufgabe hinzufügen",
        "outsideTitle": "Nicht in diesem Projekt",
        "needsApproval": "Genehmigung erforderlich",
        "onApproval": "In Genehmigung",
        "approvedAssignment": "Genehmigt",
        "searchPlaceholder": "Im Team suchen",
        "addButton": "Hinzufügen",
        "addedBadge": "Hinzugefügt",
        "notFoundDescription": "Nutzer in diesem Projekt nicht gefunden. Sie können ihn in den Projekteinstellungen einladen.",
        "inviteUser": "Zum Projekt einladen",
        "message": "Nachricht",
        "messageTooltip": "Nachricht schreiben",
        "actionsTooltip": "Aktionen",
        "responsible": "Verantwortlich",
        "assignResponsible": "Als Verantwortlichen festlegen",
        "removeResponsible": "Verantwortung entziehen",
        "removeFromTaskButton": "Aus der Aufgabe entfernen",
        "empty": "Keine Teilnehmer"
      }
    },
    "board": {
      "card": {
        "dueDate": {
          "inDays": "In {{count}} T."
        }
      }
    },
    "settings": {
      "pageTitle": "Projekteinstellungen",
      "title": "Einstellungen",
      "nav": {
        "ariaLabel": "Einstellungsbereiche"
      },
      "tabs": {
        "general": "Allgemein",
        "team": "Team",
        "notifications": "Benachrichtigungen",
        "access": "Zugriff"
      },
      "general": {
        "projectName": {
          "label": "Projektname",
          "placeholder": "Projektname",
          "save": "Speichern",
          "edit": "Ändern"
        },
        "deleteProject": {
          "title": "Projekt löschen",
          "description": "Das Projekt verschwindet sofort aus den Listen aller Nutzer. Nach 30 Tagen wird es endgültig gelöscht und kann nicht wiederhergestellt werden.",
          "button": "Projekt löschen",
          "errors": {
            "default": "Projekt konnte nicht gelöscht werden"
          },
          "modal": {
            "title": "Löschen des Projekts bestätigen",
            "cancel": "Abbrechen",
            "pending": "Wird gelöscht…",
            "confirm": "Löschen bestätigen",
            "description": "Das lässt sich nicht rückgängig machen. Geben Sie zur Bestätigung den genauen Projektnamen ein.",
            "inputHint": "Geben Sie den Projektnamen ein: {{projectName}}",
            "inputPlaceholder": "Projektname"
          }
        },
        "exit": {
          "title": "Projekt verlassen",
          "description": "Nach dem Verlassen sind die Aufgaben und Benachrichtigungen des Projekts für Sie nicht mehr zugänglich. Um wieder Zugriff auf das Board zu erhalten, brauchen Sie eine Einladung eines Projektmitglieds.",
          "button": "Projekt verlassen",
          "modal": {
            "title": "Projekt verlassen",
            "cancel": "Abbrechen",
            "confirm": "Ja, Projekt verlassen",
            "description": "Nach dem Verlassen sind die Aufgaben und Benachrichtigungen des Projekts für Sie nicht mehr zugänglich. Um wieder Zugriff auf das Board zu erhalten, brauchen Sie eine Einladung eines Projektmitglieds."
          }
        },
        "projectImage": {
          "imageModalTitle": "Bildauswahl",
          "imageChooseButton": "Bild auswählen",
          "imageCloseButton": "Schließen",
          "imageSaveButton": "Speichern"
        }
      },
      "notifications": {
        "title": "Einstellungen für E-Mail-Benachrichtigungen zu Ereignissen",
        "upcomingTasks": {
          "label": "Benachrichtigen, wenn die Frist einer Aufgabe morgen ansteht",
          "description": "Die Benachrichtigung wird an alle Teilnehmer der Aufgabe per Push und/oder E-Mail gesendet, je nach ihren persönlichen Benachrichtigungseinstellungen."
        },
        "todaysTasks": {
          "label": "Benachrichtigen, wenn die Frist einer Aufgabe heute ansteht",
          "description": "Die Benachrichtigung wird an alle Teilnehmer der Aufgabe per Push und/oder E-Mail gesendet, je nach ihren persönlichen Benachrichtigungseinstellungen."
        },
        "expiredTasks": {
          "label": "Über überfällige Aufgaben benachrichtigen",
          "description": "Die Benachrichtigung wird an alle Teilnehmer der Aufgabe per Push und/oder E-Mail gesendet, je nach ihren persönlichen Benachrichtigungseinstellungen."
        }
      },
      "team": {
        "title": "Projektteam",
        "actions": {
          "invite": "Einladen"
        },
        "search": {
          "placeholder": "Nutzer per E-Mail finden"
        },
        "empty": "Dieses Projekt hat noch keine Mitglieder…",
        "invite": "Zum Projekt einladen",
        "errors": {
          "inviteError": "Fehler bei der Einladung"
        },
        "group": {
          "disconnected": "Team getrennt, die Personen bleiben in der Gruppe",
          "hint": "Teammitglieder treten der Gruppe sofort bei. Solange das Team verbunden ist, werden Änderungen seiner Mitglieder in die Gruppe übernommen."
        },
        "sections": { "teams": "Teams", "users": "Benutzer" },
        "linked": {
          "disconnect": "Team trennen",
          "disconnected": "Team getrennt, die Personen bleiben im Projekt",
          "updated": "Teamberechtigungen aktualisiert",
          "error": "Team konnte nicht geändert werden",
          "permissionsHint": "Änderungen gelten für alle Teammitglieder in diesem Projekt und ersetzen ihre persönlichen Berechtigungen."
        },
        "modal": {
          "title": "Mitglied einladen",
          "pickTitle": "Suchen Sie eine Person zum Einladen",
          "alreadyInProject": "Der Nutzer ist bereits im Projekt",
          "changeTarget": "Auswahl ändern",
          tabs: { users: "Benutzer", teams: "Teams" },
          teams: {
            sent: "Gesendete Einladungen: {{count}}",
            added: "Zum Projekt hinzugefügt: {{count}}",
            nobody: "Team verknüpft, alle Mitglieder sind bereits im Projekt",
            description: "Teammitglieder kommen sofort mit diesen Berechtigungen ins Projekt. Solange das Team verknüpft ist, werden Änderungen an den Mitgliedern ins Projekt übernommen.",
            empty: "Du bist noch in keinem Team",
          },
          "permissionsLabel": "Rechte des Nutzers",
          "lookup": {
            "notFoundDescription": "Dieser Nutzer ist nicht bei Branzy registriert – wir senden ihm eine E-Mail mit der Einladung zur Registrierung. Nach der Registrierung kann er die Einladung zum Projekt annehmen.",
            "foundDescription": "Diesem Nutzer wird eine Einladung gesendet.",
            "selectedDescription": "Alle Ausgewählten erhalten eine Einladung mit diesen Berechtigungen."
          },
          "actions": {
            "close": "Schließen",
            next: "Weiter",
            addTeams: "Zum Projekt hinzufügen",
            "sendInvite": "Einladung senden"
          }
        },
        "teamMate": {
          "role": {
            "admin": "Administrator",
            "viewer": "Beobachter"
          },
          "lastActivity": "Letzte Aktivität:",
          "actions": {
            "closeDetails": "Details ausblenden",
            "openDetails": "Details anzeigen",
            "removeUserTooltip": "Mitglied aus dem Projekt entfernen",
            "remove": "Aus dem Projekt entfernen",
            "close": "Schließen"
          },
          "permissions": {
            "functionalTitle": "Zugriffsrechte",
            "createTask": "Aufgaben erstellen",
            "createTaskDesc": "Das Mitglied kann neue Aufgaben im Projekt erstellen.",
            "createChannels": "Kanäle erstellen",
            "createChannelsDesc": "Das Mitglied kann Projektkanäle erstellen.",
            "updateDates": "Daten ändern",
            "updateDatesDesc": "Erlaubt, Start- und Enddaten von Aufgaben zu ändern.",
            "updateColumn": "Status ändern",
            "updateColumnDesc": "Erlaubt, den Status von Aufgaben zu ändern.",
            "updatePriority": "Priorität ändern",
            "updatePriorityDesc": "Erlaubt, die Priorität von Aufgaben zu ändern.",
            "updateLabel": "Labels ändern",
            "updateLabelDesc": "Erlaubt, Labels von Aufgaben zuzuweisen und zu ändern.",
            "projectSettingsEntrance": "Zugriff auf die Projekteinstellungen",
            "projectSettingsEntranceDesc": "Erlaubt, die Projekteinstellungen zu öffnen und die Konfiguration zu ändern.",
            "updateSuccess": "Rechte des Nutzers aktualisiert"
          }
        }
      }
    }
  },
  "shop": {
    "addonsView": {
      "header": {
        "title": "Erweiterungen"
      },
      "actions": {
        "connect": "Verbinden",
        "disconnect": "Trennen",
        "cancel": "Abbrechen"
      },
      "scopes": {
        "project": "Projekt",
        "personal": "Persönlich"
      },
      "states": {
        "loading": "Wird geladen…",
        "loadingProjects": "Projekte werden geladen…",
        "connecting": "Verbindung wird hergestellt…",
        "disconnecting": "Verbindung wird getrennt…",
        "noProjects": "Keine Projekte verfügbar.",
        "projectsLoadError": "Projekte konnten nicht geladen werden",
        "projectFallback": "Projekt",
        "connectError": "Integration konnte nicht verbunden werden",
        "connectGmailError": "Gmail konnte nicht verbunden werden",
        "connectGoogleCalendarError": "Google Kalender konnte nicht verbunden werden",
        "connectOutlookCalendarError": "Outlook-Kalender konnte nicht verbunden werden",
        "connectYandexDiskError": "Yandex Disk konnte nicht verbunden werden",
        "connectGoogleDriveError": "Google Drive konnte nicht verbunden werden",
        "connectDropboxError": "Dropbox konnte nicht verbunden werden",
        "authUrlError": "Verbindungslink konnte nicht abgerufen werden",
        "projectPermissionError": "Sie haben keine Berechtigung, die Integration mit diesem Projekt zu verbinden",
        "disconnectError": "Integration konnte nicht getrennt werden",
        "disconnected": "Integration getrennt"
      },
      "modals": {
        "chooseProjectTitle": "Wählen Sie ein Projekt, um {{name}} zu verbinden",
        "chooseProjectDescription": "Die Integration wird mit dem gewählten Projekt verbunden.",
        "disconnectTitle": "{{name}} trennen?",
        "disconnectDescription": "Möchten Sie diese Erweiterung wirklich trennen?"
      },
      "categories": {
        "mail": {
          "name": "E-Mail",
          "description": "Empfangen Sie E-Mails in Branzy und antworten Sie direkt aus dem Chat."
        },
        "cloud_storage": {
          "name": "Cloud-Speicher",
          "description": "Verbinden Sie Dienste, um Dateien aus dem Chat hochzuladen und zu teilen."
        },
        "calendars": {
          "name": "Kalender",
          "description": "Planen Sie Termine und Meetings im Kalender."
        },
        "communication": {
          "name": "Kommunikation",
          "description": "Erstellen Sie Videomeeting-Links direkt aus dem Chat."
        },
        "task_trackers": {
          "name": "Aufgabenverwaltung",
          "description": "Erstellen Sie Aufgaben und verknüpfen Sie sie mit externen Systemen."
        }
      },
      "integrations": {
        "gmail": {
          "name": "Gmail",
          "description": "Empfangen Sie E-Mails in Branzy und antworten Sie aus dem Chat"
        },
        "google_calendar": {
          "name": "Google Kalender",
          "description": "Meetings und Termine in Ihrem persönlichen Kalender"
        },
        "outlook_calendar": {
          "name": "Outlook-Kalender",
          "description": "Meetings und Termine in Ihrem Outlook- / Microsoft-365-Kalender"
        },
        "yandex_disk": {
          "name": "Yandex Disk",
          "description": "Laden Sie Dateien direkt aus dem Chat mit dem Befehl /yadisk hoch"
        },
        "google_drive": {
          "name": "Google Drive",
          "description": "Laden Sie Dateien direkt aus dem Chat mit dem Befehl /gdrive_add hoch"
        },
        "dropbox": {
          "name": "Dropbox",
          "description": "Laden Sie Dateien direkt aus dem Chat mit dem Befehl /dropbox hoch"
        }
      }
    }
  },
  "navigation": {
    "bottomMenu": {
      "navigation": {
        "projects": "Projekte",
        "messages": "Nachrichten",
        "profile": "Profil"
      }
    },
    "leftMenu": {
        sections: { company: "Unternehmen" },
      "accessibility": {
        "profile": "Ihr Profil",
        "bottomNavigation": "Untere Navigation",
        "openProjectList": "Projektliste öffnen"
      },
      "navigation": {
        "tasks": "Aufgaben",
        "chats": "Chats",
        "meetings": "Kalender",
        "results": "Ergebnisse"
      },
      "projects": {
        "noActiveProject": "Projekt auswählen",
        "title": "Projekt",
        "create": "Projekt erstellen",
        "settings": "Projekteinstellungen"
      },
      "chats": {
        "emptyPreview": "Noch keine Nachrichten",
        "title": "Direktchats"
      },
      "profile": {
        "title": "Profil",
        "settings": "Einstellungen",
        "integrations": "Erweiterungen"
      },
      "subscription": {
        "title": "Abo",
        "free": "Kein Abo",
        "personalPro": "Personal Pro",
        "teamPro": "Pro",
        "pending": "Zahlung ausstehend",
        "unknown": "Status nicht verfügbar"
      }
    }
  },
  "app": {
    "app": {
      "notFound": {
        "message": "Branzy-Seite nicht gefunden",
        "code": "404"
      }
    }
  },
  "home": {
    "homeWelcome": {
      "sections": {
        "topProjects": "Meine Projekte",
        "unreadChats": "Nachrichten",
        "recentTasks": "Zuletzt bearbeitete Aufgaben"
      }
    }
  },
  "pwa": {
    "update": {
      "title": "Eine neue Version ist verfügbar",
      "action": "Aktualisieren",
      "close": "Später",
    },
    "pwaInstallBanner": {
      "accessibility": {
        "close": "Schließen"
      },
      "header": {
        "title": "Branzy als App installieren?",
        "description": "Schneller Zugriff vom Startbildschirm und ein eigenes Fenster ohne Adressleiste."
      },
      "actions": {
        "install": "Installieren"
      }
    }
  },
  "dev": {
    "errorBoundary": {
      "header": {
        "title": "Etwas ist schiefgelaufen"
      },
      "content": {
        "description": "Die App konnte diese Seite nicht anzeigen. Meist hilft ein Neuladen – Ihre Daten gehen nicht verloren."
      },
      "actions": {
        "reload": "Seite neu laden"
      },
      "details": {
        "summary": "Details für Entwickler"
      }
    }
  },
  "components": {
    "paywall": {
      "brand": "BRANZY-TARIFE",
      "header": {
        "title": "Wählen Sie den passenden Tarif",
        "subtitle": "Testen Sie 30 Tage lang alles kostenlos und wählen Sie dann Pro. Chats bleiben kostenlos"
      },
      "billing": {
        "ariaLabel": "Abrechnungszeitraum",
        "year": "Jährliche Zahlung",
        "month": "Monatliche Zahlung",
        "recommended": "Günstiger",
        "save": "{{amount}} sparen"
      },
      "states": {
        "loading": "Tarife werden geladen…"
      },
      "errors": {
        "load": "Die Abo-Optionen konnten nicht geladen werden."
      },
      "comparison": {
        "title": "Tarifvergleich",
        "subtitle": "In den ersten 30 Tagen ist alles enthalten. Danach bleiben Chats kostenlos, der Rest erfordert ein Abo.",
        "feature": "Funktion",
        "free": "Testphase",
        "pro": "Pro",
        "freeTeamSize": "Ohne Kreditkarte",
        "alwaysFree": "Immer kostenlos",
        "trial": "30 Tage",
        "rows": {
          "chats": {
            "label": "Chats, Gruppen und 1:1-Anrufe"
          },
          "tasks": {
            "label": "Aufgaben und Boards"
          },
          "meetings": {
            "label": "Meetings und Kalender"
          },
          "workChats": {
            "label": "Aufgaben- und Meeting-Chats"
          },
          "recording": {
            "label": "Anrufaufzeichnung und Transkripte"
          }
        }
      },
      "notifications": {
        "freeSelected": "Chats bleiben kostenlos. Alles andere ist in der Testphase und mit einem Abo verfügbar.",
        "providerUnavailable": "Die Pro-Zahlung ist verfügbar, sobald ein neuer Zahlungsanbieter angebunden ist."
      },
      "free": {
        "title": "Testphase",
        "forever": "30 Tage",
        "actions": {
          "continue": "Nicht jetzt",
          "noCardRequired": "Keine Karte erforderlich"
        }
      },
      "pro": {
        "titlePersonal": "Personal Pro",
        "titleTeam": "Pro",
        "recommended": "Empfohlen",
        "seats": {
          "label": "Teamgröße",
          "count_one": "{{count}} Nutzer",
          "count_other": "{{count}} Nutzer",
          "yourTeamSize": "Größe Ihres Teams",
          "discountLabel": "Teamrabatt",
          "discount": "Rabatt nach Teamgröße: {{discount}} %"
        },
        "modal": {
          "title": "Teamgröße wählen",
          "subtitle": "Geben Sie die Anzahl der Nutzer an und prüfen Sie vor dem Kauf die Gesamtkosten.",
          "close": "Schließen",
          "cancel": "Abbrechen"
        },
        "price": {
          "perMonth": "pro Monat",
          "total": "{{price}} gesamt",
          "monthlyEquivalent": "pro Monat",
          "perUserMonth": "pro Nutzer / Monat",
          "monthlyTotal": "{{price}} / Monat",
          "annualTotal": "{{price}} / Jahr",
          "annualHint": "Bei jährlicher Zahlung",
          "monthlyHint": "Bei monatlicher Zahlung",
          "discount": "Statt {{gross}} pro Monat · {{discount}} % Rabatt für {{users}}",
          "teamHint": "Preis für das gesamte Team. Der Inhaber belegt den ersten Platz der Lizenz."
        },
        "features": {
          "free": "Chats, Gruppen und 1:1-Anrufe",
          "freeDescription": "Nachrichten und Anrufe zu zweit bleiben für immer kostenlos.",
          "teamwork": "Arbeiten Sie gemeinsam in geteilten Projekten",
          "teamworkDescription": "Laden Sie Kollegen ein, weisen Sie Aufgaben zu und halten Sie Updates, Dateien und Diskussionen in einem gemeinsamen Bereich zusammen.",
          "voiceNotes": "Verwandeln Sie Sprachnotizen in durchsuchbaren Text",
          "voiceNotesDescription": "Finden Sie Ideen und Entscheidungen sofort, ohne jede Nachricht erneut anzuhören.",
          "meetings": "Zeichnen Sie Meetings auf und erhalten Sie ein Transkript",
          "meetingsDescription": "Bewahren Sie jede Besprechung als Aufnahme und fertiges Textprotokoll auf.",
          "integrations": "Binden Sie Codex und Claude in Ihren Arbeitsablauf ein",
          "integrationsDescription": "Nutzen Sie KI dort, wo Sie arbeiten: zum Planen, Schreiben und Voranbringen Ihrer Projekte."
        },
        "actions": {
          "choose": "Auswählen",
          "selectYearly": "Personal Pro für ein Jahr kaufen · {{price}}",
          "selectYearlyTeam": "Pro für ein Jahr für {{users}} kaufen · {{price}}",
          "selectMonthly": "Personal Pro kaufen · {{price}}",
          "selectMonthlyTeam": "Pro für {{users}} kaufen · {{price}}",
          "buying": "Lizenz wird aktiviert…",
          "instantAccess": "Sofortiger Zugang nach der Zahlung"
        }
      },
      "faq": {
        "title": "Noch Fragen?",
        "subtitle": "Alles, was Sie vor dem Wechsel zu Pro wissen sollten",
        "cancel": {
          "question": "Kann ich das Abo jederzeit kündigen?",
          "answer": "Ja. Sie können die Verlängerung jederzeit deaktivieren, und Pro bleibt bis zum Ende des bezahlten Zeitraums aktiv."
        },
        "change": {
          "question": "Kann ich Tarif, Teamgröße oder Verlängerung später ändern?",
          "answer": "Ja. Sie können Tarif und Nutzerzahl ändern oder die Verlängerung jederzeit deaktivieren."
        },
        "pro": {
          "question": "Was ist in Pro enthalten?",
          "answer": "Nach der 30-tägigen Testphase schaltet Pro Aufgaben, Meetings, Aufgaben- und Meeting-Chats, Anrufaufzeichnung und Transkripte frei. Chats und 1:1-Anrufe sind immer kostenlos."
        },
        "reassurance": {
          "private": {
            "title": "Ihre Daten sind geschützt"
          },
          "cancel": {
            "title": "Jederzeit kündbar"
          },
          "fast": {
            "title": "In weniger als einer Minute zu Pro wechseln"
          }
        }
      },
      "footer": "Nutzerzahl und Tarif lassen sich später ändern. Die Verlängerung kann jederzeit deaktiviert werden."
    },
    "paywallRequiredModal": {
      "title": "Abo erforderlich",
      "defaultMessage": "Ihre Testphase ist beendet. Für diese Aktion ist ein Abo nötig – Chats bleiben kostenlos.",
      "actions": {
        "later": "Später",
        "upgrade": "Abo abschließen"
      }
    },
    "avatar": {
      "accessibility": {
        "deletedAccount": "Gelöschtes Konto"
      }
    },
    "autoResizeTextarea": {
      "accessibility": {
        "openMenu": "Menü öffnen"
      },
      "actions": {
        "menu": "Menü"
      }
    },
    "createModal": {
      "accessibility": {
        "close": "Fenster schließen"
      },
      "actions": {
        "cancel": "Abbrechen",
        "create": "Erstellen"
      }
    },
    "modalView": {
      "accessibility": {
        "dialog": "Dialogfenster"
      },
      "actions": {
        "close": "Schließen"
      }
    },
    "snackBar": {
      "accessibility": {
        "close": "Benachrichtigung schließen"
      }
    },
    "statusSnackbar": {
      "time": {
        "seconds": "s"
      }
    },
    "lastSeen": {
      "states": {
        "now": "jetzt",
        "online": "Gerade online",
        "recently": "Kürzlich"
      },
      "relative": {
        "daysAgo": "vor {{count}} T.",
        "hoursAgo": "vor {{count}} Std."
      }
    },
    "sendCardToChat": {
      "send": "Senden",
      "success": "In den Chat gesendet",
      "partialError": "Nicht in alle Chats konnte gesendet werden. Tippen Sie auf „Senden“, um es erneut zu versuchen."
    },
    "chatPickerModal": {
      "title": "Chats auswählen",
      "done": "Fertig"
    },
    "chatPicker": {
      "kind": {
        "task": "Aufgabe",
        "meeting": "Meeting",
        "group": "Gruppe"
      },
      "deselect": "Entfernen",
      "noSelection": "Kein Chat ausgewählt",
      "loading": "Wird geladen…",
      "empty": "Keine Chats verfügbar"
    },
    "userPickerModal": {
      "header": {
        "title": "Mitglied hinzufügen"
      },
      "actions": {
        "done": "Fertig"
      }
    },
    "userPicker": {
      "search": {
        "hintWithEmail": "Beginnen Sie, einen Namen oder eine E-Mail-Adresse einzugeben",
        "hint": "Beginnen Sie, einen Vor- oder Nachnamen einzugeben",
        "tooShort": "Geben Sie mindestens zwei Zeichen ein",
        "emailHint": "Tippen Sie auf das Häkchen, um per E-Mail einzuladen",
        "empty": "Niemand gefunden",
        "placeholderWithEmail": "Suche nach Name oder E-Mail",
        "placeholder": "Nutzer suchen"
      },
      "contacts": {
        "empty": "Hier erscheinen Personen, mit denen Sie privat schreiben. Finden Sie die gewünschte Person über die Suche."
      },
      "actions": {
        "deselect": "Entfernen",
        "addEmail": "Per E-Mail einladen",
        "closeSearch": "Suche schließen"
      },
      "header": {
        "contacts": "Meine Kontakte"
      },
      "states": {
        "loading": "Wird geladen…",
        "loadError": "Liste konnte nicht geladen werden"
      }
    },
    "globalSearchModal": {
      "header": {
        "title": "Suche"
      },
      "fields": {
        "placeholder": "Schnellsuche"
      },
      "tabs": {
        "tasks": "Aufgaben",
        "contacts": "Personen und Gruppen",
        "messages": "Nachrichten"
      },
      "sections": {
        "directMatches": "Direkte Treffer",
        "similarTasks": "Ähnliche Aufgaben",
        "hasChat": "Chat vorhanden",
        "sameCompany": "Ihr Unternehmen",
        "otherContacts": "Weitere"
      },
      "resultTypes": {
        "group": "Gruppe",
        "direct": "Direktchat"
      },
      "results": {
        "emptyMessage": "Nachricht"
      },
      "actions": {
        "clear": "Löschen",
        "close": "Schließen"
      },
      "states": {
        "noResults": "Nichts gefunden"
      }
    },
    "datePickerTW": {
      "navigation": {
        "previousMonth": "Vorheriger Monat",
        "nextMonth": "Nächster Monat"
      },
      "fields": {
        "time": "Uhrzeit"
      },
      "actions": {
        "noDate": "Ohne Datum"
      },
      "quickPicks": {
        "today": "Heute",
        "tomorrow": "Morgen",
        "afterTomorrow": "Übermorgen",
        "inWeek": "In einer Woche",
        "inTwoWeeks": "In 2 Wochen",
        "inMonth": "In einem Monat"
      }
    },
    "file": {
      "actions": {
        "download": "Herunterladen",
        "open": "Öffnen",
        "drag": "Datei hierher ziehen",
        "more": "Weitere Aktionen",
        "rename": "Umbenennen",
        "delete": "Löschen",
        "saveName": "Dateinamen speichern",
        "save": "Speichern",
        "closeVideo": "Video schließen"
      },
      "states": {
        "videoLoading": "Wird geladen…",
        "videoLoadError": "Video konnte nicht geladen werden"
      },
      "units": {
        "bytes": "Bytes"
      }
    },
    "floatingTextarea": {
      "accessibility": {
        "research": "Recherchieren: Internetsuche starten"
      },
      "actions": {
        "research": "Recherchieren",
        "find": "Finden"
      },
      "states": {
        "searching": "Suche läuft…"
      }
    },
    "roadmap": {
      "actions": {
        "removeRelation": "Verknüpfung entfernen"
      }
    },
    "messenger": {
      "widgets": {
        "callCard": {
          "header": {
            "call": "Anruf",
            "callNow": "Anruf · jetzt",
            "videoCall": "Videoanruf"
          },
          "states": {
            "expired": "Der Anruf ist abgelaufen",
            "ended": "Anruf beendet",
            "active": "Anruf läuft · {{participants}}",
            "empty": "Anruf gestartet – niemand im Raum",
            "public": "Für Externe geöffnet"
          },
          "participants": {
            "one": "{{count}} Teilnehmer",
            "few": "{{count}} Teilnehmer",
            "many": "{{count}} Teilnehmer"
          },
          "duration": {
            "hours": "{{hours}} Std. {{minutes}} Min.",
            "minutes": "{{count}} Min.",
            "seconds": "{{count}} Sek."
          },
          "actions": {
            "unavailable": "Anruf nicht verfügbar",
            "return": "Zum Anruf zurückkehren",
            "join": "Beitreten"
          }
        },
        "meetingCard": {
          "header": {
            "title": "Meeting"
          },
          "actions": {
            "open": "Öffnen →"
          }
        },
        "meetingWidget": {
          "currentUser": "Ich",
          "header": {
            "title": "Meeting"
          },
          "fields": {
            "titlePlaceholder": "Thema des Meetings",
            "dateTime": "Datum und Uhrzeit des Meetings",
            "call": "Anruf",
            "description": "Beschreibung",
            "descriptionPlaceholder": "Beschreibung"
          },
          "durations": {
            "fifteenMinutes": "15 Min.",
            "thirtyMinutes": "30 Min.",
            "oneHour": "1 Stunde",
            "twoHours": "2 Stunden"
          },
          "conference": {
            "branzy": "Branzy-Konferenz",
            "external": "Externe Videokonferenz"
          },
          "participants": {
            "one": "{{count}} Teilnehmer",
            "many": "{{count}} Teilnehmer"
          },
          "actions": {
            "close": "Schließen",
            "join": "Teilnehmen",
            "openLink": "Link öffnen",
            "removeConference": "Konferenz entfernen",
            "cancel": "Abbrechen",
            "create": "Meeting erstellen",
            "save": "Speichern"
          },
          "states": {
            "createError": "Meeting konnte nicht erstellt werden",
            "creating": "Wird erstellt…"
          },
          "modal": {
            "startTitle": "Beginn des Meetings"
          }
        },
        "findTaskWidget": {
          "header": {
            "title": "Aufgabe finden"
          },
          "fields": {
            "searchPlaceholder": "Geben Sie den Namen der Aufgabe ein"
          },
          "actions": {
            "close": "Schließen",
            "cancel": "Abbrechen",
            "publish": "Im Kanal veröffentlichen"
          }
        },
        "taskCard": {
          "header": {
            "title": "Aufgabe"
          },
          "fields": {
            "assignee": "Verantwortlich",
            "dueDate": "Frist",
            "priority": "Priorität"
          },
          "priority": {
            "low": "Standard",
            "medium": "Mittel",
            "high": "Hoch",
            "critical": "Kritisch"
          },
          "actions": {
            "open": "Öffnen →"
          }
        },
        "taskWidget": {
          "header": {
            "title": "Aufgabe"
          },
          "fields": {
            "titlePlaceholder": "Name der Aufgabe",
            "project": "Projekt",
            "column": "Spalte",
            "participants": "Teilnehmer"
          },
          "states": {
            "noProject": "Nicht ausgewählt",
            "firstColumn": "Erster Status",
            "failedAllSubscribers": "Teilnehmer konnten der Aufgabe nicht hinzugefügt werden",
            "failedSubscribers": "Teilnehmer konnten nicht hinzugefügt werden: {{count}}"
          },
          "actions": {
            "close": "Schließen",
            "addParticipant": "Mitglied hinzufügen",
            "cancel": "Abbrechen",
            "create": "Aufgabe erstellen"
          }
        }
      }
    },
    "layout": {
      "topMenu": {
        "navigation": {
          "backToProjectList": "Zurück zur Projektliste"
        },
        "accessibility": {
          "actions": "Aktionen"
        }
      }
    },
    "blockEditor": {
      "blockEditor": {
        "dropzone": {
          "hint": "Dateien hierher ziehen"
        },
        "toolbar": {
          "heading1": "Überschrift 1",
          "heading2": "Überschrift 2",
          "heading3": "Überschrift 3",
          "insertTable": "Tabelle einfügen",
          "addRowAfter": "Zeile darunter hinzufügen",
          "addColumnAfter": "Spalte rechts hinzufügen",
          "deleteRow": "Zeile löschen",
          "deleteColumn": "Spalte löschen",
          "increaseIndent": "Einzug vergrößern",
          "decreaseIndent": "Einzug verkleinern",
          "bulletList": "Liste",
          "orderedList": "Nummerierte Liste",
          "taskList": "Checkliste",
          "gantt": "Gantt-Diagramm",
          "diagram": "Diagramm",
          "table": "Tabelle"
        },
        "actions": {
          "save": "Speichern",
          "removeBlock": "Block löschen"
        },
        "attachments": {
          "attachFile": "Datei anhängen"
        }
      },
      "blockRow": {
        "accessibility": {
          "dragToReorder": "Ziehen"
        }
      },
      "ganttBlock": {
        "title": "Gantt-Diagramm",
        "stages": "Phasen",
        "addStage": "Neue Phase",
        "stageNamePlaceholder": "Name der Phase",
        "stagePlaceholder": "Neue Phase",
        "unnamedStage": "Phase ohne Namen",
        "dragStage": "Phase ziehen",
        "color": "Farbe der Phase",
        "zoom": {
          "day": "Tag",
          "week": "Woche",
          "month": "Monat"
        }
      },
      "diagramAttachmentBlock": {
        "accessibility": {
          "close": "Diagramm schließen"
        },
        "states": {
          "loading": "Diagramm wird geladen…",
          "loadError": "Diagramm konnte nicht geladen werden"
        },
        "actions": {
          "open": "Diagramm öffnen"
        },
        "hints": {
          "edit": "Klicken, um den Editor zu öffnen"
        }
      },
      "floatingToolbar": {
        "actions": {
          "bold": "Fett",
          "italic": "Kursiv",
          "underline": "Unterstrichen",
          "strike": "Durchgestrichen",
          "textColor": "Textfarbe"
        }
      }
    }
  },
  "analytics": {
    "analyticsTabView": {
      "header": {
        "title": "Ergebnisse"
      },
      "navigation": {
        "ariaLabel": "Bereiche der Projektanalyse"
      },
      "tabs": {
        "general": "Allgemeine Informationen",
        "team": "Team",
        "labels": "Labels"
      }
    }
  },
  projectList: {
    addProject: "Projekt hinzufügen",
  },
  createMenu: {
    button: "Schnellaktionen",
    title: "Starte eine Unterhaltung",
    call: "Videoanruf",
    callHint: "Von Angesicht zu Angesicht",
    chat: "Chat",
    chatHint: "Textunterhaltung",
    task: "Aufgabe",
    reminder: "Erinnerung",
    meeting: "Meeting",
    callError: "Anruf konnte nicht gestartet werden",
    meetingError: "Termin konnte nicht erstellt werden",
    selectProject: "Wähle ein Projekt für die Aufgabe",
  },
  "messages": {
    newChatTitle: "Neuer Chat",
    openChatAction: "Öffnen",
    "loading_chats": "Chats werden geladen",
    "searchTypeContacts": "Personen und Gruppen",
    "title": "Chats",
    "archivedChats": "Archivierte Chats",
    "allChats": "Alle Chats",
    "emptyFolderList": "Noch keine Nachrichten",
    "emptyFolderListHint": "Nachrichten dieser Verbindung erscheinen hier.",
    "archiveChat": "Archivieren",
    "unarchiveChat": "Aus Archiv holen",
    "archiveChatSuccess": "Chat archiviert",
    "unarchiveChatSuccess": "Chat wieder in die Liste verschoben",
    "archiveChatError": "Archiv konnte nicht aktualisiert werden",
    "emptyArchivedList": "Noch keine Chats im Archiv",
    "emptyArchivedListHint": "Archivierte Chats erscheinen hier."
  },
  "cookieConsent": {
    "title": "Cookie-Einstellungen",
    "text": "Wir verwenden die für den Betrieb von Branzy notwendigen Cookies. Analyse wird nur mit Ihrer Einwilligung aktiviert.",
    "policy": "Cookie-Richtlinie",
    "necessary": "Nur notwendige",
    "analytics": "Analyse akzeptieren",
    "settings": "Cookie-Einstellungen"
  },
  welcomeTour: {
    skip: "Überspringen",
    next: "Weiter",
    finish: "Erstes Meeting erstellen",
    slides: {
      call: {
        title: "Ein Anruf in zwei Tipps",
        text: "Tippe auf die Anruf-Taste, und der Raum ist bereit. Füge Personen aus deinen Kontakten hinzu und tritt bei – die Aufzeichnung startet. Nach dem Anruf erscheinen Zusammenfassung und Vorschläge.",
      },
      record: {
        title: "Ein Live-Gespräch aufzeichnen",
        text: "Treffen vor Ort? Tippe auf Live-Aufnahme, bestätige, dass alle Bescheid wissen, und sprich los. Du erhältst ein Transkript und eine Liste der Vereinbarungen.",
      },
      recap: {
        title: "Ergebnisse: KI schlägt vor, du entscheidest",
        text: "Nimm vorgeschlagene Aufgaben an oder lehne sie ab – angenommene landen sofort auf deinem Board. Jeder Vorschlag verweist auf die Stelle im Gespräch.",
      },
    },
  },
  videoCalls: {
    "title": "Videoanrufe",
    "subtitle": "Erstellen Sie einen Anruf und senden Sie den Link an Kollegen. Jeder mit dem Link kann beitreten.",
    "newCall": "Neuer Videoanruf",
    "copy": "Link kopieren",
    "copied": "Link kopiert",
    "created": "Anruf erstellt, Link kopiert",
    "join": "Beitreten",
    "delete": "Löschen",
    "deleteTitle": "Diesen Anruf löschen?",
    "deleteText": "Der Link funktioniert dann nicht mehr.",
    "room": {
      "title": "Videoanruf",
      "guest": "Gast",
      "screen": "Bildschirm",
      "minimize": "Anruf minimieren",
      "reconnecting": "Verbindung wird wiederhergestellt…",
      "reconnectingShort": "Neu verbinden…",
      "participantsShort": "{{count}} im Anruf",
      "camerasOff": "Kameras sind aus",
      "micOff": "Mikrofon ausschalten",
      "micOn": "Mikrofon einschalten",
      "cameraOff": "Kamera ausschalten",
      "cameraOn": "Kamera einschalten",
      "shareStart": "Bildschirm teilen",
      "shareStop": "Teilen beenden",
      "leave": "Anruf verlassen",
      "returnToCall": "Zurück zum Anruf",
      "pill": "Anruf · {{time}}"
    },
    "prejoin": {
      "microphone": "Mikrofon",
      "camera": "Kamera",
      "noDevice": "Nicht gefunden",
      "connecting": "Verbinden…",
      "withCamera": "Mit Kamera beitreten",
      "audioOnly": "Nur Audio"
    },
    "guest": {
      "loading": "Anruf wird geladen…",
      "title": "Branzy-Videoanruf",
      "name": "Ihr Name"
    },
    "errors": {
      "notFound": "Dieser Anruflink ist nicht mehr gültig.",
      "notConfigured": "Videoanrufe sind auf dem Server nicht eingerichtet.",
      "join": "Verbindung zum Anruf fehlgeschlagen. Versuchen Sie es erneut.",
      "devices": "Kein Zugriff auf Kamera und Mikrofon. Erlauben Sie ihn in den Browsereinstellungen.",
      "copy": "Kopieren fehlgeschlagen. Markieren und kopieren Sie den Link.",
      "create": "Anruf konnte nicht erstellt werden.",
      "delete": "Anruf konnte nicht gelöscht werden.",
      "load": "Anrufe konnten nicht geladen werden."
    }
  },
};
