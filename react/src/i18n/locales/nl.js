export const nl = {
  desktopUpdate: {
    available: "Versie {{version}} is beschikbaar",
    downloading: "Update downloaden… {{percent}}%",
    ready: "Versie {{version}} staat klaar om te installeren",
    error: "De update kon niet worden gedownload",
    afterCall: "Je kunt na het gesprek updaten",
    restart: "Opnieuw starten",
  },
  repeats: {
    tab: "Herhalingen", projected: "Toekomstige herhaling", loading: "Laden…", loadError: "Herhalingen laden is mislukt", retry: "Opnieuw proberen",
    noDue: "Geen deadline", completedOn: "Voltooid op {{date}}", more: "Eerdere tonen",
    status: { cancelled: "Geannuleerd", inProgress: "Bezig", done: "Voltooid", onTime: "Op tijd voltooid", late: "Te laat voltooid" },
  },
  requestForms: {"formsTitle": "Aanvraagformulieren", "title": "Aanvragen", "create": "Nieuw aanvraagformulier", "hint": "Collega's vullen een aanvraag in, die wordt goedgekeurd en daarna een taak.", "empty": "Nog geen aanvraagformulieren.", "noProject": "Geen project gekozen", "enabled": "Neemt aanvragen aan", "disabled": "Uit", "name": "Naam van het formulier", "description": "Waarvoor dit formulier is", "taskSection": "Waar de taak terechtkomt", "project": "Project", "chooseProject": "Kies een project", "column": "Kolom", "firstColumn": "Eerste kolom", "questions": "Vragen", "questionText": "Vraag", "route": "Goedkeuring", "routeHint": "De stappen volgen elkaar op. Zonder stappen wordt de aanvraag meteen een taak.", "executors": "Wie de taak uitvoert", "executorsHint": "Zij worden aan de taak toegevoegd zodra de aanvraag is goedgekeurd.", "addAssignee": "Persoon toevoegen", "responsible": "Verantwoordelijke", "noResponsible": "Niet gekozen", "delete": "Verwijderen", "types": {"list": "Lijst", "number": "Getal", "text": "Tekst"}, "targets": {"priority": "Prioriteit"}, "errors": {"generic": "Er ging iets mis. Probeer het opnieuw.", "bad_name": "Vul de naam van het formulier in.", "bad_description": "De beschrijving is te lang.", "bad_project": "Kies een project voor de taken.", "bad_column": "Kies een andere kolom.", "project_access_denied": "Je mag in dit project geen taken maken.", "access_denied": "Alleen bedrijfsbeheerders kunnen aanvraagformulieren wijzigen.", "bad_label": "Elke vraag heeft tekst nodig.", "bad_options": "Vul de opties in: geen lege of dubbele.", "bad_questions": "Controleer de vragen.", "no_executors": "Kies wie de taak gaat uitvoeren.", "unknown_user": "Iemand in de instellingen van de aanvraag zit niet meer in het bedrijf.", "unknown_team": "Een van de teams bestaat niet meer.", "bad_responsible": "De verantwoordelijke moet een van de uitvoerders zijn.", "too_many_executors": "Te veel uitvoerders.", "too_many_members": "Te veel mensen in één stap.", "too_many_forms": "Het bedrijf heeft te veel aanvraagformulieren.", "not_found": "De aanvraag is niet meer beschikbaar.", "no_questions": "Voeg minstens één vraag toe.", "too_deep": "De boom is te diep.", "bad_term": "Kies een andere termijn."}, "cancel": "Annuleren", "confirmDelete": "Verwijderen? Klik nogmaals", "multiple": "Meerdere waarden toestaan", "removeOption": "Optie verwijderen", "optionName": "Naam van de optie", "addOption": "Optie toevoegen", "newQuestion": "Nieuwe vraag", "deleteForm": "Formulier verwijderen", "answerType": "Type antwoord", "steps": {"form": "Formulier", "questions": "Vragen", "task": "Taak", "approval": "Goedkeuring", "activate": "Activeren"}, "start": "Start", "followUp": "Vervolgvraag toevoegen", "numberHint": "Het antwoord is een geheel getal.", "textHint": "Het antwoord is vrije tekst.", "next": "Volgende", "back": "Terug", "done": "Klaar", "addTeam": "Team toevoegen", "activateTitle": "Formulier inschakelen", "activateHint": "Na inschakelen kunnen collega’s aanvragen doen met dit formulier.", "views": {"new": "Nieuwe aanvraag", "mine": "Mijn aanvragen", "incoming": "Binnengekomen"}, "status": {"draft": "Concept", "on_approval": "Ter goedkeuring", "approved": "Goedgekeurd", "rejected": "Niet goedgekeurd", "withdrawn": "Ingetrokken"}, "choose": "Kies…", "submit": "Aanvraag versturen", "saveAnswers": "Antwoorden opslaan", "editAnswers": "Antwoorden wijzigen", "noAvailable": "Nog geen aanvraag beschikbaar. Een beheerder zet aanvragen aan in Company → Aanvraagformulieren.", "noRequests": "Nog geen aanvragen.", "projectUnavailable": "De taak is niet gemaakt: het project van deze aanvraag is niet beschikbaar.", "requestErrors": {"form_unavailable": "Deze aanvraag wordt niet meer aangenomen.", "form_broken": "De aanvraag is verkeerd ingesteld. De beheerders zijn gewaarschuwd.", "answer_required": "Beantwoord alle vragen.", "bad_answer": "De aanvraag is gewijzigd. Controleer je antwoorden.", "not_editable": "Deze aanvraag kan niet meer worden gewijzigd.", "not_submittable": "Deze aanvraag is al verstuurd.", "not_found": "De aanvraag is niet beschikbaar."}, "term": "Termijn", "noTerm": "Geen termijn", "progress": {"title": "Voortgang van de taak", "due": "Uiterlijk {{date}}", "noDue": "Geen einddatum", "overdue": "Te laat, dagen: {{count}}", "done": "Klaar op {{date}}", "deleted": "De taak is verwijderd."}, "search": "Aanvragen zoeken", "nothingFound": "Niets gevonden.", "formsSearch": "Aanvraagformulieren zoeken"},
  approvals: {"cancel": "Annuleren", "loading": "Laden…", "tab": "Goedkeuring", "open": "Openen", "you": "Jij", "stage": "Fase {{number}}", "round": "Ronde {{number}}", "decision": {"approved": "Goedgekeurd", "rejected": "Niet goedgekeurd", "auto": "Standaard goedgekeurd", "autoRejected": "Niet goedgekeurd (termijn verlopen)", "yourTurn": "Jouw besluit is nodig", "waiting": "In afwachting"}, "stageState": {"approved": "Voltooid", "rejected": "Afgewezen", "activeUntil": "Tot {{date}}", "waiting": "Na fase {{number}}"}, "panel": {"active": "Ter goedkeuring", "approved": "Goedgekeurd", "rejected": "Niet goedgekeurd", "dueToday": "Vandaag verloopt de termijn", "startedBy": "Gestart door {{name}}", "taskChanged": "De taak is na het versturen gewijzigd.", "comments": "Opmerkingen", "decisionPlaceholder": "Toelichting bij je besluit…", "approve": "Goedkeuren", "reject": "Niet goedkeuren", "withdraw": "Intrekken", "withdrawText": "De goedkeuring stopt en de mensen in de route verliezen de toegang tot de taak. De route blijft bestaan: je kunt hem aanpassen en opnieuw verzenden.", "resend": "Opnieuw versturen", "newRoute": "Nieuwe route", "sharedForApproval": "Deze taak is ter goedkeuring met je gedeeld.", "daysLeft_one": "Nog {{count}} dag", "daysLeft_other": "Nog {{count}} dagen", "withdrawn": "Ingetrokken"}, "delegate": {"title": "Goedkeurder toevoegen", "submit": "Toevoegen"}, "send": {"title": "Ter goedkeuring versturen", "submit": "Versturen", "hint": "Fasen volgen elkaar op, mensen binnen een fase keuren tegelijk goed. Wie onder een goedkeurder is toegevoegd geeft advies, de beslissing blijft bij de goedkeurder. Geen antwoord op tijd telt als goedkeuring.", "term": "Termijn", "removeStage": "Fase verwijderen", "addStage": "Fase toevoegen", "notePlaceholder": "Wat moet worden goedgekeurd…", "workingDays_one": "{{count}} werkdag", "workingDays_other": "{{count}} werkdagen", "total_one": "Totaal: {{count}} werkdag", "total_other": "Totaal: {{count}} werkdagen", "withdrawnHint": "De goedkeuring is ingetrokken. Pas de route aan en verzend opnieuw."}, "picker": {"addPerson": "Persoon toevoegen…", "remove": "Verwijderen", "done": "Klaar", "groupName": "Groepsnaam", "companyWide": "Beschikbaar voor het hele bedrijf", "deleteGroup": "Groep verwijderen", "confirmDelete": "Klik nogmaals om de groep te verwijderen", "editGroup": "Groep bewerken", "nothing": "Niemand gevonden"}, "errors": {"generic": "Er ging iets mis. Probeer het opnieuw.", "already_active": "Deze taak is al ter goedkeuring.", "access_denied": "Je hebt hiervoor geen rechten.", "unknown_user": "Een van deze mensen kan niet worden toegevoegd: die zit niet in het project of je bedrijf.", "unknown_group": "De groep is niet meer beschikbaar.", "empty_stage": "Elke fase heeft minstens één persoon nodig.", "too_many_members": "Te veel mensen in één fase.", "too_many_groups": "Je hebt te veel groepen.", "bad_name": "Voer een groepsnaam in.", "no_company": "Je zit niet in een bedrijf.", "not_your_turn": "Je besluit wordt niet meer verwacht.", "not_active": "De goedkeuring is al gesloten.", "already_decided": "Je hebt al besloten.", "already_in_stage": "Deze mensen zitten al in de fase.", "too_deep": "Verder doorzetten kan niet.", "not_rejected": "Alleen een afgewezen goedkeuring kan opnieuw worden verstuurd."}, "list": {"title": "Goedkeuringen", "pending": "Wachten op mij", "mine": "Door mij gestart", "done": "Afgerond", "all": "Alle goedkeuringen", "withdrawn": "Ingetrokken", "emptyPending": "Niets wacht op je beslissing.", "emptyMine": "Stuur een taak ter goedkeuring via het taakmenu.", "emptyDone": "Nog geen afgeronde goedkeuringen."}, "groups": {"apply": "Groep toepassen", "save": "Opslaan als groep", "update": "Groep bijwerken", "empty": "Nog geen opgeslagen groepen", "summary": "Fasen: {{stages}} · mensen: {{people}}"}, "assignments": {"title": "Opdrachten", "routeHint": "De mensen aan wie je taken toewijst staan in de route. Verplaats ze als de volgorde telt.", "missing": "Beslissen niet in de route: {{names}}. Hun opdrachten blijven concept.", "send": "Naar uitvoerders sturen", "sent": "Verzonden", "returned": "Teruggestuurd", "return": "Terugsturen", "returnTitle": "Terugsturen met opmerking", "returnPlaceholder": "Wat past niet…", "after": "Na: {{names}}", "accept": "Accepteren", "acceptTitle": "Op je bord zetten", "project": "Project", "noProjects": "Je hebt geen project voor deze taak. Maak er eerst een.", "accepted": "Geaccepteerd"}},
  phases: { all: "Alle fasen", none: "Geen fase", allShort: "Alle", completed: "Afgerond", create: "Nieuwe fase", name: "Naam", description: "Beschrijving", start: "Begin", end: "Einde", badDates: "Het begin mag niet na het einde liggen", color: "Kleur", delete: "Fase verwijderen", deleteConfirm: "Verwijderen? Taken blijven", saveError: "Fase kon niet worden opgeslagen", assign: "Fase instellen", assignError: "Fase kon niet worden gewijzigd", field: "Fase", edit: "Bewerken", complete: "Fase afronden", reopen: "Fase heropenen", archive: "Archiveren", archived: "Gearchiveerd", done: "Afgerond", progress: "Voortgang", namePlaceholder: "Naam van de fase", createFor: "Fase “{{name}}” maken", ready: "Klaar" },
  chatEmptyPrompt: "Begin een gesprek met je team",
  agentChatEmpty: "Werk samen met {{name}} aan deze taak",
  agentDockTask: "Taak",
  agentDockProject: "Project",
  agentDockNoContext: "Geen context",
  agentDockOpen: "Chatten met {{name}}",
  agentDockClose: "Chat sluiten",
  agentDockToTab: "Tonen in een taaktabblad",
  agentDockFloat: "Openen in zwevend venster",
  agentDockConnectMcp: "Branzy MCP verbinden",
  agentMcpChecking: "Branzy MCP controleren…",
  agentMcpOk: "Branzy MCP is verbonden",
  agentMcpMissing: "Branzy MCP is niet toegevoegd",
  agentMcpAuth: "Branzy MCP vereist aanmelding",
  agentMcpFailed: "Branzy MCP reageert niet",
  agentMcpUnknown: "Branzy MCP kon niet worden gecontroleerd",
  agentMcpStepsClaude: "Voer deze opdracht uit in de terminal, start daarna claude, typ /mcp en log in bij Branzy. Klik dan op Vernieuwen.",
  agentMcpStepsCodex: "Voer deze opdrachten uit in de terminal, log in de browser in bij Branzy en klik op Vernieuwen.",
  agentMcpRefresh: "Vernieuwen",
  agentMcpGuide: "Instructies voor Branzy MCP",
  agentBridgeDownload: "Branzy downloaden",
  agentBridgeStepCli: "Controleer of Codex of Claude Code op je computer is geïnstalleerd.",
  agentBridgeStepInstall: "Installeer de Branzy-app en open die.",
  agentBridgeStepRefresh: "Klik op ‘Vernieuwen’.",
  agentDockConnect: "Agent verbinden",
  agentDockNotConnected: "Niet verbonden",
  agentDockSettings: "Agentinstellingen",
  agentDockBack: "Terug",
  agentDockConnector: "Connector",
  agentDockConnectTitle: "Werk met een AI-agent in Branzy",
  agentDockConnectText: "Zet Branzy Bridge aan, kies Claude Code of Codex en verbind Branzy MCP.",
  agentAvatarTitle: "Avatar",
  agentAvatarHeading: "Kies een avatar voor de agent",
  agentAvatarText: "Die staat in de linkerkolom en opent dit venster.",
  agentAvatarRobot: "Robot",
  agentAvatarOwl: "Uil",
  agentAvatarCube: "Kubus",
  agentBridgeConnected: "Branzy Bridge is verbonden",
  agentGeneralChatEmpty: "Vraag {{name}} naar je werk",
  agentUserTools: "Mijn Claude-tools",
  agentUserToolsDescription: "Je skills, connectors en Chrome. Antwoorden verbruiken meer van je limiet.",
  projectsPage: { title: "Projecten", loading: "Projecten laden…", error: "Projecten konden niet worden geladen.", retry: "Opnieuw proberen", empty: "Nog geen projecten.", unnamed: "Naamloos project", settings: "Projectinstellingen", settingsFor: "Instellingen voor {{name}}" },
  "globalSettings": {
    "settingsView": {
      "navigation": {
        "title": "Instellingen",
        "ariaNav": "Onderdelen van de instellingen",
        "tabs": {
          "profile": "Profiel",
          "notifications": "Meldingen",
          "feedback": "Feedback",
          "legal": "Juridische informatie",
          "subscription": "Abonnement"
        }
      },
      "actions": {
        "saveProfile": "Profiel opslaan"
      },
      "errors": {
        "namePartsRequired": "Vul je voor- en achternaam in",
        "aboutMeTooLong": "De beschrijving mag niet langer zijn dan 2000 tekens",
        "profileSaveFailed": "Profiel kon niet worden opgeslagen",
        "passwordChangeFailed": "Fout bij het wijzigen van het wachtwoord",
        "passwordsNotMatch": "De wachtwoorden komen niet overeen"
      },
      "notifications": {
        "passwordChanged": "Wachtwoord gewijzigd"
      },
      "logoutModal": {
        "title": "Uitloggen?",
        "description": "Weet je zeker dat je wilt uitloggen? Om weer in te loggen moet je je gegevens opnieuw invoeren.",
        "cancel": "Annuleren",
        "confirm": "Ja, uitloggen"
      }
    },
    "feedbackTab": {
      "header": {
        "title": "Feedback",
        "description": "Stel een vraag of meld een probleem rechtstreeks aan onze support."
      },
      "support": {
        "name": "Branzy Support",
        "imageAlt": "Branzy-support",
        "writeButton": "Schrijven"
      }
    },
    "profileView": {
      "appearance": {
        "title": "Weergave",
        "subtitle": "Kies het thema: licht, donker of automatisch (zoals het systeem).",
        "system": {
          "aria": "Systeemthema",
          "label": "Zoals het systeem",
          "description": "Het thema volgt de systeeminstellingen"
        },
        "light": {
          "aria": "Licht thema",
          "label": "Licht",
          "description": "Witte achtergrond, donkere tekst"
        },
        "dark": {
          "aria": "Donker thema",
          "label": "Donker",
          "description": "Donkere achtergrond, lichte tekst"
        }
      },
      "language": {
        "title": "Interfacetaal",
        "subtitle": "Kies de taal die in Branzy wordt gebruikt.",
        "option": {
          "ru": "Russisch",
          "en": "Engels"
        }
      },
      "profile": {
        "firstNameLabel": "Voornaam",
        "firstNamePlaceholder": "Voornaam",
        "secondNameLabel": "Achternaam",
        "secondNamePlaceholder": "Achternaam",
        "editProfile": "Profiel bewerken",
        "saveProfile": "Profiel opslaan",
        "aboutMePlaceholder": "Vertel iets over jezelf",
        "emailChange": {
          "save": "E-mail opslaan",
          "edit": "E-mail bewerken"
        },
        "emailVerification": {
          "verified": "Bevestigd",
          "sentLabel": "E-mail verzonden",
          "action": "Bevestigen",
          "loading": "Laden…",
          "sent": "E-mail met de code verzonden",
          "error": "E-mail met de code kon niet worden verzonden",
          "codeDescription": "Voer de 6-cijferige code in die naar {{email}} is gestuurd.",
          "invalidCode": "Onjuiste code",
          "cancel": "Annuleren"
        }
      },
      "password": {
        "title": "Wachtwoord wijzigen",
        "description": "Stel voor de veiligheid van je account een sterk wachtwoord in.",
        "newPasswordLabel": "Nieuw wachtwoord",
        "repeatPasswordLabel": "Herhaal het wachtwoord",
        "submitButton": "Wachtwoord wijzigen"
      },
      "account": {
        "title": "Account",
        "description": "Accountbeheer en verwijdering.",
        "configure": "Instellen"
      },
      "logout": {
        "title": "Uitloggen",
        "action": "Uitloggen"
      }
    },
    "userImage": {
      "accessibility": {
        "avatar": "Avatar van de gebruiker",
        "preview": "Voorbeeld"
      },
      "actions": {
        "change": "Afbeelding wijzigen",
        "save": "Opslaan"
      },
      "modal": {
        "title": "Afbeelding kiezen",
        "noImage": "Geen afbeelding geselecteerd",
        "selectButton": "Afbeelding kiezen"
      },
      "notifications": {
        "uploaded": "Profielfoto bijgewerkt"
      }
    },
    "legalTab": {
      "header": {
        "title": "Juridische informatie",
        "subtitle": "De documenten openen in een nieuw tabblad op branzy.app."
      },
      "documents": {
        "privacy": {
          "title": "Privacybeleid",
          "description": "Hoe we je persoonsgegevens verzamelen, gebruiken en beschermen."
        },
        "terms": {
          "title": "Gebruiksvoorwaarden",
          "description": "Regels voor het gebruik van het Branzy-platform."
        },
        "cookies": {
          "title": "Cookiebeleid",
          "description": "Welke cookies we gebruiken en waarom."
        }
      },
      "analytics": {
        "title": "Analytische cookies",
        "description": "Ze helpen ons Branzy te verbeteren op basis van gebruiksstatistieken (Yandex Metrica, Google Analytics). Je kunt ze op elk moment uitschakelen."
      }
    },
    "notificationsTab": {
      "header": {
        "title": "Meldingsinstellingen",
        "subtitle": "Kies via welke kanalen je meldingen wilt ontvangen."
      },
      "errors": {
        "load": "Meldingsinstellingen konden niet worden geladen"
      },
      "work": {
        "title": "Werkmeldingen",
        "subtitle": "Taken en vergaderingen.",
        "mail": {
          "label": "Werkmeldingen per e-mail ontvangen",
          "description": "E-mails over taken komen in je mailbox en openen na een klik de juiste pagina."
        }
      },
      "private": {
        "title": "Persoonlijke meldingen",
        "subtitle": "Privéberichten en groepen.",
        "mail": {
          "label": "Persoonlijke meldingen per e-mail ontvangen",
          "description": "E-mails over privéberichten en groepen komen in je mailbox en openen na een klik de juiste pagina."
        }
      },
      "sound": {
        "title": "Geluid",
        "subtitle": "Geluidssignalen bij het verzenden en ontvangen van berichten in deze browser.",
        "label": "Geluidsmeldingen",
        "description": "Een geluid afspelen bij nieuwe berichten."
      }
    },
    "profileActiveIntegrations": {
      "header": {
        "title": "Integraties",
        "subtitle": "Persoonlijke koppelingen van je account met externe diensten."
      },
      "states": {
        "loading": "Laden…",
        "empty": "Er zijn nog geen actieve persoonlijke integraties.",
        "active": "Actief"
      },
      "actions": {
        "add": "Meer koppelen in Extensies",
        "disconnect": "Ontkoppelen"
      },
      "notifications": {
        "disconnected": "Integratie ontkoppeld"
      },
      "errors": {
        "disconnect": "Integratie kon niet worden ontkoppeld"
      }
    },
    "licenseTabView": {
      "header": {
        "title": "Abonnementen beheren",
        "subtitle": "Kies een persoonlijk of teamabonnement en beheer je gekochte licenties."
      },
      "tabs": {
        "my": "Mijn abonnement",
        "team": "Teamlicenties"
      }
    },
    "subscriptionPurchasePage": {
      "navigation": {
        "back": "Terug"
      }
    },
    "companyPage": {
      "actions": {
        "back": "Naar abonnement"
      },
      "states": {
        "loading": "Bedrijf laden…",
        "error": "Bedrijf niet beschikbaar"
      },
      "name": {
        "title": "Naam",
        "description": "Zo staat het bedrijf in het abonnement vermeld.",
        "label": "Bedrijfsnaam",
        "save": "Opslaan"
      },
      "admins": {
        "title": "Beheerders van het abonnement",
        "hint": "Zij voegen mensen toe aan het abonnement en verwijderen ze, en wijzen andere beheerders aan. Er moet er minstens één overblijven.",
        "grant": "Aanwijzen",
        "revoke": "Verwijderen"
      },
      "tokens": {
        "title": "Tokens",
        "hint": "Met tokens kan het HR-systeem van het bedrijf automatisch accounts van medewerkers aanmaken en blokkeren.",
        "add": "Toevoegen",
        "empty": "Nog geen tokens",
        "issued": "Aangemaakt",
        "lastUsed": "Gebruikt",
        "neverUsed": "nog niet gebruikt",
        "reissue": "Opnieuw uitgeven",
        "revoke": "Intrekken",
        "types": {
          "scim": "SCIM-token"
        }
      },
      "reveal": {
        "title": "SCIM-token aangemaakt",
        "close": "Klaar",
        "warning": "De token wordt maar één keer getoond. Kopieer hem nu en plak hem in de instellingen van Entra ID of Okta.",
        "url": "SCIM Base URL",
        "token": "Secret Token"
      },
      "confirm": {
        "cancel": "Annuleren",
        "reissueTitle": "Token opnieuw uitgeven?",
        "revokeTitle": "Token intrekken?",
        "reissueText": "De oude token werkt meteen niet meer. De nieuwe moet in het HR-systeem worden geplakt.",
        "revokeText": "Het HR-systeem kan geen accounts meer aanmaken of blokkeren totdat je een nieuwe token maakt."
      },
      "notifications": {
        "renamed": "Naam opgeslagen",
        "tokenRevoked": "Token ingetrokken"
      },
      "errors": {
        "rename": "Naam kon niet worden opgeslagen",
        "admin": "Beheerders konden niet worden gewijzigd",
        "tokenCreate": "Token kon niet worden aangemaakt",
        "tokenRevoke": "Token kon niet worden ingetrokken"
      }
    },
    "subscriptionCompanyPage": {
      "header": {
        "title": "Hoe heet je bedrijf?",
        "hint": "Het abonnement wordt op naam van het bedrijf afgesloten, zodat je het samen met je team kunt beheren."
      },
      "fields": {
        "companyNamePlaceholder": "Bedrijfsnaam"
      },
      "summary": {
        "plan": "Pro voor {{count}} gebruikers",
        "periodYear": "per jaar",
        "periodMonth": "per maand"
      },
      "states": {
        "loading": "Abonnement laden…",
        "planMissing": "Abonnement niet gevonden. Kies het opnieuw."
      },
      "actions": {
        "toPlans": "Naar de abonnementen",
        "continue": "Naar betaling"
      }
    },
    "licensePurchase": {
      "notifications": {
        "success": "Licentie geactiveerd"
      },
      "errors": {
        "unavailable": "Betalen is nu niet beschikbaar. Probeer het later opnieuw.",
        "purchase": "Licentie kon niet worden geactiveerd"
      }
    },
    "myLicenseTab": {
      "company": {
        "label": "Bedrijf",
        "manage": "Bedrijfsinstellingen"
      },
      "header": {
        "title": "Abonnement",
        "subtitle": "Licenties, leden en verlenging"
      },
      "states": {
        "loading": "Je abonnementen laden…",
        "loadingMembers": "Leden laden…",
        "empty": "Je hebt nog geen actief abonnement."
      },
      "license": {
        "team": "Pro",
        "teamPlan": "Pro-abonnement",
        "seatSummary": "Plekken",
        "totalSlots": "Totaal aantal plekken",
        "seatsInUse": "Bezette plekken: {{count}}",
        "personal": "Personal Pro",
        "billingYear": "jaarlijks",
        "billingMonth": "maandelijks",
        "pricePerYear": "/ jaar",
        "pricePerMonth": "/ maand",
        "seats": "{{count}} plekken",
        "periodEnds": "Betaald tot: {{date}}",
        "paidThrough": "Betaald tot",
        "availableSlots": "Vrije plekken",
        "occupiedSeats": "{{used}}/{{total}} plekken"
      },
      "status": {
        "pending": "In afwachting van betaling",
        "active": "Actief",
        "pastDue": "Betaling vereist",
        "cancelAtPeriodEnd": "Verlenging uitgeschakeld",
        "expired": "Verlopen",
        "canceled": "Geannuleerd"
      },
      "actions": {
        "updating": "Bijwerken…",
        "resumeRenewal": "Automatische verlenging inschakelen",
        "cancelRenewal": "Abonnement opzeggen",
        "cancelHint": "De toegang blijft behouden tot het einde van de betaalde periode",
        "buyLicense": "Licentie kopen",
        "buyAnotherPackage": "Ander pakket kopen",
        "paymentHistory": "Betalingsgeschiedenis",
        "modifySubscription": "Abonnement wijzigen",
        "choosePlan": "Licentie kiezen",
        "addMember": "Lid toevoegen",
        "add": "Toevoegen",
        "removeMember": "Verwijderen uit abonnement",
        "closePicker": "Sluiten"
      },
      "notifications": {
        "renewalResumed": "Automatische verlenging ingeschakeld",
        "renewalCanceled": "Automatische verlenging uitgeschakeld",
        "subscriptionModified": "Abonnement gewijzigd",
        "memberAdded": "Lid toegevoegd aan het abonnement",
        "memberRemoved": "Lid verwijderd uit het abonnement"
      },
      "errors": {
        "renewal": "Automatische verlenging kon niet worden gewijzigd",
        "memberAdd": "Lid kon niet worden toegevoegd",
        "memberRemove": "Lid kon niet worden verwijderd",
        "seatsLoad": "Plekken konden niet worden geladen. Opnieuw proberen",
        "modifySubscription": "Abonnement kon niet worden gewijzigd",
        "previewSubscription": "Kosten konden niet worden berekend"
      },
      "members": {
        "title": "Leden van het abonnement",
        "description": "Je beheert de plekken van deze licentie",
        "owner": "Licentiehouder",
        "assigned": "Deze licentie is je toegewezen door de houder.",
        "pickerTitle": "Zoek iemand om toe te voegen"
      },
      "cancelModal": {
        "title": "Abonnement opzeggen?",
        "description": "De automatische verlenging wordt uitgeschakeld. Leden behouden toegang tot het einde van de betaalde periode.",
        "cancel": "Niet opzeggen",
        "confirm": "Abonnement opzeggen",
        "confirming": "Opzeggen…"
      },
      "memberRemoveModal": {
        "title": "Lid verwijderen?",
        "description": "{{name}} verliest de toegang tot het abonnement.",
        "cancel": "Annuleren",
        "confirm": "Verwijderen uit abonnement",
        "removing": "Verwijderen…"
      },
      "paymentHistory": {
        "title": "Betalingsgeschiedenis",
        "close": "Sluiten",
        "loading": "Betalingen laden…",
        "empty": "Nog geen betalingen",
        "error": "Betalingsgeschiedenis kon niet worden geladen",
        "status": {
          "succeeded": "Geslaagd",
          "failed": "Mislukt"
        }
      },
      "modifyModal": {
        "title": "Abonnement wijzigen",
        "description": "Kies de grootte van Pro. De betaalperiode blijft hetzelfde.",
        "cancel": "Annuleren",
        "confirm": "Wijzigingen toepassen",
        "saving": "Opslaan…",
        "loading": "Pakketten laden…",
        "calculating": "Kosten berekenen…",
        "loadError": "Pakketten konden niet worden geladen",
        "package": "Pakket",
        "assignedSeats": "Nu bezette plekken: {{count}}",
        "currentPeriod": "Bijbetaling voor de huidige periode",
        "nextPeriod": "Betaling vanaf de volgende periode",
        "remainingDays": "Naar rato van de resterende {{count}} dagen",
        "fullPrice": "Totale kosten van het gekozen pakket",
        "shrinkBlocked": "Het pakket kan niet worden verkleind zolang de door gebruikers bezette plekken niet zijn vrijgemaakt."
      }
    },
    "subscriptionModification": {
      "title": "Pro wijzigen",
      "subtitle": "Pas het aantal plekken aan en zie vooraf de kosten.",
      "billing": {
        "year": "jaarlijks",
        "month": "maandelijks"
      },
      "actions": {
        "back": "Naar abonnement",
        "save": "Wijzigingen toepassen",
        "saving": "Opslaan…"
      },
      "states": {
        "loading": "Abonnement laden…",
        "calculating": "Kosten berekenen…"
      },
      "errors": {
        "load": "Abonnement kon niet worden geladen",
        "preview": "Kosten konden niet worden berekend",
        "save": "Abonnement kon niet worden gewijzigd"
      },
      "notifications": {
        "saved": "Abonnement gewijzigd"
      },
      "package": {
        "label": "Nieuw pakket",
        "occupied": "Bezette plekken: {{count}}",
        "shrinkBlocked": "Maak vóór het verkleinen de door gebruikers bezette plekken vrij."
      },
      "prices": {
        "current": "Bijbetaling voor de huidige periode",
        "next": "Betaling vanaf de volgende periode",
        "discount": "Hoogte van de korting",
        "discountAmount": "Korting {{amount}}",
        "remaining": "Naar rato van de resterende {{count}} dagen",
        "full": "Totale kosten van het gekozen pakket",
        "discountPercent": "{{count}}% korting op de volgende periode",
        "noDiscount": "Voor het gekozen pakket geldt geen korting"
      }
    },
    "subscriptionPayments": {
      "title": "Betalingsgeschiedenis",
      "subtitle": "Geslaagde en mislukte bewerkingen van dit abonnement.",
      "actions": {
        "back": "Naar abonnement"
      },
      "states": {
        "loading": "Betalingen laden…",
        "error": "Betalingsgeschiedenis kon niet worden geladen",
        "empty": "Nog geen betalingen"
      },
      "status": {
        "succeeded": "Geslaagd",
        "failed": "Mislukt"
      }
    },
    "deleteAccountPage": {
      "navigation": {
        "back": "Terug naar profiel"
      },
      "header": {
        "title": "Account verwijderen",
        "warning": "Het verwijderen van je account is onomkeerbaar. Je verliest de toegang op al je apparaten. Opnieuw registreren herstelt je gegevens niet."
      },
      "states": {
        "loading": "Gekoppelde gegevens controleren…"
      },
      "actions": {
        "retry": "Opnieuw proberen",
        "sendCode": "Code verzenden",
        "resend": "Code opnieuw verzenden",
        "sending": "Verzenden…",
        "submit": "Account verwijderen",
        "deleting": "Verwijderen…"
      },
      "data": {
        "removed": "Wat wordt verwijderd",
        "personalData": "Persoonlijke profielgegevens, avatar, inlogmethoden, push-abonnementen en persoonlijke integraties.",
        "summary": "Projecten zonder andere leden: {{projects}}. Taken: {{tasks}}. Hun berichten en bijlagen worden ook verwijderd.",
        "retained": "Wat blijft behouden",
        "sharedData": "Projecten met andere leden, hun taken en bestanden blijven ongewijzigd. Zelfstandige chats, berichten en vergaderingen blijven bewaard. In de geschiedenis verschijn je als verwijderde gebruiker. Het eigendom van gedeelde projecten wordt niet automatisch overgedragen."
      },
      "confirmation": {
        "password": "Huidig wachtwoord",
        "emailHint": "Bevestig het verwijderen met de code die naar het geverifieerde e-mailadres van het account is gestuurd.",
        "codeSent": "Code verzonden. Hij is 10 minuten geldig.",
        "code": "Code uit de e-mail",
        "verifyEmail": "Bevestig eerst je e-mailadres in je profiel of stel een wachtwoord in. Kom daarna terug naar deze pagina.",
        "confirmation": "Typ DELETE om het verwijderen te bevestigen"
      },
      "errors": {
        "loadFailed": "De lijst met gegevens kon niet worden opgehaald. Probeer het opnieuw.",
        "rateLimited": "Te veel pogingen. Probeer het later opnieuw.",
        "codeFailed": "De code kon niet worden verzonden. Controleer de e-mailbevestiging en probeer het opnieuw.",
        "previewChanged": "De gegevens zijn gewijzigd. Controleer de bijgewerkte lijst en bevestig het verwijderen opnieuw.",
        "invalidConfirmation": "Wachtwoord of code onjuist, of de code is verlopen.",
        "deleteFailed": "Het verwijderen kon niet worden bevestigd. Controleer je verbinding en probeer het opnieuw."
      }
    }
  },
  "auth": {
    desktop: {
      title: "Inloggen bij Branzy",
      subtitle: "We openen je browser om in te loggen. Daarna kom je hier terug.",
      button: "Inloggen via de browser",
      waiting: "Wachten op inloggen in de browser…",
      failed: "Inloggen is mislukt. Probeer het opnieuw.",
    },
    desktopApprove: {
      title: "Inloggen bij de Branzy-app",
      as: "De app toegang geven tot je account",
      allow: "Toestaan",
      deny: "Annuleren",
      done: "Klaar. Je kunt terug naar de app.",
      invalid: "Deze inloglink is ongeldig of verlopen. Start het inloggen opnieuw vanuit de app.",
    },
    "emailCode": {
      "fields": {
        "code": "Bevestigingscode voor e-mail",
        "digit": "Cijfer {{count}}"
      },
      "actions": {
        "resend": "Code opnieuw verzenden",
        "resendIn": "Opnieuw verzenden over {{seconds}} s"
      },
      "states": {
        "resending": "Verzenden…"
      }
    },
    "authMethodsScreen": {
      "actions": {
        "submit": "Inloggen",
        "emailConfirm": "Wachtwoord vergeten?",
        "signUp": "Gratis registreren",
        "or": "of"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "jij@voorbeeld.nl",
        "password": "Wachtwoord",
        "passwordPlaceholder": "Voer je wachtwoord in"
      },
      "states": {
        "loading": "Laden…"
      },
      "accessibility": {
        "googleLogin": "Inloggen met Google"
      },
      "account": {
        "noAccount": "Heb je nog geen account?"
      },
      "header": {
        "title": "Maak van communicatie resultaat",
        "description": "Projecten, taken en vergaderingen: alles op één plek."
      }
    },
    "termsAgreement": {
      "title": "Welkom bij Branzy",
      "description": "Lees voordat je begint de juridische documenten en ga ermee akkoord.",
      "accept": "Akkoord en doorgaan",
      "prefix": "Door verder te gaan ga ik akkoord met de ",
      "terms": "Gebruiksvoorwaarden",
      "connector": " en het ",
      "privacy": "Privacybeleid"
    },
    "emailConfirmLoginScreen": {
      "actions": {
        "back": "Terug",
        "submit": "Code verzenden"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "Voer je e-mailadres in"
      },
      "header": {
        "title": "Inloggen met e-mailbevestiging",
        "description": "We sturen je een code zodat je zonder wachtwoord kunt inloggen.",
        "codeDescription": "Voer de 6-cijferige code in die naar {{email}} is gestuurd."
      },
      "notifications": {
        "invalidEmail": "Voer een geldig e-mailadres in",
        "invalidCode": "Onjuiste code",
        "restoreError": "E-mail kon niet worden verzonden. Probeer het later opnieuw",
        "accountNotFound": "Geen account gevonden met dit e-mailadres"
      }
    },
    "googleNameScreen": {
      "actions": {
        "back": "Terug",
        "submit": "Registreren"
      },
      "fields": {
        "firstName": "Voornaam",
        "firstNamePlaceholder": "Voer je voornaam in",
        "secondName": "Achternaam",
        "secondNamePlaceholder": "Voer je achternaam in"
      },
      "header": {
        "title": "Hoe heet je?",
        "description": "Vul je voor- en achternaam in, zodat andere gebruikers weten met wie ze praten.",
        "descriptionWithEmail": "Het account {{email}} bestaat nog niet. Vul je voor- en achternaam in om de registratie af te ronden."
      },
      "errors": {
        "namePartsRequired": "Voer voor- en achternaam in",
        "nameTooLong": "Voor- en achternaam mogen elk maximaal 50 tekens lang zijn"
      },
      "states": {
        "submitting": "Registreren…"
      }
    },
    "signUpScreen": {
      "actions": {
        "back": "Terug",
        "backToLogin": "Terug naar inloggen",
        "continue": "Doorgaan",
        "submit": "Registreren",
        "next": "Volgende",
        "choosePhoto": "Foto kiezen",
        "skip": "Overslaan"
      },
      "notifications": {
        "codeSent": "We hebben een 6-cijferige code naar je e-mailadres gestuurd"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "jij@voorbeeld.nl",
        "password": "Wachtwoord",
        "passwordPlaceholder": "Bedenk een wachtwoord",
        "passwordRepeat": "Herhaal het wachtwoord",
        "passwordRepeatPlaceholder": "Herhaal het wachtwoord",
        "firstName": "Voornaam",
        "firstNamePlaceholder": "Voer je voornaam in",
        "secondName": "Achternaam",
        "secondNamePlaceholder": "Voer je achternaam in"
      },
      "header": {
        "title": "Snel registreren",
        "codeDescription": "Voer de 6-cijferige code in die naar {{email}} is gestuurd.",
        "description": "Maak met je e-mailadres een Branzy-account aan en ga meteen aan de slag met taken en borden.",
        "passwordDescription": "Bedenk een wachtwoord voor je account.",
        "nameDescription": "Vul je voor- en achternaam in, zodat andere gebruikers weten met wie ze praten.",
        "avatarTitle": "Voeg een profielfoto toe",
        "avatarDescription": "Zo herkennen collega’s je makkelijker. Je kunt de foto later altijd wijzigen."
      },
      "success": {
        "title": "Bedankt voor je registratie bij Branzy!",
        "description": "Ontdek taken en vergaderingen om sneller wegwijs te worden en alle mogelijkheden van de app te gebruiken."
      },
      "captcha": {
        "hint": "Bevestig dat je geen robot bent.",
        "sitekeyMissing": "reCAPTCHA is niet geconfigureerd."
      },
      "errors": {
        "invalidEmail": "Voer een geldig e-mailadres in",
        "nameRequired": "Voer je voornaam in",
        "namePartsRequired": "Voer voor- en achternaam in",
        "nameTooLong": "Voor- en achternaam mogen elk maximaal 50 tekens lang zijn",
        "passwordTooShort": "Het wachtwoord moet minstens 6 tekens bevatten",
        "passwordsMismatch": "De ingevoerde wachtwoorden verschillen",
        "requestFailed": "Fout bij het registreren",
        "avatarUploadFailed": "Foto kon niet worden geüpload",
        "termsRequired": "Ga akkoord met de gebruiksvoorwaarden om door te gaan"
      },
      "states": {
        "submitting": "Registreren…"
      }
    },
    "logoutScreen": {
      "states": {
        "inProgress": "…Uitloggen bij Branzy"
      }
    },
    "loginView": {
      "notifications": {
        "authorized": "Succesvol ingelogd",
        "profileLoadFailed": "Profiel kon na het inloggen niet worden geladen",
        "invalidCredentials": "Onjuist e-mailadres of wachtwoord",
        "serverUnavailable": "Server niet beschikbaar. Probeer het later opnieuw.",
        "termsRequired": "Ga akkoord met de gebruiksvoorwaarden om door te gaan"
      },
      "accessibility": {
        "logo": "Branzy"
      }
    },
    "authLanguageSwitcher": {
      "accessibility": {
        "label": "Interfacetaal"
      }
    }
  },
  "messenger": {
    "settings": {"privateChat": {"actions": {"share": "Delen"}}, "shareContact": {"title": "Contact delen", "send": "Verzenden", "success": "Contact verzonden", "error": "Het contact kon niet worden verzonden. Druk op “Verzenden” om opnieuw te proberen."}},
    "soundBar": {
      "actions": {
        "cancel": "Opname annuleren",
        "stopAndSend": "Opname stoppen en verzenden"
      },
      "states": {
        "sending": "Verzenden…",
        "starting": "Starten…",
        "sendingVoice": "Spraakbericht verzenden",
        "loading": "Laden…"
      }
    },
    "slashCommandPopover": {
      "header": {
        "title": "Opdrachten"
      },
      "actions": {
        "settings": "Instellingen"
      },
      "commands": {
        "task": {
          "label": "Taak",
          "description": "Een taak maken en toewijzen"
        },
        "meeting": {
          "label": "Vergadering",
          "description": "Een vergadering plannen"
        },
        "call": {
          "label": "Gesprek",
          "description": "Een video- of audiogesprek starten in deze chat"
        },
        "gdrive": {
          "label": "Google Drive",
          "description": "Een bestand uploaden naar Google Drive en delen"
        },
        "yadisk": {
          "label": "Yandex Disk",
          "description": "Een bestand uploaden naar Yandex Disk en delen"
        },
        "dropbox": {
          "label": "Dropbox",
          "description": "Een bestand uploaden naar Dropbox en delen"
        },
        "find": {
          "label": "Taak zoeken",
          "description": "Een taak op het bord zoeken en in het kanaal plaatsen"
        }
      }
    },
    "inviteToast": {
      "header": {
        "title": "Uitnodiging voor een project"
      },
      "states": {
        "invitedBy": "Uitgenodigd door {{name}}",
        "acceptError": "Uitnodiging kon niet worden geaccepteerd",
        "declineError": "Uitnodiging kon niet worden afgewezen"
      },
      "actions": {
        "dismiss": "Uitnodiging verbergen",
        "decline": "Afwijzen",
        "accept": "Accepteren"
      }
    },
    "chatComposer": {
      "actions": {
        "commands": "Opdrachten",
        "emoji": "Emoji’s",
        "stickers": "Stickers",
        "attachFile": "Bestand toevoegen",
        "voiceRecording": "Audio-opname"
      }
    },
    "widgets": {
      "callCard": {
        "header": {
          "call": "Gesprek",
          "callNow": "Gesprek · nu",
          "videoCall": "Videogesprek"
        },
        "states": {
          "expired": "Het gesprek is verlopen",
          "ended": "Gesprek beëindigd",
          "active": "Gesprek bezig · {{participants}}",
          "empty": "Gesprek gestart — niemand in de ruimte",
          "public": "Open voor externen"
        },
        "participants": {
          "one": "{{count}} deelnemer",
          "few": "{{count}} deelnemers",
          "many": "{{count}} deelnemers"
        },
        "duration": {
          "hours": "{{hours}} u {{minutes}} min",
          "minutes": "{{count}} min",
          "seconds": "{{count}} s"
        },
        "actions": {
          "unavailable": "Gesprek niet beschikbaar",
          "return": "Terug naar het gesprek",
          "join": "Deelnemen"
        }
      },
      "meetingCard": {
        "header": {
          "title": "Vergadering"
        },
        "actions": {
          "open": "Openen →"
        }
      },
      "meetingWidget": {
        "currentUser": "Ik",
        "header": {
          "title": "Vergadering"
        },
        "fields": {
          "titlePlaceholder": "Onderwerp van de vergadering",
          "dateTime": "Datum en tijd van de vergadering",
          "call": "Gesprek",
          "description": "Beschrijving",
          "descriptionPlaceholder": "Beschrijving"
        },
        "durations": {
          "fifteenMinutes": "15 min",
          "thirtyMinutes": "30 min",
          "oneHour": "1 uur",
          "twoHours": "2 uur"
        },
        "conference": {
          "branzy": "Branzy-conferentie",
          "external": "Externe videovergadering"
        },
        "participants": {
          "one": "{{count}} deelnemer",
          "many": "{{count}} deelnemers"
        },
        "actions": {
          "close": "Sluiten",
          "join": "Verbinden",
          "openLink": "Link openen",
          "removeConference": "Conferentie verwijderen",
          "cancel": "Annuleren",
          "create": "Vergadering maken",
          "save": "Opslaan"
        },
        "states": {
          "createError": "Vergadering kon niet worden gemaakt",
          "creating": "Maken…"
        },
        "modal": {
          "startTitle": "Begin van de vergadering"
        }
      },
      "findTaskWidget": {
        "header": {
          "title": "Taak zoeken"
        },
        "fields": {
          "searchPlaceholder": "Voer de naam van de taak in"
        },
        "actions": {
          "close": "Sluiten",
          "cancel": "Annuleren",
          "publish": "In het kanaal plaatsen"
        }
      },
      "htmlCard": {
        "header": {
          "title": "E-mail"
        },
        "actions": {
          "openInGmail": "Openen in Gmail",
          "expand": "Uitvouwen",
          "collapse": "Samenvouwen"
        },
        "states": {
          "truncated": "De e-mail wordt niet volledig weergegeven"
        }
      },
      "contactCard": {
        "header": {
          "title": "Contact"
        },
        "actions": {
          "openProfile": "Profiel openen"
        }
      },
      "taskCard": {
        "header": {
          "title": "Taak"
        },
        "fields": {
          "assignee": "Uitvoerder",
          "dueDate": "Deadline",
          "priority": "Prioriteit"
        },
        "priority": {
          "low": "Standaard",
          "medium": "Gemiddeld",
          "high": "Hoog",
          "critical": "Kritiek"
        },
        "actions": {
          "open": "Openen →"
        }
      },
      "taskWidget": {
        "header": {
          "title": "Taak"
        },
        "fields": {
          "titlePlaceholder": "Naam van de taak",
          "project": "Project",
          "column": "Kolom",
          "participants": "Deelnemers"
        },
        "states": {
          "noProject": "Niet geselecteerd",
          "firstColumn": "Eerste status",
          "failedAllSubscribers": "Deelnemers konden niet aan de taak worden toegevoegd",
          "failedSubscribers": "Deelnemers konden niet worden toegevoegd: {{count}}"
        },
        "actions": {
          "close": "Sluiten",
          "addParticipant": "Lid toevoegen",
          "cancel": "Annuleren",
          "create": "Taak maken"
        }
      }
    }
  },
  "meetings": {
    "meetingsView": {
      "header": {
        "title": "Agenda"
      }
    },
    "colorPicker": {
      "label": "Kleur van de vergadering",
      "default": "Standaard",
      "colors": {
        "red": "Zonsondergang",
        "orange": "Gloed",
        "amber": "Zand",
        "green": "Weide",
        "teal": "Lagune",
        "blue": "Hemel",
        "violet": "Schemering",
        "pink": "Roze"
      }
    },
    "meetingView": {
      "accessibility": {
        "close": "Vergadering sluiten",
        "save": "Wijzigingen opslaan",
        "saveTitle": "Titel opslaan",
        "settings": "Vergaderinstellingen"
      },
      "fields": {
        "titlePlaceholder": "Onderwerp van de vergadering",
        "description": "Beschrijving",
        "descriptionEmpty": "Nog geen beschrijving — klik om er een toe te voegen",
        "members": "Deelnemers",
        "durationChange": "klik om te bewerken"
      },
      "rsvp": {
        "title": "Je antwoord",
        "accept": "Ik kom",
        "decline": "Ik kan niet"
      },
      "tabs": {
        "join": "Verbinding",
        "participants": "Deelnemers",
        "summary": "Samenvatting",
        "transcript": "Transcriptie",
        "description": "Beschrijving"
      },
      "organizer": "Organisator",
      "status": {
        "accepted": "Komt",
        "declined": "Kan niet",
        "pending": "Niet gereageerd"
      },
      "emptyMembers": "Geen deelnemers",
      "actions": {
        "save": "Opslaan",
        "cancelMeeting": "Vergadering annuleren",
        "copy": "Link kopiëren",
        "delete": "Videovergadering verwijderen"
      },
      "cancel": {
        "confirm": "Vergadering annuleren? Dit kan niet ongedaan worden gemaakt."
      },
      "unsavedChanges": {
        "confirm": "Wijzigingen in de vergadering opslaan?"
      },
      "modal": {
        "dateTime": "Datum en tijd van de vergadering",
        "duration": "Duur"
      },
      "durations": {
        "minutes": "{{count}} min",
        "hour": "{{count}} u",
        "hoursMinutes": "{{hours}} u {{minutes}} min"
      },
      "errors": {
        "load": "Vergadering kon niet worden geladen",
        "save": "Wijzigingen konden niet worden opgeslagen",
        "delete": "Vergadering kon niet worden verwijderd",
        "respond": "Antwoord kon niet worden verzonden",
        "externalAccess": "Toegang voor externe deelnemers kon niet worden geopend"
      },
      "sendToChat": {
        "menuItem": "Naar de chat sturen",
        "title": "Vergadering naar de chat sturen"
      },
      "recurrence": {
        "menu": {
          "item": "Herhaling"
        },
        "errors": {
          "createFailed": "Terugkerende vergaderingen konden niet worden gemaakt"
        }
      }
    },
    "proposals": {
      "title": "Suggesties",
      "decisions": "Besluiten",
      "preparing": "De samenvatting van de vergadering wordt voorbereid…",
      "failed": "De transcriptie kon niet worden geanalyseerd.",
      "empty": "Geen suggesties voor deze vergadering.",
      "createdIn": "Aangemaakt in",
      "project": "Project:",
      "changeProject": "Wijzigen",
      "agreed": "Afgesproken",
      "directives": "Opdrachten zonder bevestiging",
      "directivesHint": "Niemand heeft ze in het gesprek bevestigd. Controleer of ze van jou zijn.",
      "noteTasks": "Taken",
      "noteTasksHint": "Aangemaakt in Mijn taken",
      "calls": "Gesprekken",
      "creating": "Aanmaken…",
      "acceptAll": "Alles accepteren ({{count}})",
      "accept": "Accepteren",
      "okAlreadyCreated": "Ok, al gemaakt",
      "dismiss": "Negeren",
      "restore": "Herstellen",
      "created": "Gemaakt",
      "create": "Maken",
      "chooseProject": "Kies een project",
      "onlyForYou": "alleen voor jou",
      "dueDate": "tot {{date}}",
      "assignee": "uitvoerder: {{names}}",
      "kind": {
        "task": "Taak",
        "meeting": "Vergadering",
        "reminder": "Herinnering"
      },
      "errors": {
        "action": "Actie kon niet worden uitgevoerd"
      }
    },
    "meetingConferenceSection": {
      "ended": "De vergadering is afgelopen",
      "title": "Videovergadering",
      "join": "Verbinden",
      "openLink": "Deelnemen aan het gesprek",
      "add": "Toevoegen",
      "copy": "Link kopiëren",
      "delete": "Videovergadering verwijderen",
      "saveError": "Link kon niet worden opgeslagen"
    },
    "callRecording": {
      "rowReady": "{{duration}} · transcriptie klaar",
      "rowReadyMany": "Opnames: {{count}} · {{duration}} · transcriptie klaar",
      "rowProcessing": "Verwerken…",
      "rowFailed": "Opname kon niet worden verwerkt",
      "button": "Gespreksopname",
      "processing": "Gespreksopname · wordt verwerkt",
      "failed": "Gespreksopname · verwerkingsfout",
      "endedNoRecording": "Het gesprek is afgelopen, geen opname",
      "title": "Gespreksopname",
      "close": "Sluiten",
      "loading": "Opname laden…",
      "noAccess": "Geen toegang tot de opname van dit gesprek",
      "notReady": "De opname wordt nog verwerkt",
      "loadError": "Opname kon niet worden geladen",
      "audioMissing": "Het geluid van de opname is niet beschikbaar",
      "part": "Opname {{n}}",
      "participants": "Deelnemers",
      "transcript": "Transcriptie",
      "empty": "Geen spraak herkend in de opname",
      "follow": "Naar het huidige fragment",
      "play": "Afspelen",
      "pause": "Pauze",
      "guest": "gast",
      "speed": "Snelheid"
    },
    "conferenceMenuButton": {
      "addTitle": "Videovergadering toevoegen",
      "conference": "Conferentie",
      "defaultTopic": "Vergadering in Branzy"
    },
    "callAccessToggle": {
      "publicLabel": "Toegang openen voor externe gebruikers",
      "externalParticipants": "Externe deelnemers toestaan",
      "externalDescription": "Iedereen met de link neemt zonder Branzy-account deel aan het gesprek en wordt als gast aangemerkt.",
      "publicInfo": "Open voor externe deelnemers",
      "changeError": "Toegang tot het gesprek kon niet worden gewijzigd"
    },
    "copyIconButton": {
      "copy": "Kopiëren",
      "copied": "Gekopieerd"
    },
    "meetingParticipantsTable": {
      "currentUser": "Ik",
      "defaultMeeting": "Vergadering",
      "fields": {
        "members": "Deelnemers"
      },
      "schedule": {
        "current": "Huidige vergadering",
        "new": "Nieuwe vergadering",
        "unavailable": "Agenda niet beschikbaar"
      },
      "accessibility": {
        "removeMember": "Deelnemer verwijderen",
        "removeEmail": "{{email}} verwijderen"
      },
      "actions": {
        "addMember": "Lid toevoegen"
      },
      "remove": {
        "title": "Lid verwijderen?",
        "confirm": "Bevestigen"
      }
    },
    "durations": {
      "fifteen": "15 min",
      "thirty": "30 min",
      "oneHour": "1 uur",
      "twoHours": "2 uur",
      "threeHours": "3 uur",
      "oneDay": "1 dag"
    },
    "meetingRecurrenceModal": {
      "header": {
        "title": "Herhaling"
      },
      "actions": {
        "create": "Maken",
        "saving": "Maken…"
      },
      "period": {
        "label": "Verlengen met",
        "value": "{{count}} mnd",
        "accessibility": "Herhalingsperiode in maanden"
      },
      "frequency": {
        "label": "Elke",
        "week": "week",
        "twoWeeks": "2 weken",
        "month": "maand"
      }
    },
    "meetingDeleteModal": {
      "header": {
        "title": "Vergadering annuleren?"
      },
      "description": "Dit kan niet ongedaan worden gemaakt.",
      "actions": {
        "confirm": "Vergadering annuleren",
        "deleting": "Annuleren…"
      },
      "series": {
        "following": "Alle volgende vergaderingen verwijderen"
      }
    }
  },
  "project": {
    socket: { status: { noConnection: "Wachten op verbinding", serverNotResponding: "Server reageert niet", emitError: "Verzenden mislukt. Probeer het opnieuw.", reauthRequired: "Sessie verlopen. Log opnieuw in." } },
    "column": { "editor": { "edit": "Status bewerken", "name": "Statusnaam", "delete": "Verwijderen", "confirmDelete": "Ja, verwijderen", "cancel": "Annuleren", "notEmpty": "Verplaats of verwijder eerst de taken" } },
    "shell": { "filter": "Filter", "clearFilter": "Filter wissen", "notifications": "Meldingen", "moveToColumn": "Status wijzigen", "bulkStageError": "Sommige taken konden niet worden bijgewerkt. Probeer het opnieuw.", "deleting": "Verwijderen", "moving": "Verplaatsen", "updating": "Bijwerken" },
    "card": {
      "priority": {
        "low": "Standaard"
      }
    },
    "filter": {
      "priority": {
        "low": "Standaard"
      }
    },
    "menu": {
      "team": "Team",
      "settings": "Instellingen",
      "open": "Projectmenu"
    },
    "task": {
      "header": {
        "addDueDate": "Deadline toevoegen",
        "noDueDate": "Geen deadline",
        "dueBy": "Tot {{date}}",
        "changeStatus": "Status wijzigen",
        "statusProgress": "Voortgang van de taak",
        "completeStage": "Huidige status afronden",
        "reopenStage": "Status weer in behandeling nemen",
        "countdown": {
          "remaining": {
            "one": "Nog {{count}} dag",
            "few": "Nog {{count}} dagen",
            "many": "Nog {{count}} dagen"
          },
          "overdue": {
            "one": "{{count}} dag te laat",
            "few": "{{count}} dagen te laat",
            "many": "{{count}} dagen te laat"
          }
        }
      },
      "priority": {
        "selectTitle": "Prioriteit kiezen",
        "modal": {
          "title": "Prioriteit",
          "submit": "Kiezen"
        },
        "low": {
          "label": "Standaard",
          "description": "Normale werkvolgorde"
        },
        "medium": {
          "label": "Gemiddeld",
          "description": "Vraagt aandacht"
        },
        "high": {
          "label": "Hoog",
          "description": "Eerst uitvoeren"
        },
        "critical": {
          "label": "Kritiek",
          "description": "Vraagt directe aandacht"
        }
      },
      "messages": {
        "forward": "Doorsturen",
        "forwardTitle": "Bericht doorsturen",
        "forwardSend": "Verzenden",
        "forwarded": "Bericht doorgestuurd",
        "forwardError": "Bericht kon niet worden doorgestuurd",
        "forwardedLabel": "Doorgestuurd bericht",
        "viaAgent": "agent",
        "translation": {
          "title": "Berichten vertalen",
          "menuOn": "Vertaling: {{language}}",
          "off": "Uit",
          "readingIn": "Ik lees in: {{language}}",
          "pickerTitle": "Deze chat lezen in…",
          "hint": "Berichten van andere deelnemers worden naar deze taal vertaald. Je eigen berichten schrijf je zoals gewoonlijk.",
          "auto": "Auto",
          "chooseTarget": "Vertalen naar…",
          "close": "Vertaling uitschakelen",
          "from": "Vertalen uit",
          "to": "Vertalen naar",
          "fromPickerTitle": "Brontaal",
          "toPickerTitle": "Vertalen naar",
          "saveError": "Vertaaltaal kon niet worden gewijzigd",
          "translateMessage": "Vertalen",
          "translating": "Vertalen…",
          "failedRetry": "Vertalen mislukt · Opnieuw proberen",
          "showOriginal": "Vertaald · Origineel tonen",
          "showTranslation": "Vertaling tonen"
        }
      },
      "date": {
        "relative": {
          "afterTomorrow": "Overmorgen",
          "tomorrow": "Morgen",
          "today": "Vandaag",
          "yesterday": "Gisteren",
          "overdue": "Te laat"
        },
        "progress": {
          "summary": "Verstreken: {{elapsed}} d · Resterend: {{remaining}} d",
          "overdue": "Te laat: {{count}} d"
        }
      },
      "changes": {
        "noDate": "—",
        "createdLabel": "Aangemaakt",
        "spentTitle": "Tijd per status",
        "infoTitle": "Informatie"
      },
      "subscribers": {
        "sectionTitle": "Deelnemers",
        "addParticipantTooltip": "Lid toevoegen",
        "addToTaskTitle": "Aan taak toevoegen",
        "outsideTitle": "Niet in dit project",
        "needsApproval": "Goedkeuring nodig",
        "onApproval": "In goedkeuring",
        "approvedAssignment": "Goedgekeurd",
        "searchPlaceholder": "Zoeken in het team",
        "addButton": "Toevoegen",
        "addedBadge": "Toegevoegd",
        "notFoundDescription": "Gebruiker niet gevonden in dit project. Je kunt hem of haar uitnodigen via de projectinstellingen.",
        "inviteUser": "Uitnodigen voor het project",
        "message": "Bericht",
        "messageTooltip": "Bericht schrijven",
        "actionsTooltip": "Acties",
        "responsible": "Verantwoordelijke",
        "assignResponsible": "Verantwoordelijke maken",
        "removeResponsible": "Verantwoordelijkheid intrekken",
        "removeFromTaskButton": "Uit taak verwijderen",
        "empty": "Geen deelnemers"
      }
    },
    "board": {
      "card": {
        "dueDate": {
          "inDays": "Over {{count}} d"
        }
      }
    },
    "settings": {
      "pageTitle": "Projectinstellingen",
      "title": "Instellingen",
      "nav": {
        "ariaLabel": "Onderdelen van de instellingen"
      },
      "tabs": {
        "general": "Algemeen",
        "team": "Team",
        "notifications": "Meldingen",
        "access": "Toegang"
      },
      "general": {
        "projectName": {
          "label": "Projectnaam",
          "placeholder": "Projectnaam",
          "save": "Opslaan",
          "edit": "Bewerken"
        },
        "deleteProject": {
          "title": "Project verwijderen",
          "description": "Het project verdwijnt direct uit de lijsten van alle gebruikers. Na 30 dagen wordt het definitief verwijderd en kan het niet meer worden hersteld.",
          "button": "Project verwijderen",
          "errors": {
            "default": "Project kon niet worden verwijderd"
          },
          "modal": {
            "title": "Bevestig het verwijderen van het project",
            "cancel": "Annuleren",
            "pending": "Verwijderen…",
            "confirm": "Verwijderen bevestigen",
            "description": "Dit is onomkeerbaar. Typ ter bevestiging de exacte naam van het project.",
            "inputHint": "Typ de projectnaam: {{projectName}}",
            "inputPlaceholder": "Projectnaam"
          }
        },
        "exit": {
          "title": "Project verlaten",
          "description": "Na het verlaten zijn de taken en meldingen van het project niet meer voor je beschikbaar. Om weer toegang tot het bord te krijgen heb je een uitnodiging van een projectlid nodig.",
          "button": "Project verlaten",
          "modal": {
            "title": "Project verlaten",
            "cancel": "Annuleren",
            "confirm": "Ja, project verlaten",
            "description": "Na het verlaten zijn de taken en meldingen van het project niet meer voor je beschikbaar. Om weer toegang tot het bord te krijgen heb je een uitnodiging van een projectlid nodig."
          }
        },
        "projectImage": {
          "imageModalTitle": "Afbeelding kiezen",
          "imageChooseButton": "Afbeelding kiezen",
          "imageCloseButton": "Sluiten",
          "imageSaveButton": "Opslaan"
        }
      },
      "notifications": {
        "title": "Instellingen voor e-mailmeldingen over gebeurtenissen",
        "upcomingTasks": {
          "label": "Melden als de deadline van een taak morgen is",
          "description": "De melding wordt via push en/of e-mail naar alle deelnemers aan de taak gestuurd, afhankelijk van hun persoonlijke meldingsinstellingen."
        },
        "todaysTasks": {
          "label": "Melden als de deadline van een taak vandaag is",
          "description": "De melding wordt via push en/of e-mail naar alle deelnemers aan de taak gestuurd, afhankelijk van hun persoonlijke meldingsinstellingen."
        },
        "expiredTasks": {
          "label": "Melden over verlopen taken",
          "description": "De melding wordt via push en/of e-mail naar alle deelnemers aan de taak gestuurd, afhankelijk van hun persoonlijke meldingsinstellingen."
        }
      },
      "team": {
        "title": "Projectteam",
        "actions": {
          "invite": "Uitnodigen"
        },
        "search": {
          "placeholder": "Gebruiker zoeken op e-mail"
        },
        "empty": "Dit project heeft nog geen leden…",
        "invite": "Uitnodigen voor het project",
        "errors": {
          "inviteError": "Fout bij uitnodiging"
        },
        "group": {
          "disconnected": "Team ontkoppeld, de mensen blijven in de groep",
          "hint": "Teamleden komen direct in de groep. Zolang het team gekoppeld is, worden wijzigingen in de samenstelling overgenomen in de groep."
        },
        "sections": { "teams": "Teams", "users": "Gebruikers" },
        "linked": {
          "disconnect": "Team ontkoppelen",
          "disconnected": "Team ontkoppeld, de mensen blijven in het project",
          "updated": "Teamrechten bijgewerkt",
          "error": "Team kon niet worden gewijzigd",
          "permissionsHint": "Wijzigingen gelden voor alle teamleden in dit project en vervangen hun persoonlijke rechten."
        },
        "modal": {
          "title": "Lid uitnodigen",
          "pickTitle": "Zoek iemand om uit te nodigen",
          "alreadyInProject": "De gebruiker zit al in het project",
          "changeTarget": "Selectie wijzigen",
          tabs: { users: "Gebruikers", teams: "Teams" },
          teams: {
            sent: "Verzonden uitnodigingen: {{count}}",
            added: "Aan het project toegevoegd: {{count}}",
            nobody: "Team gekoppeld, alle leden zitten al in het project",
            description: "Teamleden komen direct met deze rechten in het project. Zolang het team gekoppeld is, worden wijzigingen in de leden in het project overgenomen.",
            empty: "Je zit nog in geen enkel team",
          },
          "permissionsLabel": "Rechten van de gebruiker",
          "lookup": {
            "notFoundDescription": "Deze gebruiker is niet geregistreerd bij Branzy — we sturen een e-mail met een uitnodiging om zich te registreren. Na de registratie kan hij of zij de uitnodiging voor het project accepteren.",
            "foundDescription": "Er wordt een uitnodiging naar deze gebruiker gestuurd.",
            "selectedDescription": "Alle geselecteerden krijgen een uitnodiging met deze rechten."
          },
          "actions": {
            "close": "Sluiten",
            next: "Volgende",
            addTeams: "Aan project toevoegen",
            "sendInvite": "Uitnodiging verzenden"
          }
        },
        "teamMate": {
          "role": {
            "admin": "Beheerder",
            "viewer": "Waarnemer"
          },
          "lastActivity": "Laatste activiteit:",
          "actions": {
            "closeDetails": "Details verbergen",
            "openDetails": "Details tonen",
            "removeUserTooltip": "Lid uit het project verwijderen",
            "remove": "Uit project verwijderen",
            "close": "Sluiten"
          },
          "permissions": {
            "functionalTitle": "Toegangsrechten",
            "createTask": "Taken maken",
            "createTaskDesc": "Het lid kan nieuwe taken in het project maken.",
            "createChannels": "Kanalen maken",
            "createChannelsDesc": "Het lid kan projectkanalen maken.",
            "updateDates": "Datums wijzigen",
            "updateDatesDesc": "Staat toe de begin- en einddatums van taken te wijzigen.",
            "updateColumn": "Status wijzigen",
            "updateColumnDesc": "Staat toe de status van taken te wijzigen.",
            "updatePriority": "Prioriteit wijzigen",
            "updatePriorityDesc": "Staat toe de prioriteit van taken te wijzigen.",
            "updateLabel": "Labels wijzigen",
            "updateLabelDesc": "Staat toe labels van taken toe te wijzen en te wijzigen.",
            "projectSettingsEntrance": "Toegang tot de projectinstellingen",
            "projectSettingsEntranceDesc": "Staat toe de projectinstellingen te openen en de configuratie te wijzigen.",
            "updateSuccess": "Rechten van de gebruiker bijgewerkt"
          }
        }
      }
    }
  },
  "shop": {
    "addonsView": {
      "header": {
        "title": "Extensies"
      },
      "actions": {
        "connect": "Koppelen",
        "disconnect": "Ontkoppelen",
        "cancel": "Annuleren"
      },
      "scopes": {
        "project": "Projectgebonden",
        "personal": "Persoonlijk"
      },
      "states": {
        "loading": "Laden…",
        "loadingProjects": "Projecten laden…",
        "connecting": "Koppelen…",
        "disconnecting": "Ontkoppelen…",
        "noProjects": "Geen projecten beschikbaar.",
        "projectsLoadError": "Projecten konden niet worden geladen",
        "projectFallback": "Project",
        "connectError": "Integratie kon niet worden gekoppeld",
        "connectGmailError": "Gmail kon niet worden gekoppeld",
        "connectGoogleCalendarError": "Google Agenda kon niet worden gekoppeld",
        "connectOutlookCalendarError": "Outlook-agenda kon niet worden gekoppeld",
        "connectYandexDiskError": "Yandex Disk kon niet worden gekoppeld",
        "connectGoogleDriveError": "Google Drive kon niet worden gekoppeld",
        "connectDropboxError": "Dropbox kon niet worden gekoppeld",
        "authUrlError": "Koppelingslink kon niet worden opgehaald",
        "projectPermissionError": "Je hebt geen rechten om de integratie aan dit project te koppelen",
        "disconnectError": "Integratie kon niet worden ontkoppeld",
        "disconnected": "Integratie ontkoppeld"
      },
      "modals": {
        "chooseProjectTitle": "Kies een project om {{name}} aan te koppelen",
        "chooseProjectDescription": "De integratie wordt aan het gekozen project gekoppeld.",
        "disconnectTitle": "{{name}} ontkoppelen?",
        "disconnectDescription": "Weet je zeker dat je deze extensie wilt ontkoppelen?"
      },
      "categories": {
        "mail": {
          "name": "E-mail",
          "description": "Ontvang e-mails in Branzy en antwoord vanuit de chat."
        },
        "cloud_storage": {
          "name": "Cloudopslag",
          "description": "Koppel diensten om bestanden vanuit de chat te uploaden en te delen."
        },
        "calendars": {
          "name": "Agenda’s",
          "description": "Plan evenementen en vergaderingen in de agenda."
        },
        "communication": {
          "name": "Communicatie",
          "description": "Maak links voor videovergaderingen rechtstreeks vanuit de chat."
        },
        "task_trackers": {
          "name": "Taaktrackers",
          "description": "Maak taken en koppel ze aan externe systemen."
        }
      },
      "integrations": {
        "gmail": {
          "name": "Gmail",
          "description": "Ontvang e-mails in Branzy en antwoord vanuit de chat"
        },
        "google_calendar": {
          "name": "Google Agenda",
          "description": "Vergaderingen en afspraken uit je persoonlijke agenda"
        },
        "outlook_calendar": {
          "name": "Outlook-agenda",
          "description": "Vergaderingen en afspraken uit je Outlook- / Microsoft 365-agenda"
        },
        "yandex_disk": {
          "name": "Yandex Disk",
          "description": "Upload bestanden rechtstreeks vanuit de chat met de opdracht /yadisk"
        },
        "google_drive": {
          "name": "Google Drive",
          "description": "Upload bestanden rechtstreeks vanuit de chat met de opdracht /gdrive_add"
        },
        "dropbox": {
          "name": "Dropbox",
          "description": "Upload bestanden rechtstreeks vanuit de chat met de opdracht /dropbox"
        }
      }
    }
  },
  "navigation": {
    "bottomMenu": {
      "navigation": {
        "projects": "Projecten",
        "messages": "Berichten",
        "profile": "Profiel"
      }
    },
    "leftMenu": {
        sections: { company: "Bedrijf" },
      "accessibility": {
        "profile": "Je profiel",
        "bottomNavigation": "Navigatie onderaan",
        "openProjectList": "Projectlijst openen"
      },
      "navigation": {
        "tasks": "Taken",
        "chats": "Chats",
        "meetings": "Agenda",
        "results": "Resultaten"
      },
      "projects": {
        "noActiveProject": "Kies een project",
        "title": "Project",
        "create": "Project maken",
        "settings": "Projectinstellingen"
      },
      "chats": {
        "emptyPreview": "Nog geen berichten",
        "title": "Privéchats"
      },
      "profile": {
        "title": "Profiel",
        "settings": "Instellingen",
        "integrations": "Extensies"
      },
      "subscription": {
        "title": "Abonnement",
        "free": "Geen abonnement",
        "personalPro": "Personal Pro",
        "teamPro": "Pro",
        "pending": "In afwachting van betaling",
        "unknown": "Status niet beschikbaar"
      }
    }
  },
  "app": {
    "app": {
      "notFound": {
        "message": "Branzy-pagina niet gevonden",
        "code": "404"
      }
    }
  },
  "home": {
    "homeWelcome": {
      "sections": {
        "topProjects": "Mijn projecten",
        "unreadChats": "Berichten",
        "recentTasks": "Recente taken"
      }
    }
  },
  "pwa": {
    "update": {
      "title": "Er is een nieuwe versie beschikbaar",
      "action": "Bijwerken",
      "close": "Later",
    },
    "pwaInstallBanner": {
      "accessibility": {
        "close": "Sluiten"
      },
      "header": {
        "title": "Branzy als app installeren?",
        "description": "Snelle toegang vanaf het startscherm en een eigen venster zonder adresbalk."
      },
      "actions": {
        "install": "Installeren"
      }
    }
  },
  "dev": {
    "errorBoundary": {
      "header": {
        "title": "Er is iets misgegaan"
      },
      "content": {
        "description": "De app kon deze pagina niet weergeven. Opnieuw laden helpt meestal — je gegevens zijn niet verloren gegaan."
      },
      "actions": {
        "reload": "Pagina opnieuw laden"
      },
      "details": {
        "summary": "Details voor de ontwikkelaar"
      }
    }
  },
  "components": {
    "paywall": {
      "brand": "BRANZY-ABONNEMENTEN",
      "header": {
        "title": "Kies het abonnement dat bij je past",
        "subtitle": "Probeer 30 dagen alles gratis en kies daarna Pro. Chats blijven gratis"
      },
      "billing": {
        "ariaLabel": "Betaalperiode",
        "year": "Jaarlijkse betaling",
        "month": "Maandelijkse betaling",
        "recommended": "Voordeliger",
        "save": "Je bespaart {{amount}}"
      },
      "states": {
        "loading": "Abonnementen laden…"
      },
      "errors": {
        "load": "De abonnementsopties konden niet worden geladen."
      },
      "comparison": {
        "title": "Abonnementen vergelijken",
        "subtitle": "De eerste 30 dagen is alles inbegrepen. Daarna blijven chats gratis en is voor de rest een abonnement nodig.",
        "feature": "Functie",
        "free": "Proefperiode",
        "pro": "Pro",
        "freeTeamSize": "Zonder creditcard",
        "alwaysFree": "Altijd gratis",
        "trial": "30 dagen",
        "rows": {
          "chats": {
            "label": "Chats, groepen en 1-op-1-gesprekken"
          },
          "tasks": {
            "label": "Taken en borden"
          },
          "meetings": {
            "label": "Vergaderingen en agenda"
          },
          "workChats": {
            "label": "Chats van taken en vergaderingen"
          },
          "recording": {
            "label": "Gespreksopname en transcripties"
          }
        }
      },
      "notifications": {
        "freeSelected": "Chats blijven gratis. De rest is beschikbaar tijdens de proefperiode en met een abonnement.",
        "providerUnavailable": "Betalen voor Pro is beschikbaar zodra een nieuwe betalingsprovider is gekoppeld."
      },
      "free": {
        "title": "Proefperiode",
        "forever": "30 dagen",
        "actions": {
          "continue": "Niet nu",
          "noCardRequired": "Geen kaart nodig"
        }
      },
      "pro": {
        "titlePersonal": "Personal Pro",
        "titleTeam": "Pro",
        "recommended": "Aanbevolen",
        "seats": {
          "label": "Teamgrootte",
          "count_one": "{{count}} gebruiker",
          "count_other": "{{count}} gebruikers",
          "yourTeamSize": "Grootte van je team",
          "discountLabel": "Teamkorting",
          "discount": "Korting op basis van teamgrootte: {{discount}}%"
        },
        "modal": {
          "title": "Kies de teamgrootte",
          "subtitle": "Geef het aantal gebruikers op en controleer de totale kosten vóór je koopt.",
          "close": "Sluiten",
          "cancel": "Annuleren"
        },
        "price": {
          "perMonth": "per maand",
          "total": "{{price}} totaal",
          "monthlyEquivalent": "per maand",
          "perUserMonth": "per gebruiker / maand",
          "monthlyTotal": "{{price}} / maand",
          "annualTotal": "{{price}} / jaar",
          "annualHint": "Bij jaarlijkse betaling",
          "monthlyHint": "Bij maandelijkse betaling",
          "discount": "In plaats van {{gross}} per maand · {{discount}}% korting voor {{users}}",
          "teamHint": "Prijs voor het hele team. De eigenaar neemt de eerste plek in de licentie in."
        },
        "features": {
          "free": "Chats, groepen en 1-op-1-gesprekken",
          "freeDescription": "Berichten en gesprekken tussen twee personen blijven voor altijd gratis.",
          "teamwork": "Werk samen in gedeelde projecten",
          "teamworkDescription": "Nodig collega’s uit, wijs taken toe en bewaar updates, bestanden en discussies in één gedeelde ruimte.",
          "voiceNotes": "Zet spraaknotities om in doorzoekbare tekst",
          "voiceNotesDescription": "Vind ideeën en besluiten direct, zonder elk bericht opnieuw te beluisteren.",
          "meetings": "Neem vergaderingen op en ontvang de transcriptie",
          "meetingsDescription": "Bewaar elke discussie als opname en kant-en-klare tekstuele transcriptie.",
          "integrations": "Koppel Codex en Claude aan je werkproces",
          "integrationsDescription": "Gebruik AI waar je werkt: voor plannen, schrijven en het vooruithelpen van projecten."
        },
        "actions": {
          "choose": "Kiezen",
          "selectYearly": "Personal Pro voor een jaar kopen · {{price}}",
          "selectYearlyTeam": "Pro voor een jaar kopen voor {{users}} · {{price}}",
          "selectMonthly": "Personal Pro kopen · {{price}}",
          "selectMonthlyTeam": "Pro kopen voor {{users}} · {{price}}",
          "buying": "Licentie activeren…",
          "instantAccess": "Direct toegang na betaling"
        }
      },
      "faq": {
        "title": "Heb je vragen?",
        "subtitle": "Alles wat je moet weten voordat je overstapt op Pro",
        "cancel": {
          "question": "Kan ik mijn abonnement op elk moment opzeggen?",
          "answer": "Ja. Je kunt de verlenging op elk moment uitschakelen en Pro blijft actief tot het einde van de betaalde periode."
        },
        "change": {
          "question": "Kan ik later het abonnement, de teamgrootte of de verlenging wijzigen?",
          "answer": "Ja. Je kunt het abonnement en het aantal gebruikers wijzigen of de verlenging op elk moment uitschakelen."
        },
        "pro": {
          "question": "Wat zit er in Pro?",
          "answer": "Na de proefperiode van 30 dagen ontgrendelt Pro taken, vergaderingen, chats van taken en vergaderingen, gespreksopname en transcripties. Chats en 1-op-1-gesprekken zijn altijd gratis."
        },
        "reassurance": {
          "private": {
            "title": "Je gegevens zijn beschermd"
          },
          "cancel": {
            "title": "Op elk moment opzegbaar"
          },
          "fast": {
            "title": "Stap in minder dan een minuut over op Pro"
          }
        }
      },
      "footer": "Het aantal gebruikers en het abonnement kunnen later worden gewijzigd. De verlenging kan op elk moment worden uitgeschakeld."
    },
    "paywallRequiredModal": {
      "title": "Abonnement vereist",
      "defaultMessage": "Je proefperiode is afgelopen. Voor deze actie is een abonnement nodig — chats blijven gratis.",
      "actions": {
        "later": "Later",
        "upgrade": "Abonnement afsluiten"
      }
    },
    "avatar": {
      "accessibility": {
        "deletedAccount": "Verwijderd account"
      }
    },
    "autoResizeTextarea": {
      "accessibility": {
        "openMenu": "Menu openen"
      },
      "actions": {
        "menu": "Menu"
      }
    },
    "createModal": {
      "accessibility": {
        "close": "Venster sluiten"
      },
      "actions": {
        "cancel": "Annuleren",
        "create": "Maken"
      }
    },
    "modalView": {
      "accessibility": {
        "dialog": "Modaal venster"
      },
      "actions": {
        "close": "Sluiten"
      }
    },
    "snackBar": {
      "accessibility": {
        "close": "Melding sluiten"
      }
    },
    "statusSnackbar": {
      "time": {
        "seconds": "s"
      }
    },
    "lastSeen": {
      "states": {
        "now": "nu",
        "online": "Nu online",
        "recently": "Onlangs"
      },
      "relative": {
        "daysAgo": "{{count}} d geleden",
        "hoursAgo": "{{count}} u geleden"
      }
    },
    "sendCardToChat": {
      "send": "Verzenden",
      "success": "Naar de chat gestuurd",
      "partialError": "Niet in alle chats kon worden verzonden. Tik op «Verzenden» om het opnieuw te proberen."
    },
    "chatPickerModal": {
      "title": "Kies chats",
      "done": "Klaar"
    },
    "chatPicker": {
      "kind": {
        "task": "Taak",
        "meeting": "Vergadering",
        "group": "Groep"
      },
      "deselect": "Verwijderen",
      "noSelection": "Geen chat geselecteerd",
      "loading": "Laden…",
      "empty": "Geen chats beschikbaar"
    },
    "userPickerModal": {
      "header": {
        "title": "Lid toevoegen"
      },
      "actions": {
        "done": "Klaar"
      }
    },
    "userPicker": {
      "search": {
        "hintWithEmail": "Begin met het typen van een naam of e-mailadres",
        "hint": "Begin met het typen van een voor- of achternaam",
        "tooShort": "Typ minstens twee tekens",
        "emailHint": "Tik op het vinkje om per e-mail uit te nodigen",
        "empty": "Niemand gevonden",
        "placeholderWithEmail": "Zoeken op naam of e-mail",
        "placeholder": "Gebruikers zoeken"
      },
      "contacts": {
        "empty": "Hier verschijnen mensen met wie je privé chat. Zoek de gewenste persoon via zoeken."
      },
      "actions": {
        "deselect": "Verwijderen",
        "addEmail": "Uitnodigen per e-mail",
        "closeSearch": "Zoeken sluiten"
      },
      "header": {
        "contacts": "Mijn contacten"
      },
      "states": {
        "loading": "Laden…",
        "loadError": "Lijst kon niet worden geladen"
      }
    },
    "globalSearchModal": {
      "header": {
        "title": "Zoeken"
      },
      "fields": {
        "placeholder": "Snel zoeken"
      },
      "tabs": {
        "tasks": "Taken",
        "contacts": "Mensen en groepen",
        "messages": "Berichten"
      },
      "sections": {
        "directMatches": "Directe treffers",
        "similarTasks": "Vergelijkbare taken",
        "hasChat": "Met chat",
        "sameCompany": "Je bedrijf",
        "otherContacts": "Overige"
      },
      "resultTypes": {
        "group": "Groep",
        "direct": "Privéchat"
      },
      "results": {
        "emptyMessage": "Bericht"
      },
      "actions": {
        "clear": "Wissen",
        "close": "Sluiten"
      },
      "states": {
        "noResults": "Niets gevonden"
      }
    },
    "datePickerTW": {
      "navigation": {
        "previousMonth": "Vorige maand",
        "nextMonth": "Volgende maand"
      },
      "fields": {
        "time": "Tijd"
      },
      "actions": {
        "noDate": "Zonder datum"
      },
      "quickPicks": {
        "today": "Vandaag",
        "tomorrow": "Morgen",
        "afterTomorrow": "Overmorgen",
        "inWeek": "Over een week",
        "inTwoWeeks": "Over 2 weken",
        "inMonth": "Over een maand"
      }
    },
    "file": {
      "actions": {
        "download": "Downloaden",
        "open": "Openen",
        "drag": "Sleep het bestand",
        "more": "Meer acties",
        "rename": "Hernoemen",
        "delete": "Verwijderen",
        "saveName": "Bestandsnaam opslaan",
        "save": "Opslaan",
        "closeVideo": "Video sluiten"
      },
      "states": {
        "videoLoading": "Laden…",
        "videoLoadError": "Video kon niet worden geladen"
      },
      "units": {
        "bytes": "bytes"
      }
    },
    "floatingTextarea": {
      "accessibility": {
        "research": "Onderzoeken: een zoekopdracht op internet starten"
      },
      "actions": {
        "research": "Onderzoeken",
        "find": "Zoeken"
      },
      "states": {
        "searching": "Zoeken…"
      }
    },
    "roadmap": {
      "actions": {
        "removeRelation": "Koppeling verwijderen"
      }
    },
    "messenger": {
      "widgets": {
        "callCard": {
          "header": {
            "call": "Gesprek",
            "callNow": "Gesprek · nu",
            "videoCall": "Videogesprek"
          },
          "states": {
            "expired": "Het gesprek is verlopen",
            "ended": "Gesprek beëindigd",
            "active": "Gesprek bezig · {{participants}}",
            "empty": "Gesprek gestart — niemand in de ruimte",
            "public": "Open voor externen"
          },
          "participants": {
            "one": "{{count}} deelnemer",
            "few": "{{count}} deelnemers",
            "many": "{{count}} deelnemers"
          },
          "duration": {
            "hours": "{{hours}} u {{minutes}} min",
            "minutes": "{{count}} min",
            "seconds": "{{count}} s"
          },
          "actions": {
            "unavailable": "Gesprek niet beschikbaar",
            "return": "Terug naar het gesprek",
            "join": "Deelnemen"
          }
        },
        "meetingCard": {
          "header": {
            "title": "Vergadering"
          },
          "actions": {
            "open": "Openen →"
          }
        },
        "meetingWidget": {
          "currentUser": "Ik",
          "header": {
            "title": "Vergadering"
          },
          "fields": {
            "titlePlaceholder": "Onderwerp van de vergadering",
            "dateTime": "Datum en tijd van de vergadering",
            "call": "Gesprek",
            "description": "Beschrijving",
            "descriptionPlaceholder": "Beschrijving"
          },
          "durations": {
            "fifteenMinutes": "15 min",
            "thirtyMinutes": "30 min",
            "oneHour": "1 uur",
            "twoHours": "2 uur"
          },
          "conference": {
            "branzy": "Branzy-conferentie",
            "external": "Externe videovergadering"
          },
          "participants": {
            "one": "{{count}} deelnemer",
            "many": "{{count}} deelnemers"
          },
          "actions": {
            "close": "Sluiten",
            "join": "Verbinden",
            "openLink": "Link openen",
            "removeConference": "Conferentie verwijderen",
            "cancel": "Annuleren",
            "create": "Vergadering maken",
            "save": "Opslaan"
          },
          "states": {
            "createError": "Vergadering kon niet worden gemaakt",
            "creating": "Maken…"
          },
          "modal": {
            "startTitle": "Begin van de vergadering"
          }
        },
        "findTaskWidget": {
          "header": {
            "title": "Taak zoeken"
          },
          "fields": {
            "searchPlaceholder": "Voer de naam van de taak in"
          },
          "actions": {
            "close": "Sluiten",
            "cancel": "Annuleren",
            "publish": "In het kanaal plaatsen"
          }
        },
        "taskCard": {
          "header": {
            "title": "Taak"
          },
          "fields": {
            "assignee": "Uitvoerder",
            "dueDate": "Deadline",
            "priority": "Prioriteit"
          },
          "priority": {
            "low": "Standaard",
            "medium": "Gemiddeld",
            "high": "Hoog",
            "critical": "Kritiek"
          },
          "actions": {
            "open": "Openen →"
          }
        },
        "taskWidget": {
          "header": {
            "title": "Taak"
          },
          "fields": {
            "titlePlaceholder": "Naam van de taak",
            "project": "Project",
            "column": "Kolom",
            "participants": "Deelnemers"
          },
          "states": {
            "noProject": "Niet geselecteerd",
            "firstColumn": "Eerste status",
            "failedAllSubscribers": "Deelnemers konden niet aan de taak worden toegevoegd",
            "failedSubscribers": "Deelnemers konden niet worden toegevoegd: {{count}}"
          },
          "actions": {
            "close": "Sluiten",
            "addParticipant": "Lid toevoegen",
            "cancel": "Annuleren",
            "create": "Taak maken"
          }
        }
      }
    },
    "layout": {
      "topMenu": {
        "navigation": {
          "backToProjectList": "Terug naar de projectlijst"
        },
        "accessibility": {
          "actions": "Acties"
        }
      }
    },
    "blockEditor": {
      "blockEditor": {
        "dropzone": {
          "hint": "Sleep de bestanden hierheen"
        },
        "toolbar": {
          "heading1": "Kop 1",
          "heading2": "Kop 2",
          "heading3": "Kop 3",
          "insertTable": "Tabel invoegen",
          "addRowAfter": "Rij eronder toevoegen",
          "addColumnAfter": "Kolom rechts toevoegen",
          "deleteRow": "Rij verwijderen",
          "deleteColumn": "Kolom verwijderen",
          "increaseIndent": "Inspringing vergroten",
          "decreaseIndent": "Inspringing verkleinen",
          "bulletList": "Lijst",
          "orderedList": "Genummerde lijst",
          "taskList": "Checklist",
          "gantt": "Gantt-diagram",
          "diagram": "Diagram",
          "table": "Tabel"
        },
        "actions": {
          "save": "Opslaan",
          "removeBlock": "Blok verwijderen"
        },
        "attachments": {
          "attachFile": "Bestand toevoegen"
        }
      },
      "blockRow": {
        "accessibility": {
          "dragToReorder": "Slepen"
        }
      },
      "ganttBlock": {
        "title": "Gantt-diagram",
        "stages": "Fasen",
        "addStage": "Nieuwe fase",
        "stageNamePlaceholder": "Naam van de fase",
        "stagePlaceholder": "Nieuwe fase",
        "unnamedStage": "Fase zonder naam",
        "dragStage": "Fase slepen",
        "color": "Kleur van de fase",
        "zoom": {
          "day": "Dag",
          "week": "Week",
          "month": "Maand"
        }
      },
      "diagramAttachmentBlock": {
        "accessibility": {
          "close": "Diagram sluiten"
        },
        "states": {
          "loading": "Diagram laden…",
          "loadError": "Diagram kon niet worden geladen"
        },
        "actions": {
          "open": "Diagram openen"
        },
        "hints": {
          "edit": "Klik om de editor te openen"
        }
      },
      "floatingToolbar": {
        "actions": {
          "bold": "Vet",
          "italic": "Cursief",
          "underline": "Onderstreept",
          "strike": "Doorgehaald",
          "textColor": "Tekstkleur"
        }
      }
    }
  },
  "analytics": {
    "analyticsTabView": {
      "header": {
        "title": "Resultaten"
      },
      "navigation": {
        "ariaLabel": "Onderdelen van de projectanalyse"
      },
      "tabs": {
        "general": "Algemene informatie",
        "team": "Team",
        "labels": "Labels"
      }
    }
  },
  projectList: {
    addProject: "Project toevoegen",
  },
  createMenu: {
    button: "Snelle acties",
    title: "Start een gesprek",
    call: "Videogesprek",
    callHint: "Van aangezicht tot aangezicht",
    chat: "Chat",
    chatHint: "Tekstgesprek",
    task: "Taak",
    reminder: "Herinnering",
    meeting: "Vergadering",
    callError: "Kon het gesprek niet starten",
    meetingError: "Kon de afspraak niet maken",
    selectProject: "Kies een project voor de taak",
  },
  "messages": {
    newChatTitle: "Nieuwe chat",
    openChatAction: "Openen",
    "loading_chats": "Chats laden",
    "searchTypeContacts": "Mensen en groepen",
    "title": "Chats",
    "archivedChats": "Gearchiveerde chats",
    "allChats": "Alle chats",
    "emptyFolderList": "Nog geen berichten",
    "emptyFolderListHint": "Berichten van deze koppeling verschijnen hier.",
    "archiveChat": "Archiveren",
    "unarchiveChat": "Uit archief halen",
    "archiveChatSuccess": "Chat gearchiveerd",
    "unarchiveChatSuccess": "Chat teruggezet in de lijst",
    "archiveChatError": "Archief kon niet worden bijgewerkt",
    "emptyArchivedList": "Nog geen chats in het archief",
    "emptyArchivedListHint": "Gearchiveerde chats verschijnen hier."
  },
  "cookieConsent": {
    "title": "Cookie-instellingen",
    "text": "We gebruiken de cookies die nodig zijn voor de werking van Branzy. Analyse wordt alleen met je toestemming ingeschakeld.",
    "policy": "Cookiebeleid",
    "necessary": "Alleen noodzakelijke",
    "analytics": "Analyse accepteren",
    "settings": "Cookie-instellingen"
  },
  welcomeTour: {
    skip: "Overslaan",
    next: "Verder",
    finish: "Eerste vergadering maken",
    slides: {
      call: {
        title: "Bellen in twee tikken",
        text: "Tik op de belknop en de ruimte is klaar. Voeg mensen uit je contacten toe en neem deel: de opname start. Na het gesprek verschijnen de samenvatting en suggesties.",
      },
      record: {
        title: "Neem een live gesprek op",
        text: "Vergadering ter plekke? Tik op live opnemen, bevestig dat iedereen het weet en praat. Je krijgt een transcript en een lijst met afspraken.",
      },
      recap: {
        title: "Resultaten: AI stelt voor, jij beslist",
        text: "Accepteer of wijs voorgestelde taken af: geaccepteerde komen direct op je bord. Elke suggestie verwijst naar het moment in het gesprek.",
      },
    },
  },
  videoCalls: {
    "title": "Videogesprekken",
    "subtitle": "Maak een gesprek en stuur de link naar collega's. Iedereen met de link kan deelnemen.",
    "newCall": "Nieuw videogesprek",
    "copy": "Link kopiëren",
    "copied": "Link gekopieerd",
    "created": "Gesprek gemaakt, link gekopieerd",
    "join": "Deelnemen",
    "delete": "Verwijderen",
    "deleteTitle": "Dit gesprek verwijderen?",
    "deleteText": "De link werkt dan niet meer.",
    "room": {
      "title": "Videogesprek",
      "guest": "gast",
      "screen": "scherm",
      "minimize": "Gesprek minimaliseren",
      "reconnecting": "Opnieuw verbinden…",
      "reconnectingShort": "Verbinden…",
      "participantsShort": "{{count}} in gesprek",
      "camerasOff": "Camera's staan uit",
      "micOff": "Microfoon uit",
      "micOn": "Microfoon aan",
      "cameraOff": "Camera uit",
      "cameraOn": "Camera aan",
      "shareStart": "Scherm delen",
      "shareStop": "Delen stoppen",
      "leave": "Gesprek verlaten",
      "returnToCall": "Terug naar gesprek",
      "pill": "Gesprek · {{time}}"
    },
    "prejoin": {
      "microphone": "Microfoon",
      "camera": "Camera",
      "noDevice": "Niet gevonden",
      "connecting": "Verbinden…",
      "withCamera": "Deelnemen met camera",
      "audioOnly": "Alleen audio"
    },
    "guest": {
      "loading": "Gesprek laden…",
      "title": "Branzy-videogesprek",
      "name": "Je naam"
    },
    "errors": {
      "notFound": "Deze gesprekslink is niet meer geldig.",
      "notConfigured": "Videogesprekken zijn niet ingesteld op de server.",
      "join": "Verbinden met het gesprek is mislukt. Probeer opnieuw.",
      "devices": "Geen toegang tot camera en microfoon. Sta dit toe in de browser.",
      "copy": "Kopiëren mislukt. Selecteer en kopieer de link.",
      "create": "Gesprek maken is mislukt.",
      "delete": "Gesprek verwijderen is mislukt.",
      "load": "Gesprekken laden is mislukt."
    }
  },
};
