export const sv = {
  desktopUpdate: {
    available: "Version {{version}} finns tillgänglig",
    downloading: "Hämtar uppdateringen… {{percent}} %",
    ready: "Version {{version}} är klar att installeras",
    error: "Det gick inte att hämta uppdateringen",
    afterCall: "Du kan uppdatera efter samtalet",
    restart: "Starta om",
  },
  repeats: {
    tab: "Upprepningar", projected: "Kommande upprepning", loading: "Läser in…", loadError: "Det gick inte att läsa in upprepningarna", retry: "Försök igen",
    noDue: "Inget förfallodatum", completedOn: "Slutförd {{date}}", more: "Visa tidigare",
    status: { cancelled: "Avbruten", inProgress: "Pågår", done: "Slutförd", onTime: "Slutförd i tid", late: "Slutförd för sent" },
  },
  requestForms: {"formsTitle": "Ansökningsformulär", "title": "Förfrågningar", "create": "Nytt ansökningsformulär", "hint": "Kollegor fyller i en förfrågan, den godkänns och blir sedan en uppgift.", "empty": "Inga ansökningsformulär än.", "noProject": "Inget projekt valt", "enabled": "Tar emot förfrågningar", "disabled": "Av", "name": "Formulärets namn", "description": "Vad formuläret är till för", "taskSection": "Var uppgiften hamnar", "project": "Projekt", "chooseProject": "Välj ett projekt", "column": "Kolumn", "firstColumn": "Första kolumnen", "questions": "Frågor", "questionText": "Fråga", "route": "Godkännande", "routeHint": "Stegen går efter varandra. Utan steg blir förfrågan en uppgift direkt.", "executors": "Vem som gör uppgiften", "executorsHint": "De läggs till i uppgiften när förfrågan har godkänts.", "addAssignee": "Lägg till person", "responsible": "Ansvarig", "noResponsible": "Inte vald", "delete": "Ta bort", "types": {"list": "Lista", "number": "Tal", "text": "Text"}, "targets": {"priority": "Prioritet"}, "errors": {"generic": "Något gick fel. Försök igen.", "bad_name": "Ange formulärets namn.", "bad_description": "Beskrivningen är för lång.", "bad_project": "Välj ett projekt för uppgifterna.", "bad_column": "Välj en annan kolumn.", "project_access_denied": "Du kan inte skapa uppgifter i det här projektet.", "access_denied": "Endast företagets administratörer kan ändra ansökningsformulär.", "bad_label": "Varje fråga måste ha en text.", "bad_options": "Fyll i alternativen: inga tomma eller upprepade.", "bad_questions": "Kontrollera frågorna.", "no_executors": "Välj vem som ska göra uppgiften.", "unknown_user": "Någon i förfrågans inställningar finns inte längre i företaget.", "unknown_team": "Ett av teamen finns inte längre.", "bad_responsible": "Den ansvariga måste vara en av de tilldelade.", "too_many_executors": "För många tilldelade.", "too_many_members": "För många personer i ett steg.", "too_many_forms": "Företaget har för många ansökningsformulär.", "not_found": "Förfrågan är inte längre tillgänglig.", "no_questions": "Lägg till minst en fråga.", "too_deep": "Trädet är för djupt.", "bad_term": "Välj en annan tidsfrist."}, "cancel": "Avbryt", "confirmDelete": "Ta bort? Klicka igen", "multiple": "Tillåt flera värden", "removeOption": "Ta bort alternativ", "optionName": "Alternativets namn", "addOption": "Lägg till alternativ", "newQuestion": "Ny fråga", "deleteForm": "Ta bort formuläret", "answerType": "Svarstyp", "steps": {"form": "Formulär", "questions": "Frågor", "task": "Uppgift", "approval": "Godkännande", "activate": "Aktivera"}, "start": "Start", "followUp": "Lägg till följdfråga", "numberHint": "Svaret är ett heltal.", "textHint": "Svaret är fritext.", "next": "Nästa", "back": "Tillbaka", "done": "Klar", "addTeam": "Lägg till team", "activateTitle": "Slå på formuläret", "activateHint": "När det är påslaget kan kollegor skicka ansökningar med formuläret.", "views": {"new": "Ny förfrågan", "mine": "Mina förfrågningar", "incoming": "Inkommande"}, "status": {"draft": "Utkast", "on_approval": "Väntar på godkännande", "approved": "Godkänd", "rejected": "Inte godkänd", "withdrawn": "Återkallad"}, "choose": "Välj…", "submit": "Skicka förfrågan", "saveAnswers": "Spara svar", "editAnswers": "Ändra svar", "noAvailable": "Ingen förfrågan är tillgänglig än. En företagsadmin slår på förfrågningar i Company → Ansökningsformulär.", "noRequests": "Inga förfrågningar än.", "projectUnavailable": "Uppgiften skapades inte: förfrågans projekt är inte tillgängligt.", "requestErrors": {"form_unavailable": "Förfrågan tas inte längre emot.", "form_broken": "Förfrågan är fel inställd. Företagets administratörer har meddelats.", "answer_required": "Svara på alla frågor.", "bad_answer": "Förfrågan har ändrats. Kontrollera dina svar.", "not_editable": "Förfrågan kan inte längre ändras.", "not_submittable": "Förfrågan har redan skickats.", "not_found": "Förfrågan är inte tillgänglig."}, "term": "Tidsfrist", "noTerm": "Ingen tidsfrist", "progress": {"title": "Uppgiftens förlopp", "due": "Klart senast {{date}}", "noDue": "Inget slutdatum", "overdue": "Försenad, dagar: {{count}}", "done": "Klar {{date}}", "deleted": "Uppgiften har tagits bort."}, "search": "Sök förfrågningar", "nothingFound": "Inget hittades.", "formsSearch": "Sök formulär"},
  approvals: {"cancel": "Avbryt", "loading": "Laddar…", "tab": "Godkännande", "open": "Öppna", "you": "Du", "stage": "Steg {{number}}", "round": "Omgång {{number}}", "decision": {"approved": "Godkänt", "rejected": "Inte godkänt", "auto": "Godkänt automatiskt", "autoRejected": "Inte godkänt (tiden gick ut)", "yourTurn": "Ditt beslut behövs", "waiting": "Väntar"}, "stageState": {"approved": "Klart", "rejected": "Avslaget", "activeUntil": "Till {{date}}", "waiting": "Efter steg {{number}}"}, "panel": {"active": "Väntar på godkännande", "approved": "Godkänt", "rejected": "Inte godkänt", "dueToday": "Förfaller i dag", "startedBy": "Startat av {{name}}", "taskChanged": "Uppgiften har ändrats sedan den skickades.", "comments": "Kommentarer", "decisionPlaceholder": "Kommentar till ditt beslut…", "approve": "Godkänn", "reject": "Godkänn inte", "withdraw": "Återkalla", "withdrawText": "Godkännandet stoppas och personerna i flödet förlorar åtkomsten till uppgiften. Flödet finns kvar: du kan ändra det och skicka igen.", "resend": "Skicka igen", "newRoute": "Nytt flöde", "sharedForApproval": "Uppgiften har delats med dig för godkännande.", "daysLeft_one": "{{count}} dag kvar", "daysLeft_other": "{{count}} dagar kvar", "withdrawn": "Tillbakadraget"}, "delegate": {"title": "Lägg till godkännare", "submit": "Lägg till"}, "send": {"title": "Skicka för godkännande", "submit": "Skicka", "hint": "Stegen följer efter varandra och personerna i ett steg godkänner parallellt. De som läggs till under en godkännare ger sitt utlåtande, beslutet ligger kvar hos godkännaren. Uteblivet svar i tid räknas som godkännande.", "term": "Tidsfrist", "removeStage": "Ta bort steg", "addStage": "Lägg till steg", "notePlaceholder": "Vad ska godkännas…", "workingDays_one": "{{count}} arbetsdag", "workingDays_other": "{{count}} arbetsdagar", "total_one": "Totalt: {{count}} arbetsdag", "total_other": "Totalt: {{count}} arbetsdagar", "withdrawnHint": "Godkännandet har dragits tillbaka. Ändra flödet och skicka igen."}, "picker": {"addPerson": "Lägg till en person…", "remove": "Ta bort", "done": "Klar", "groupName": "Gruppnamn", "companyWide": "Tillgänglig för hela företaget", "deleteGroup": "Radera grupp", "confirmDelete": "Klicka igen för att radera gruppen", "editGroup": "Redigera grupp", "nothing": "Ingen hittades"}, "errors": {"generic": "Något gick fel. Försök igen.", "already_active": "Uppgiften väntar redan på godkännande.", "access_denied": "Du har inte behörighet.", "unknown_user": "En av personerna kan inte läggas till: hen finns varken i projektet eller i ditt företag.", "unknown_group": "Gruppen finns inte längre.", "empty_stage": "Varje steg behöver minst en person.", "too_many_members": "För många personer i ett steg.", "too_many_groups": "Du har för många grupper.", "bad_name": "Ange ett gruppnamn.", "no_company": "Du tillhör inget företag.", "not_your_turn": "Ditt beslut väntas inte längre.", "not_active": "Godkännandet är redan avslutat.", "already_decided": "Du har redan beslutat.", "already_in_stage": "Personerna finns redan i steget.", "too_deep": "Det går inte att skicka vidare längre.", "not_rejected": "Bara ett avslaget godkännande kan skickas igen."}, "list": {"title": "Godkännanden", "pending": "Väntar på mig", "mine": "Startade av mig", "done": "Avslutade", "all": "Alla godkännanden", "withdrawn": "Återkallat", "emptyPending": "Inget väntar på ditt beslut.", "emptyMine": "Skicka en uppgift för godkännande via dess meny.", "emptyDone": "Inga avslutade godkännanden än."}, "groups": {"apply": "Använd grupp", "save": "Spara som grupp", "update": "Uppdatera grupp", "empty": "Inga sparade grupper ännu", "summary": "Steg: {{stages}} · personer: {{people}}"}, "assignments": {"title": "Uppdrag", "routeHint": "De som får uppgifter finns i flödet. Flytta dem mellan stegen om ordningen spelar roll.", "missing": "Beslutar inte i flödet: {{names}}. Deras uppdrag förblir utkast.", "send": "Skicka till utförarna", "sent": "Skickat", "returned": "Returnerat", "return": "Returnera", "returnTitle": "Returnera med kommentar", "returnPlaceholder": "Vad fungerar inte…", "after": "Efter: {{names}}", "accept": "Acceptera", "acceptTitle": "Lägg på din tavla", "project": "Projekt", "noProjects": "Du har inget projekt för uppgiften. Skapa ett först.", "accepted": "Accepterat"}},
  phases: { all: "Alla faser", none: "Ingen fas", allShort: "Alla", completed: "Slutförda", create: "Ny fas", name: "Namn", description: "Beskrivning", start: "Start", end: "Slut", badDates: "Starten får inte vara efter slutet", color: "Färg", delete: "Ta bort fas", deleteConfirm: "Ta bort? Uppgifterna finns kvar", saveError: "Kunde inte spara fasen", assign: "Ange fas", assignError: "Kunde inte ändra fasen", field: "Fas", edit: "Redigera", complete: "Slutför fas", reopen: "Öppna fasen igen", archive: "Arkivera", archived: "Arkiverad", done: "Slutförd", progress: "Förlopp", namePlaceholder: "Fasens namn", createFor: "Skapa fasen ”{{name}}”", ready: "Klar" },
  chatEmptyPrompt: "Starta en diskussion med ditt team",
  agentChatEmpty: "Arbeta med den här uppgiften tillsammans med {{name}}",
  agentDockTask: "Uppgift",
  agentDockProject: "Projekt",
  agentDockNoContext: "Ingen kontext",
  agentDockOpen: "Chatta med {{name}}",
  agentDockClose: "Stäng chatten",
  agentDockToTab: "Visa i en flik i uppgiften",
  agentDockFloat: "Öppna i flytande fönster",
  agentDockConnectMcp: "Anslut Branzy MCP",
  agentMcpChecking: "Kontrollerar Branzy MCP…",
  agentMcpOk: "Branzy MCP är anslutet",
  agentMcpMissing: "Branzy MCP är inte tillagt",
  agentMcpAuth: "Branzy MCP kräver inloggning",
  agentMcpFailed: "Branzy MCP svarar inte",
  agentMcpUnknown: "Det gick inte att kontrollera Branzy MCP",
  agentMcpStepsClaude: "Kör kommandot i terminalen, starta sedan claude, skriv /mcp och logga in i Branzy. Klicka sedan på Uppdatera.",
  agentMcpStepsCodex: "Kör kommandona i terminalen, logga in i Branzy i webbläsaren och klicka på Uppdatera.",
  agentMcpRefresh: "Uppdatera",
  agentMcpGuide: "Instruktioner för Branzy MCP",
  agentBridgeDownload: "Ladda ner Branzy",
  agentBridgeStepCli: "Kontrollera att Codex eller Claude Code är installerat på datorn.",
  agentBridgeStepInstall: "Installera Branzy-appen och öppna den.",
  agentBridgeStepRefresh: "Tryck på ”Uppdatera”.",
  agentDockConnect: "Anslut agent",
  agentDockNotConnected: "Inte ansluten",
  agentDockSettings: "Agentinställningar",
  agentDockBack: "Tillbaka",
  agentDockConnector: "Anslutning",
  agentDockConnectTitle: "Arbeta med en AI-agent i Branzy",
  agentDockConnectText: "Slå på Branzy Bridge, välj Claude Code eller Codex och anslut Branzy MCP.",
  agentAvatarTitle: "Avatar",
  agentAvatarHeading: "Välj en avatar för agenten",
  agentAvatarText: "Den sitter i vänsterkolumnen och öppnar det här fönstret.",
  agentAvatarRobot: "Robot",
  agentAvatarOwl: "Uggla",
  agentAvatarCube: "Kub",
  agentBridgeConnected: "Branzy Bridge är anslutet",
  agentGeneralChatEmpty: "Fråga {{name}} om ditt arbete",
  agentUserTools: "Mina Claude-verktyg",
  agentUserToolsDescription: "Dina skills, anslutningar och Chrome. Svaren använder mer av din gräns.",
  projectsPage: { title: "Projekt", loading: "Laddar projekt…", error: "Det gick inte att läsa in projekten.", retry: "Försök igen", empty: "Inga projekt ännu.", unnamed: "Namnlöst projekt", settings: "Projektinställningar", settingsFor: "Inställningar för {{name}}" },
  "globalSettings": {
    "settingsView": {
      "navigation": {
        "title": "Inställningar",
        "ariaNav": "Inställningsavsnitt",
        "tabs": {
          "profile": "Profil",
          "notifications": "Aviseringar",
          "feedback": "Feedback",
          "legal": "Juridisk information",
          "subscription": "Prenumeration"
        }
      },
      "actions": {
        "saveProfile": "Spara profil"
      },
      "errors": {
        "namePartsRequired": "Ange för- och efternamn",
        "aboutMeTooLong": "Beskrivningen får inte vara längre än 2000 tecken",
        "profileSaveFailed": "Det gick inte att spara profilen",
        "passwordChangeFailed": "Fel vid ändring av lösenordet",
        "passwordsNotMatch": "Lösenorden stämmer inte överens"
      },
      "notifications": {
        "passwordChanged": "Lösenordet har ändrats"
      },
      "logoutModal": {
        "title": "Logga ut?",
        "description": "Är du säker på att du vill logga ut? För att logga in igen måste du ange dina inloggningsuppgifter.",
        "cancel": "Avbryt",
        "confirm": "Ja, logga ut"
      }
    },
    "feedbackTab": {
      "header": {
        "title": "Feedback",
        "description": "Ställ en fråga eller berätta om ett problem direkt för vår support."
      },
      "support": {
        "name": "Branzy Support",
        "imageAlt": "Branzy-support",
        "writeButton": "Skriv"
      }
    },
    "profileView": {
      "appearance": {
        "title": "Utseende",
        "subtitle": "Välj tema: ljust, mörkt eller automatiskt (som systemet).",
        "system": {
          "aria": "Systemtema",
          "label": "Som systemet",
          "description": "Temat följer systeminställningarna"
        },
        "light": {
          "aria": "Ljust tema",
          "label": "Ljust",
          "description": "Vit bakgrund, mörk text"
        },
        "dark": {
          "aria": "Mörkt tema",
          "label": "Mörkt",
          "description": "Mörk bakgrund, ljus text"
        }
      },
      "language": {
        "title": "Gränssnittsspråk",
        "subtitle": "Välj vilket språk som ska användas i Branzy.",
        "option": {
          "ru": "Ryska",
          "en": "Engelska"
        }
      },
      "profile": {
        "firstNameLabel": "Förnamn",
        "firstNamePlaceholder": "Förnamn",
        "secondNameLabel": "Efternamn",
        "secondNamePlaceholder": "Efternamn",
        "editProfile": "Redigera profil",
        "saveProfile": "Spara profil",
        "aboutMePlaceholder": "Berätta lite om dig själv",
        "emailChange": {
          "save": "Spara e-post",
          "edit": "Redigera e-post"
        },
        "emailVerification": {
          "verified": "Bekräftad",
          "sentLabel": "E-post skickad",
          "action": "Bekräfta",
          "loading": "Läser in…",
          "sent": "E-post med koden skickad",
          "error": "Det gick inte att skicka e-posten med koden",
          "codeDescription": "Ange den sexsiffriga koden som skickades till {{email}}.",
          "invalidCode": "Felaktig kod",
          "cancel": "Avbryt"
        }
      },
      "password": {
        "title": "Ändra lösenord",
        "description": "Ange ett starkt lösenord för att skydda ditt konto.",
        "newPasswordLabel": "Nytt lösenord",
        "repeatPasswordLabel": "Upprepa lösenordet",
        "submitButton": "Ändra lösenord"
      },
      "account": {
        "title": "Konto",
        "description": "Hantering och radering av kontot.",
        "configure": "Konfigurera"
      },
      "logout": {
        "title": "Logga ut",
        "action": "Logga ut"
      }
    },
    "userImage": {
      "accessibility": {
        "avatar": "Användarens avatar",
        "preview": "Förhandsvisning"
      },
      "actions": {
        "change": "Byt bild",
        "save": "Spara"
      },
      "modal": {
        "title": "Välj bild",
        "noImage": "Ingen bild vald",
        "selectButton": "Välj bild"
      },
      "notifications": {
        "uploaded": "Profilbilden har uppdaterats"
      }
    },
    "legalTab": {
      "header": {
        "title": "Juridisk information",
        "subtitle": "Dokumenten öppnas i en ny flik på branzy.app."
      },
      "documents": {
        "privacy": {
          "title": "Integritetspolicy",
          "description": "Hur vi samlar in, använder och skyddar dina personuppgifter."
        },
        "terms": {
          "title": "Användarvillkor",
          "description": "Regler för användning av Branzy-plattformen."
        },
        "cookies": {
          "title": "Cookiepolicy",
          "description": "Vilka cookies vi använder och varför."
        }
      },
      "analytics": {
        "title": "Analyscookies",
        "description": "De hjälper oss att förbättra Branzy utifrån användningsstatistik (Yandex Metrica, Google Analytics). Du kan stänga av dem när som helst."
      }
    },
    "notificationsTab": {
      "header": {
        "title": "Aviseringsinställningar",
        "subtitle": "Välj vilka kanaler du vill få aviseringar via."
      },
      "errors": {
        "load": "Det gick inte att läsa in aviseringsinställningarna"
      },
      "work": {
        "title": "Arbetsaviseringar",
        "subtitle": "Uppgifter och möten.",
        "mail": {
          "label": "Få arbetsaviseringar via e-post",
          "description": "E-post om uppgifter kommer till din inkorg och öppnar rätt sida när du klickar."
        }
      },
      "private": {
        "title": "Personliga aviseringar",
        "subtitle": "Privata meddelanden och grupper.",
        "mail": {
          "label": "Få personliga aviseringar via e-post",
          "description": "E-post om privata meddelanden och grupper kommer till din inkorg och öppnar rätt sida när du klickar."
        }
      },
      "sound": {
        "title": "Ljud",
        "subtitle": "Ljudsignaler när meddelanden skickas och tas emot i den här webbläsaren.",
        "label": "Ljudaviseringar",
        "description": "Spela upp ett ljud vid nya meddelanden."
      }
    },
    "profileActiveIntegrations": {
      "header": {
        "title": "Integrationer",
        "subtitle": "Ditt kontos personliga kopplingar till externa tjänster."
      },
      "states": {
        "loading": "Läser in…",
        "empty": "Det finns inga aktiva personliga integrationer ännu.",
        "active": "Aktiv"
      },
      "actions": {
        "add": "Anslut fler under Tillägg",
        "disconnect": "Koppla från"
      },
      "notifications": {
        "disconnected": "Integrationen har kopplats från"
      },
      "errors": {
        "disconnect": "Det gick inte att koppla från integrationen"
      }
    },
    "licenseTabView": {
      "header": {
        "title": "Hantera prenumerationer",
        "subtitle": "Välj en personlig plan eller teamplan och hantera dina köpta licenser."
      },
      "tabs": {
        "my": "Min prenumeration",
        "team": "Teamlicenser"
      }
    },
    "subscriptionPurchasePage": {
      "navigation": {
        "back": "Tillbaka"
      }
    },
    "companyPage": {
      "actions": {
        "back": "Till prenumerationen"
      },
      "states": {
        "loading": "Läser in företaget…",
        "error": "Företaget är inte tillgängligt"
      },
      "name": {
        "title": "Namn",
        "description": "Så visas företaget i prenumerationen.",
        "label": "Företagets namn",
        "save": "Spara"
      },
      "admins": {
        "title": "Ansvariga för prenumerationen",
        "hint": "De lägger till och tar bort personer i prenumerationen och utser andra ansvariga. Minst en måste finnas kvar.",
        "grant": "Utse",
        "revoke": "Ta bort"
      },
      "tokens": {
        "title": "Token",
        "hint": "Token gör att företagets HR-system automatiskt kan skapa och spärra de anställdas konton.",
        "add": "Lägg till",
        "empty": "Inga token ännu",
        "issued": "Skapad",
        "lastUsed": "Använd",
        "neverUsed": "ännu inte använd",
        "reissue": "Utfärda på nytt",
        "revoke": "Återkalla",
        "types": {
          "scim": "SCIM-token"
        }
      },
      "reveal": {
        "title": "SCIM-token skapad",
        "close": "Klar",
        "warning": "Token visas bara en gång. Kopiera den nu och klistra in den i inställningarna för Entra ID eller Okta.",
        "url": "SCIM Base URL",
        "token": "Secret Token"
      },
      "confirm": {
        "cancel": "Avbryt",
        "reissueTitle": "Utfärda token på nytt?",
        "revokeTitle": "Återkalla token?",
        "reissueText": "Den tidigare token slutar fungera direkt. Den nya måste klistras in i HR-systemet.",
        "revokeText": "HR-systemet kan inte skapa eller spärra konton förrän du skapar en ny token."
      },
      "notifications": {
        "renamed": "Namnet har sparats",
        "tokenRevoked": "Token återkallad"
      },
      "errors": {
        "rename": "Det gick inte att spara namnet",
        "admin": "Det gick inte att ändra de ansvariga",
        "tokenCreate": "Det gick inte att skapa token",
        "tokenRevoke": "Det gick inte att återkalla token"
      }
    },
    "subscriptionCompanyPage": {
      "header": {
        "title": "Vad heter ditt företag?",
        "hint": "Prenumerationen tecknas på företaget så att du kan hantera den tillsammans med teamet."
      },
      "fields": {
        "companyNamePlaceholder": "Företagets namn"
      },
      "summary": {
        "plan": "Pro för {{count}} användare",
        "periodYear": "per år",
        "periodMonth": "per månad"
      },
      "states": {
        "loading": "Läser in planen…",
        "planMissing": "Planen hittades inte. Välj den igen."
      },
      "actions": {
        "toPlans": "Till planerna",
        "continue": "Gå till betalning"
      }
    },
    "licensePurchase": {
      "notifications": {
        "success": "Licensen har aktiverats"
      },
      "errors": {
        "unavailable": "Betalning är inte tillgänglig just nu. Försök igen senare.",
        "purchase": "Det gick inte att aktivera licensen"
      }
    },
    "myLicenseTab": {
      "company": {
        "label": "Företag",
        "manage": "Företagsinställningar"
      },
      "header": {
        "title": "Prenumeration",
        "subtitle": "Licenser, medlemmar och förnyelse"
      },
      "states": {
        "loading": "Läser in dina prenumerationer…",
        "loadingMembers": "Läser in medlemmar…",
        "empty": "Du har ingen aktiv prenumeration ännu."
      },
      "license": {
        "team": "Pro",
        "teamPlan": "Pro-abonnemang",
        "seatSummary": "Platser",
        "totalSlots": "Totalt antal platser",
        "seatsInUse": "Använda platser: {{count}}",
        "personal": "Personal Pro",
        "billingYear": "årlig",
        "billingMonth": "månatlig",
        "pricePerYear": "/ år",
        "pricePerMonth": "/ mån",
        "seats": "{{count}} platser",
        "periodEnds": "Betald till: {{date}}",
        "paidThrough": "Betald till",
        "availableSlots": "Lediga platser",
        "occupiedSeats": "{{used}}/{{total}} platser"
      },
      "status": {
        "pending": "Väntar på betalning",
        "active": "Aktiv",
        "pastDue": "Betalning krävs",
        "cancelAtPeriodEnd": "Förnyelse avstängd",
        "expired": "Utgången",
        "canceled": "Avbruten"
      },
      "actions": {
        "updating": "Uppdaterar…",
        "resumeRenewal": "Aktivera automatisk förnyelse",
        "cancelRenewal": "Avsluta prenumerationen",
        "cancelHint": "Åtkomsten behålls till slutet av den betalda perioden",
        "buyLicense": "Köp licens",
        "buyAnotherPackage": "Köp ett annat paket",
        "paymentHistory": "Betalningshistorik",
        "modifySubscription": "Ändra prenumeration",
        "choosePlan": "Välj licens",
        "addMember": "Lägg till medlem",
        "add": "Lägg till",
        "removeMember": "Ta bort från prenumerationen",
        "closePicker": "Stäng"
      },
      "notifications": {
        "renewalResumed": "Automatisk förnyelse aktiverad",
        "renewalCanceled": "Automatisk förnyelse avstängd",
        "subscriptionModified": "Prenumerationen har ändrats",
        "memberAdded": "Medlem tillagd i prenumerationen",
        "memberRemoved": "Medlem borttagen från prenumerationen"
      },
      "errors": {
        "renewal": "Det gick inte att ändra den automatiska förnyelsen",
        "memberAdd": "Det gick inte att lägga till medlemmen",
        "memberRemove": "Det gick inte att ta bort medlemmen",
        "seatsLoad": "Det gick inte att läsa in platserna. Försök igen",
        "modifySubscription": "Det gick inte att ändra prenumerationen",
        "previewSubscription": "Det gick inte att beräkna kostnaden"
      },
      "members": {
        "title": "Prenumerationens medlemmar",
        "description": "Du hanterar platserna i den här licensen",
        "owner": "Licensinnehavare",
        "assigned": "Den här licensen har tilldelats dig av innehavaren.",
        "pickerTitle": "Sök efter en person att lägga till"
      },
      "cancelModal": {
        "title": "Avsluta prenumerationen?",
        "description": "Den automatiska förnyelsen stängs av. Medlemmarna behåller åtkomsten till slutet av den betalda perioden.",
        "cancel": "Avsluta inte",
        "confirm": "Avsluta prenumerationen",
        "confirming": "Avslutar…"
      },
      "memberRemoveModal": {
        "title": "Ta bort medlemmen?",
        "description": "{{name}} förlorar åtkomsten till prenumerationen.",
        "cancel": "Avbryt",
        "confirm": "Ta bort från prenumerationen",
        "removing": "Tar bort…"
      },
      "paymentHistory": {
        "title": "Betalningshistorik",
        "close": "Stäng",
        "loading": "Läser in betalningar…",
        "empty": "Inga betalningar ännu",
        "error": "Det gick inte att läsa in betalningshistoriken",
        "status": {
          "succeeded": "Lyckad",
          "failed": "Misslyckad"
        }
      },
      "modifyModal": {
        "title": "Ändra prenumeration",
        "description": "Välj storlek på Pro. Betalningsperioden förblir densamma.",
        "cancel": "Avbryt",
        "confirm": "Tillämpa ändringar",
        "saving": "Sparar…",
        "loading": "Läser in paket…",
        "calculating": "Beräknar kostnaden…",
        "loadError": "Det gick inte att läsa in paketen",
        "package": "Paket",
        "assignedSeats": "Upptagna platser just nu: {{count}}",
        "currentPeriod": "Tillägg för den aktuella perioden",
        "nextPeriod": "Betalning från nästa period",
        "remainingDays": "Proportionellt mot de återstående {{count}} dagarna",
        "fullPrice": "Totalkostnad för det valda paketet",
        "shrinkBlocked": "Det går inte att minska paketet förrän platserna som användare upptar har frigjorts."
      }
    },
    "subscriptionModification": {
      "title": "Ändra Pro",
      "subtitle": "Ändra antalet platser och se kostnaden i förväg.",
      "billing": {
        "year": "årlig",
        "month": "månatlig"
      },
      "actions": {
        "back": "Till prenumerationen",
        "save": "Tillämpa ändringar",
        "saving": "Sparar…"
      },
      "states": {
        "loading": "Läser in prenumerationen…",
        "calculating": "Beräknar kostnaden…"
      },
      "errors": {
        "load": "Det gick inte att läsa in prenumerationen",
        "preview": "Det gick inte att beräkna kostnaden",
        "save": "Det gick inte att ändra prenumerationen"
      },
      "notifications": {
        "saved": "Prenumerationen har ändrats"
      },
      "package": {
        "label": "Nytt paket",
        "occupied": "Upptagna platser: {{count}}",
        "shrinkBlocked": "Frigör platserna som användare upptar innan du minskar."
      },
      "prices": {
        "current": "Tillägg för den aktuella perioden",
        "next": "Betalning från nästa period",
        "discount": "Rabattens storlek",
        "discountAmount": "Rabatt {{amount}}",
        "remaining": "Proportionellt mot de återstående {{count}} dagarna",
        "full": "Totalkostnad för det valda paketet",
        "discountPercent": "{{count}} % rabatt på nästa period",
        "noDiscount": "Ingen rabatt gäller för det valda paketet"
      }
    },
    "subscriptionPayments": {
      "title": "Betalningshistorik",
      "subtitle": "Lyckade och misslyckade åtgärder för den här prenumerationen.",
      "actions": {
        "back": "Till prenumerationen"
      },
      "states": {
        "loading": "Läser in betalningar…",
        "error": "Det gick inte att läsa in betalningshistoriken",
        "empty": "Inga betalningar ännu"
      },
      "status": {
        "succeeded": "Lyckad",
        "failed": "Misslyckad"
      }
    },
    "deleteAccountPage": {
      "navigation": {
        "back": "Tillbaka till profilen"
      },
      "header": {
        "title": "Radera kontot",
        "warning": "Att radera kontot går inte att ångra. Du förlorar åtkomsten på alla enheter. En ny registrering återställer inte dina data."
      },
      "states": {
        "loading": "Kontrollerar kopplade data…"
      },
      "actions": {
        "retry": "Försök igen",
        "sendCode": "Skicka kod",
        "resend": "Skicka koden igen",
        "sending": "Skickar…",
        "submit": "Radera konto",
        "deleting": "Tar bort…"
      },
      "data": {
        "removed": "Vad som raderas",
        "personalData": "Personliga profildata, avatar, inloggningsmetoder, push-prenumerationer och personliga integrationer.",
        "summary": "Projekt utan andra medlemmar: {{projects}}. Uppgifter: {{tasks}}. Deras meddelanden och bilagor raderas också.",
        "retained": "Vad som behålls",
        "sharedData": "Projekt med andra medlemmar, deras uppgifter och filer påverkas inte. Fristående chattar, meddelanden och möten behålls. I historiken visas du som borttagen användare. Ägandet av delade projekt överförs inte automatiskt."
      },
      "confirmation": {
        "password": "Nuvarande lösenord",
        "emailHint": "Bekräfta raderingen med koden som skickats till kontots verifierade e-postadress.",
        "codeSent": "Koden har skickats. Den gäller i 10 minuter.",
        "code": "Kod från e-postmeddelandet",
        "verifyEmail": "Bekräfta först e-postadressen i profilen eller ange ett lösenord. Kom sedan tillbaka till den här sidan.",
        "confirmation": "Skriv DELETE för att bekräfta raderingen"
      },
      "errors": {
        "loadFailed": "Det gick inte att hämta datalistan. Försök igen.",
        "rateLimited": "För många försök. Försök igen senare.",
        "codeFailed": "Det gick inte att skicka koden. Kontrollera e-postbekräftelsen och försök igen.",
        "previewChanged": "Datan har ändrats. Kontrollera den uppdaterade listan och bekräfta raderingen igen.",
        "invalidConfirmation": "Fel lösenord eller kod, eller så har koden gått ut.",
        "deleteFailed": "Det gick inte att bekräfta raderingen. Kontrollera anslutningen och försök igen."
      }
    }
  },
  "auth": {
    desktop: {
      title: "Logga in på Branzy",
      subtitle: "Vi öppnar din webbläsare för inloggning. Sedan kommer du tillbaka hit.",
      button: "Logga in via webbläsaren",
      waiting: "Väntar på inloggning i webbläsaren…",
      failed: "Det gick inte att logga in. Försök igen.",
    },
    desktopApprove: {
      title: "Logga in i Branzy-appen",
      as: "Tillåt att appen får åtkomst till ditt konto",
      allow: "Tillåt",
      deny: "Avbryt",
      done: "Klart. Du kan gå tillbaka till appen.",
      invalid: "Inloggningslänken är ogiltig eller har gått ut. Starta inloggningen från appen igen.",
    },
    "emailCode": {
      "fields": {
        "code": "Bekräftelsekod för e-post",
        "digit": "Siffra {{count}}"
      },
      "actions": {
        "resend": "Skicka koden igen",
        "resendIn": "Skicka igen om {{seconds}} s"
      },
      "states": {
        "resending": "Skickar…"
      }
    },
    "authMethodsScreen": {
      "actions": {
        "submit": "Logga in",
        "emailConfirm": "Glömt lösenordet?",
        "signUp": "Gratis registrering",
        "or": "eller"
      },
      "fields": {
        "email": "E-post",
        "emailPlaceholder": "du@exempel.se",
        "password": "Lösenord",
        "passwordPlaceholder": "Ange lösenord"
      },
      "states": {
        "loading": "Läser in…"
      },
      "accessibility": {
        "googleLogin": "Logga in med Google"
      },
      "account": {
        "noAccount": "Har du inget konto ännu?"
      },
      "header": {
        "title": "Förvandla kommunikation till resultat",
        "description": "Projekt, uppgifter och möten – allt på ett ställe."
      }
    },
    "termsAgreement": {
      "title": "Välkommen till Branzy",
      "description": "Läs de juridiska dokumenten och godkänn dem innan du börjar.",
      "accept": "Godkänn och fortsätt",
      "prefix": "Genom att fortsätta godkänner jag ",
      "terms": "Användarvillkor",
      "connector": " och ",
      "privacy": "Integritetspolicy"
    },
    "emailConfirmLoginScreen": {
      "actions": {
        "back": "Tillbaka",
        "submit": "Skicka kod"
      },
      "fields": {
        "email": "E-post",
        "emailPlaceholder": "Ange din e-postadress"
      },
      "header": {
        "title": "Inloggning med e-postbekräftelse",
        "description": "Vi skickar en kod så att du kan logga in utan lösenord.",
        "codeDescription": "Ange den sexsiffriga koden som skickades till {{email}}."
      },
      "notifications": {
        "invalidEmail": "Ange en giltig e-postadress",
        "invalidCode": "Felaktig kod",
        "restoreError": "Det gick inte att skicka e-posten. Försök igen senare",
        "accountNotFound": "Inget konto hittades med den här e-postadressen"
      }
    },
    "googleNameScreen": {
      "actions": {
        "back": "Tillbaka",
        "submit": "Registrera dig"
      },
      "fields": {
        "firstName": "Förnamn",
        "firstNamePlaceholder": "Ange ditt förnamn",
        "secondName": "Efternamn",
        "secondNamePlaceholder": "Ange ditt efternamn"
      },
      "header": {
        "title": "Vad heter du?",
        "description": "Ange för- och efternamn så att andra användare vet vem de pratar med.",
        "descriptionWithEmail": "Kontot {{email}} finns inte ännu. Ange för- och efternamn för att slutföra registreringen."
      },
      "errors": {
        "namePartsRequired": "Ange för- och efternamn",
        "nameTooLong": "För- och efternamn får inte vara längre än 50 tecken vardera"
      },
      "states": {
        "submitting": "Registrerar…"
      }
    },
    "signUpScreen": {
      "actions": {
        "back": "Tillbaka",
        "backToLogin": "Tillbaka till inloggningen",
        "continue": "Fortsätt",
        "submit": "Registrera dig",
        "next": "Nästa",
        "choosePhoto": "Välj foto",
        "skip": "Hoppa över"
      },
      "notifications": {
        "codeSent": "Vi har skickat en sexsiffrig kod till din e-post"
      },
      "fields": {
        "email": "E-post",
        "emailPlaceholder": "du@exempel.se",
        "password": "Lösenord",
        "passwordPlaceholder": "Skapa ett lösenord",
        "passwordRepeat": "Upprepa lösenordet",
        "passwordRepeatPlaceholder": "Upprepa lösenordet",
        "firstName": "Förnamn",
        "firstNamePlaceholder": "Ange ditt förnamn",
        "secondName": "Efternamn",
        "secondNamePlaceholder": "Ange ditt efternamn"
      },
      "header": {
        "title": "Snabb registrering",
        "codeDescription": "Ange den sexsiffriga koden som skickades till {{email}}.",
        "description": "Skapa ett Branzy-konto med din e-post och kom direkt igång med uppgifter och tavlor.",
        "passwordDescription": "Skapa ett lösenord för ditt konto.",
        "nameDescription": "Ange för- och efternamn så att andra användare vet vem de pratar med.",
        "avatarTitle": "Lägg till en profilbild",
        "avatarDescription": "Då är det lättare för kollegorna att känna igen dig. Du kan alltid byta bild senare."
      },
      "success": {
        "title": "Tack för att du registrerade dig hos Branzy!",
        "description": "Utforska uppgifter och möten för att komma igång snabbare och upptäcka appens alla möjligheter."
      },
      "captcha": {
        "hint": "Bekräfta att du inte är en robot.",
        "sitekeyMissing": "reCAPTCHA är inte konfigurerat."
      },
      "errors": {
        "invalidEmail": "Ange en giltig e-postadress",
        "nameRequired": "Ange ditt förnamn",
        "namePartsRequired": "Ange för- och efternamn",
        "nameTooLong": "För- och efternamn får inte vara längre än 50 tecken vardera",
        "passwordTooShort": "Lösenordet måste vara minst 6 tecken",
        "passwordsMismatch": "De angivna lösenorden skiljer sig åt",
        "requestFailed": "Fel vid registreringen",
        "avatarUploadFailed": "Det gick inte att ladda upp fotot",
        "termsRequired": "Godkänn användarvillkoren för att fortsätta"
      },
      "states": {
        "submitting": "Registrerar…"
      }
    },
    "logoutScreen": {
      "states": {
        "inProgress": "…Loggar ut från Branzy"
      }
    },
    "loginView": {
      "notifications": {
        "authorized": "Du är inloggad",
        "profileLoadFailed": "Det gick inte att läsa in profilen efter inloggningen",
        "invalidCredentials": "Fel e-postadress eller lösenord",
        "serverUnavailable": "Servern är inte tillgänglig. Försök igen senare.",
        "termsRequired": "Godkänn användarvillkoren för att fortsätta"
      },
      "accessibility": {
        "logo": "Branzy"
      }
    },
    "authLanguageSwitcher": {
      "accessibility": {
        "label": "Gränssnittsspråk"
      }
    }
  },
  "messenger": {
    "settings": {"privateChat": {"actions": {"share": "Dela"}}, "shareContact": {"title": "Dela kontakt", "send": "Skicka", "success": "Kontakten skickades", "error": "Det gick inte att skicka kontakten. Tryck på ”Skicka” för att försöka igen."}},
    "soundBar": {
      "actions": {
        "cancel": "Avbryt inspelningen",
        "stopAndSend": "Stoppa och skicka inspelningen"
      },
      "states": {
        "sending": "Skickar…",
        "starting": "Startar…",
        "sendingVoice": "Skickar röstmeddelande",
        "loading": "Läser in…"
      }
    },
    "slashCommandPopover": {
      "header": {
        "title": "Kommandon"
      },
      "actions": {
        "settings": "Inställningar"
      },
      "commands": {
        "task": {
          "label": "Uppgift",
          "description": "Skapa och tilldela en uppgift"
        },
        "meeting": {
          "label": "Möte",
          "description": "Schemalägg ett möte"
        },
        "call": {
          "label": "Samtal",
          "description": "Starta ett video- eller ljudsamtal i den här chatten"
        },
        "gdrive": {
          "label": "Google Drive",
          "description": "Ladda upp en fil till Google Drive och dela den"
        },
        "yadisk": {
          "label": "Yandex Disk",
          "description": "Ladda upp en fil till Yandex Disk och dela den"
        },
        "dropbox": {
          "label": "Dropbox",
          "description": "Ladda upp en fil till Dropbox och dela den"
        },
        "find": {
          "label": "Hitta uppgift",
          "description": "Hitta en uppgift på tavlan och publicera den i kanalen"
        }
      }
    },
    "inviteToast": {
      "header": {
        "title": "Inbjudan till ett projekt"
      },
      "states": {
        "invitedBy": "Inbjuden av {{name}}",
        "acceptError": "Det gick inte att acceptera inbjudan",
        "declineError": "Det gick inte att avböja inbjudan"
      },
      "actions": {
        "dismiss": "Dölj inbjudan",
        "decline": "Avböj",
        "accept": "Acceptera"
      }
    },
    "chatComposer": {
      "actions": {
        "commands": "Kommandon",
        "emoji": "Emojis",
        "stickers": "Klistermärken",
        "attachFile": "Bifoga fil",
        "voiceRecording": "Ljudinspelning"
      }
    },
    "widgets": {
      "callCard": {
        "header": {
          "call": "Samtal",
          "callNow": "Samtal · nu",
          "videoCall": "Videosamtal"
        },
        "states": {
          "expired": "Samtalet har gått ut",
          "ended": "Samtalet har avslutats",
          "active": "Samtal pågår · {{participants}}",
          "empty": "Samtalet har startat – ingen är i rummet",
          "public": "Öppet för externa"
        },
        "participants": {
          "one": "{{count}} deltagare",
          "few": "{{count}} deltagare",
          "many": "{{count}} deltagare"
        },
        "duration": {
          "hours": "{{hours}} tim {{minutes}} min",
          "minutes": "{{count}} min",
          "seconds": "{{count}} s"
        },
        "actions": {
          "unavailable": "Samtalet är inte tillgängligt",
          "return": "Tillbaka till samtalet",
          "join": "Gå med"
        }
      },
      "meetingCard": {
        "header": {
          "title": "Möte"
        },
        "actions": {
          "open": "Öppna →"
        }
      },
      "meetingWidget": {
        "currentUser": "Jag",
        "header": {
          "title": "Möte"
        },
        "fields": {
          "titlePlaceholder": "Mötets ämne",
          "dateTime": "Mötets datum och tid",
          "call": "Samtal",
          "description": "Beskrivning",
          "descriptionPlaceholder": "Beskrivning"
        },
        "durations": {
          "fifteenMinutes": "15 min",
          "thirtyMinutes": "30 min",
          "oneHour": "1 timme",
          "twoHours": "2 timmar"
        },
        "conference": {
          "branzy": "Branzy-konferens",
          "external": "Extern videokonferens"
        },
        "participants": {
          "one": "{{count}} deltagare",
          "many": "{{count}} deltagare"
        },
        "actions": {
          "close": "Stäng",
          "join": "Anslut",
          "openLink": "Öppna länk",
          "removeConference": "Ta bort konferensen",
          "cancel": "Avbryt",
          "create": "Skapa möte",
          "save": "Spara"
        },
        "states": {
          "createError": "Det gick inte att skapa mötet",
          "creating": "Skapar…"
        },
        "modal": {
          "startTitle": "Mötets start"
        }
      },
      "findTaskWidget": {
        "header": {
          "title": "Hitta uppgift"
        },
        "fields": {
          "searchPlaceholder": "Ange uppgiftens namn"
        },
        "actions": {
          "close": "Stäng",
          "cancel": "Avbryt",
          "publish": "Publicera i kanalen"
        }
      },
      "htmlCard": {
        "header": {
          "title": "E-post"
        },
        "actions": {
          "openInGmail": "Öppna i Gmail",
          "expand": "Visa mer",
          "collapse": "Visa mindre"
        },
        "states": {
          "truncated": "E-postmeddelandet visas inte i sin helhet"
        }
      },
      "contactCard": {
        "header": {
          "title": "Kontakt"
        },
        "actions": {
          "openProfile": "Öppna profil"
        }
      },
      "taskCard": {
        "header": {
          "title": "Uppgift"
        },
        "fields": {
          "assignee": "Ansvarig",
          "dueDate": "Deadline",
          "priority": "Prioritet"
        },
        "priority": {
          "low": "Standard",
          "medium": "Medel",
          "high": "Hög",
          "critical": "Kritisk"
        },
        "actions": {
          "open": "Öppna →"
        }
      },
      "taskWidget": {
        "header": {
          "title": "Uppgift"
        },
        "fields": {
          "titlePlaceholder": "Uppgiftens namn",
          "project": "Projekt",
          "column": "Kolumn",
          "participants": "Deltagare"
        },
        "states": {
          "noProject": "Inte vald",
          "firstColumn": "Första statusen",
          "failedAllSubscribers": "Det gick inte att lägga till deltagare i uppgiften",
          "failedSubscribers": "Det gick inte att lägga till deltagare: {{count}}"
        },
        "actions": {
          "close": "Stäng",
          "addParticipant": "Lägg till medlem",
          "cancel": "Avbryt",
          "create": "Skapa uppgift"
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
      "label": "Mötets färg",
      "default": "Standard",
      "colors": {
        "red": "Solnedgång",
        "orange": "Glöd",
        "amber": "Sand",
        "green": "Äng",
        "teal": "Lagun",
        "blue": "Himmel",
        "violet": "Skymning",
        "pink": "Ros"
      }
    },
    "meetingView": {
      "accessibility": {
        "close": "Stäng mötet",
        "save": "Spara ändringar",
        "saveTitle": "Spara titel",
        "settings": "Mötesinställningar"
      },
      "fields": {
        "titlePlaceholder": "Mötets ämne",
        "description": "Beskrivning",
        "descriptionEmpty": "Ingen beskrivning ännu – klicka för att lägga till",
        "members": "Deltagare",
        "durationChange": "klicka för att redigera"
      },
      "rsvp": {
        "title": "Ditt svar",
        "accept": "Jag kommer",
        "decline": "Jag kan inte"
      },
      "tabs": {
        "join": "Anslutning",
        "participants": "Deltagare",
        "summary": "Sammanfattning",
        "transcript": "Transkription",
        "description": "Beskrivning"
      },
      "organizer": "Arrangör",
      "status": {
        "accepted": "Kommer",
        "declined": "Kan inte",
        "pending": "Inte svarat"
      },
      "emptyMembers": "Inga deltagare",
      "actions": {
        "save": "Spara",
        "cancelMeeting": "Avboka mötet",
        "copy": "Kopiera länk",
        "delete": "Ta bort videokonferensen"
      },
      "cancel": {
        "confirm": "Avboka mötet? Det här går inte att ångra."
      },
      "unsavedChanges": {
        "confirm": "Spara ändringarna i mötet?"
      },
      "modal": {
        "dateTime": "Mötets datum och tid",
        "duration": "Längd"
      },
      "durations": {
        "minutes": "{{count}} min",
        "hour": "{{count}} tim",
        "hoursMinutes": "{{hours}} tim {{minutes}} min"
      },
      "errors": {
        "load": "Det gick inte att läsa in mötet",
        "save": "Det gick inte att spara ändringarna",
        "delete": "Det gick inte att ta bort mötet",
        "respond": "Det gick inte att skicka svaret",
        "externalAccess": "Det gick inte att öppna åtkomst för externa deltagare"
      },
      "sendToChat": {
        "menuItem": "Skicka till chatten",
        "title": "Skicka mötet till chatten"
      },
      "recurrence": {
        "menu": {
          "item": "Upprepning"
        },
        "errors": {
          "createFailed": "Det gick inte att skapa de återkommande mötena"
        }
      }
    },
    "proposals": {
      "title": "Förslag",
      "decisions": "Beslut",
      "preparing": "Mötets sammanfattning förbereds…",
      "failed": "Det gick inte att analysera transkriptionen.",
      "empty": "Inga förslag för det här mötet.",
      "createdIn": "Skapad i",
      "project": "Projekt:",
      "changeProject": "Ändra",
      "agreed": "Överenskommet att göra",
      "directives": "Uppdrag utan bekräftelse",
      "directivesHint": "Ingen bekräftade dem i samtalet. Kontrollera att de är dina.",
      "noteTasks": "Uppgifter",
      "noteTasksHint": "Skapade i Mina uppgifter",
      "calls": "Samtal",
      "creating": "Skapar…",
      "acceptAll": "Godkänn alla ({{count}})",
      "accept": "Acceptera",
      "okAlreadyCreated": "Ok, redan skapat",
      "dismiss": "Avfärda",
      "restore": "Återställ",
      "created": "Skapad",
      "create": "Skapa",
      "chooseProject": "Välj ett projekt",
      "onlyForYou": "bara för dig",
      "dueDate": "till {{date}}",
      "assignee": "ansvarig: {{names}}",
      "kind": {
        "task": "Uppgift",
        "meeting": "Möte",
        "reminder": "Påminnelse"
      },
      "errors": {
        "action": "Det gick inte att utföra åtgärden"
      }
    },
    "meetingConferenceSection": {
      "ended": "Mötet har avslutats",
      "title": "Videokonferens",
      "join": "Anslut",
      "openLink": "Gå med i samtalet",
      "add": "Lägg till",
      "copy": "Kopiera länk",
      "delete": "Ta bort videokonferensen",
      "saveError": "Det gick inte att spara länken"
    },
    "callRecording": {
      "rowReady": "{{duration}} · transkription klar",
      "rowReadyMany": "Inspelningar: {{count}} · {{duration}} · transkription klar",
      "rowProcessing": "Bearbetar…",
      "rowFailed": "Det gick inte att bearbeta inspelningen",
      "button": "Samtalsinspelning",
      "processing": "Samtalsinspelning · bearbetas",
      "failed": "Samtalsinspelning · bearbetningsfel",
      "endedNoRecording": "Samtalet har avslutats, ingen inspelning",
      "title": "Samtalsinspelning",
      "close": "Stäng",
      "loading": "Läser in inspelningen…",
      "noAccess": "Ingen åtkomst till inspelningen av det här samtalet",
      "notReady": "Inspelningen bearbetas fortfarande",
      "loadError": "Det gick inte att läsa in inspelningen",
      "audioMissing": "Inspelningens ljud är inte tillgängligt",
      "part": "Inspelning {{n}}",
      "participants": "Deltagare",
      "transcript": "Transkription",
      "empty": "Inget tal kändes igen i inspelningen",
      "follow": "Till aktuell replik",
      "play": "Spela upp",
      "pause": "Paus",
      "guest": "gäst",
      "speed": "Hastighet"
    },
    "conferenceMenuButton": {
      "addTitle": "Lägg till videokonferens",
      "conference": "Konferens",
      "defaultTopic": "Möte i Branzy"
    },
    "callAccessToggle": {
      "publicLabel": "Öppna åtkomst för externa användare",
      "externalParticipants": "Tillåt externa deltagare",
      "externalDescription": "Alla med länken går med i samtalet utan Branzy-konto och markeras som gäster.",
      "publicInfo": "Öppet för externa deltagare",
      "changeError": "Det gick inte att ändra åtkomsten till samtalet"
    },
    "copyIconButton": {
      "copy": "Kopiera",
      "copied": "Kopierat"
    },
    "meetingParticipantsTable": {
      "currentUser": "Jag",
      "defaultMeeting": "Möte",
      "fields": {
        "members": "Deltagare"
      },
      "schedule": {
        "current": "Pågående möte",
        "new": "Nytt möte",
        "unavailable": "Schemat är inte tillgängligt"
      },
      "accessibility": {
        "removeMember": "Ta bort deltagare",
        "removeEmail": "Ta bort {{email}}"
      },
      "actions": {
        "addMember": "Lägg till medlem"
      },
      "remove": {
        "title": "Ta bort medlemmen?",
        "confirm": "Bekräfta"
      }
    },
    "durations": {
      "fifteen": "15 min",
      "thirty": "30 min",
      "oneHour": "1 timme",
      "twoHours": "2 timmar",
      "threeHours": "3 timmar",
      "oneDay": "1 dag"
    },
    "meetingRecurrenceModal": {
      "header": {
        "title": "Upprepning"
      },
      "actions": {
        "create": "Skapa",
        "saving": "Skapar…"
      },
      "period": {
        "label": "Förläng med",
        "value": "{{count}} mån",
        "accessibility": "Upprepningsperiod i månader"
      },
      "frequency": {
        "label": "Varje",
        "week": "vecka",
        "twoWeeks": "2 veckor",
        "month": "månad"
      }
    },
    "meetingDeleteModal": {
      "header": {
        "title": "Avboka mötet?"
      },
      "description": "Det här går inte att ångra.",
      "actions": {
        "confirm": "Avboka mötet",
        "deleting": "Avbokar…"
      },
      "series": {
        "following": "Ta bort alla efterföljande möten"
      }
    }
  },
  "project": {
    socket: { status: { noConnection: "Väntar på anslutning", serverNotResponding: "Servern svarar inte", emitError: "Det gick inte att skicka. Försök igen.", reauthRequired: "Sessionen har gått ut. Logga in igen." } },
    "column": { "editor": { "edit": "Redigera status", "name": "Statusnamn", "delete": "Ta bort", "confirmDelete": "Ja, ta bort", "cancel": "Avbryt", "notEmpty": "Flytta eller ta bort uppgifterna först" } },
    "shell": { "filter": "Filter", "clearFilter": "Rensa filter", "notifications": "Aviseringar", "moveToColumn": "Ändra status", "bulkStageError": "Vissa uppgifter kunde inte uppdateras. Försök igen.", "deleting": "Tar bort", "moving": "Flyttar", "updating": "Uppdaterar" },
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
      "settings": "Inställningar",
      "open": "Projektmeny"
    },
    "task": {
      "header": {
        "addDueDate": "Lägg till deadline",
        "noDueDate": "Ingen deadline",
        "dueBy": "Till {{date}}",
        "changeStatus": "Ändra status",
        "statusProgress": "Uppgiftens framsteg",
        "completeStage": "Slutför nuvarande status",
        "reopenStage": "Sätt tillbaka statusen i arbete",
        "countdown": {
          "remaining": {
            "one": "{{count}} dag kvar",
            "few": "{{count}} dagar kvar",
            "many": "{{count}} dagar kvar"
          },
          "overdue": {
            "one": "{{count}} dag försenad",
            "few": "{{count}} dagar försenad",
            "many": "{{count}} dagar försenad"
          }
        }
      },
      "priority": {
        "selectTitle": "Välj prioritet",
        "modal": {
          "title": "Prioritet",
          "submit": "Välj"
        },
        "low": {
          "label": "Standard",
          "description": "Normal arbetsgång"
        },
        "medium": {
          "label": "Medel",
          "description": "Kräver uppmärksamhet"
        },
        "high": {
          "label": "Hög",
          "description": "Gör först"
        },
        "critical": {
          "label": "Kritisk",
          "description": "Kräver omedelbar uppmärksamhet"
        }
      },
      "messages": {
        "forward": "Vidarebefordra",
        "forwardTitle": "Vidarebefordra meddelande",
        "forwardSend": "Skicka",
        "forwarded": "Meddelandet har vidarebefordrats",
        "forwardError": "Det gick inte att vidarebefordra meddelandet",
        "forwardedLabel": "Vidarebefordrat meddelande",
        "viaAgent": "agent",
        "translation": {
          "title": "Översätt meddelanden",
          "menuOn": "Översättning: {{language}}",
          "off": "Av",
          "readingIn": "Jag läser på: {{language}}",
          "pickerTitle": "Läs den här chatten på…",
          "hint": "Andra deltagares meddelanden översätts till det här språket. Dina egna meddelanden skriver du som vanligt.",
          "auto": "Auto",
          "chooseTarget": "Översätt till…",
          "close": "Stäng av översättning",
          "from": "Översätt från",
          "to": "Översätt till",
          "fromPickerTitle": "Originalspråk",
          "toPickerTitle": "Översätt till",
          "saveError": "Det gick inte att ändra översättningsspråket",
          "translateMessage": "Översätt",
          "translating": "Översätter…",
          "failedRetry": "Översättningen misslyckades · Försök igen",
          "showOriginal": "Översatt · Visa original",
          "showTranslation": "Visa översättning"
        }
      },
      "date": {
        "relative": {
          "afterTomorrow": "I övermorgon",
          "tomorrow": "I morgon",
          "today": "Idag",
          "yesterday": "Igår",
          "overdue": "Försenad"
        },
        "progress": {
          "summary": "Förflutet: {{elapsed}} d · Kvar: {{remaining}} d",
          "overdue": "Försenad: {{count}} d"
        }
      },
      "changes": {
        "noDate": "—",
        "createdLabel": "Skapad",
        "spentTitle": "Tid per status",
        "infoTitle": "Information"
      },
      "subscribers": {
        "sectionTitle": "Deltagare",
        "addParticipantTooltip": "Lägg till medlem",
        "addToTaskTitle": "Lägg till i uppgiften",
        "outsideTitle": "Utanför projektet",
        "needsApproval": "Kräver godkännande",
        "onApproval": "Under godkännande",
        "approvedAssignment": "Godkänt",
        "searchPlaceholder": "Sök i teamet",
        "addButton": "Lägg till",
        "addedBadge": "Tillagd",
        "notFoundDescription": "Användaren hittades inte i det här projektet. Du kan bjuda in hen i projektinställningarna.",
        "inviteUser": "Bjud in till projektet",
        "message": "Meddelande",
        "messageTooltip": "Skriv ett meddelande",
        "actionsTooltip": "Åtgärder",
        "responsible": "Ansvarig",
        "assignResponsible": "Gör ansvarig",
        "removeResponsible": "Ta bort ansvaret",
        "removeFromTaskButton": "Ta bort från uppgiften",
        "empty": "Inga deltagare"
      }
    },
    "board": {
      "card": {
        "dueDate": {
          "inDays": "Om {{count}} d"
        }
      }
    },
    "settings": {
      "pageTitle": "Projektinställningar",
      "title": "Inställningar",
      "nav": {
        "ariaLabel": "Inställningsavsnitt"
      },
      "tabs": {
        "general": "Allmänt",
        "team": "Team",
        "notifications": "Aviseringar",
        "access": "Åtkomst"
      },
      "general": {
        "projectName": {
          "label": "Projektnamn",
          "placeholder": "Projektnamn",
          "save": "Spara",
          "edit": "Redigera"
        },
        "deleteProject": {
          "title": "Radera projekt",
          "description": "Projektet försvinner direkt från alla användares listor. Efter 30 dagar raderas det permanent och kan inte återställas.",
          "button": "Radera projekt",
          "errors": {
            "default": "Det gick inte att radera projektet"
          },
          "modal": {
            "title": "Bekräfta radering av projektet",
            "cancel": "Avbryt",
            "pending": "Raderar…",
            "confirm": "Bekräfta radering",
            "description": "Det här går inte att ångra. Skriv projektets exakta namn för att bekräfta.",
            "inputHint": "Skriv projektnamnet: {{projectName}}",
            "inputPlaceholder": "Projektnamn"
          }
        },
        "exit": {
          "title": "Lämna projektet",
          "description": "När du har lämnat projektet har du inte längre tillgång till dess uppgifter och aviseringar. För att få åtkomst till tavlan igen behöver du en inbjudan från en projektmedlem.",
          "button": "Lämna projektet",
          "modal": {
            "title": "Lämna projektet",
            "cancel": "Avbryt",
            "confirm": "Ja, lämna projektet",
            "description": "När du har lämnat projektet har du inte längre tillgång till dess uppgifter och aviseringar. För att få åtkomst till tavlan igen behöver du en inbjudan från en projektmedlem."
          }
        },
        "projectImage": {
          "imageModalTitle": "Välj bild",
          "imageChooseButton": "Välj bild",
          "imageCloseButton": "Stäng",
          "imageSaveButton": "Spara"
        }
      },
      "notifications": {
        "title": "Inställningar för e-postaviseringar om händelser",
        "upcomingTasks": {
          "label": "Avisera om en uppgifts deadline är i morgon",
          "description": "Aviseringen skickas till alla deltagare i uppgiften via push och/eller e-post, beroende på deras personliga aviseringsinställningar."
        },
        "todaysTasks": {
          "label": "Avisera om en uppgifts deadline är idag",
          "description": "Aviseringen skickas till alla deltagare i uppgiften via push och/eller e-post, beroende på deras personliga aviseringsinställningar."
        },
        "expiredTasks": {
          "label": "Avisera om försenade uppgifter",
          "description": "Aviseringen skickas till alla deltagare i uppgiften via push och/eller e-post, beroende på deras personliga aviseringsinställningar."
        }
      },
      "team": {
        "title": "Projektteam",
        "actions": {
          "invite": "Bjud in"
        },
        "search": {
          "placeholder": "Hitta användare via e-post"
        },
        "empty": "Det här projektet har inga medlemmar ännu…",
        "invite": "Bjud in till projektet",
        "errors": {
          "inviteError": "Fel vid inbjudan"
        },
        "group": {
          "disconnected": "Teamet har kopplats bort, personerna finns kvar i gruppen",
          "hint": "Teammedlemmarna går med i gruppen direkt. Så länge teamet är kopplat speglas ändringar i medlemmarna i gruppen."
        },
        "sections": { "teams": "Team", "users": "Användare" },
        "linked": {
          "disconnect": "Koppla bort team",
          "disconnected": "Teamet har kopplats bort, personerna finns kvar i projektet",
          "updated": "Teamets behörigheter uppdaterades",
          "error": "Det gick inte att ändra teamet",
          "permissionsHint": "Ändringar gäller alla teammedlemmar i projektet och ersätter deras personliga behörigheter."
        },
        "modal": {
          "title": "Bjud in medlem",
          "pickTitle": "Sök efter en person att bjuda in",
          "alreadyInProject": "Användaren är redan i projektet",
          "changeTarget": "Ändra urvalet",
          tabs: { users: "Användare", teams: "Team" },
          teams: {
            sent: "Skickade inbjudningar: {{count}}",
            added: "Tillagda i projektet: {{count}}",
            nobody: "Teamet är kopplat, alla medlemmar finns redan i projektet",
            description: "Teammedlemmarna går direkt in i projektet med dessa behörigheter. Så länge teamet är kopplat upprepas ändringar av medlemmar i projektet.",
            empty: "Du är inte med i något team ännu",
          },
          "permissionsLabel": "Användarens behörigheter",
          "lookup": {
            "notFoundDescription": "Användaren är inte registrerad i Branzy – vi skickar ett e-postmeddelande med en inbjudan att registrera sig. Efter registreringen kan hen acceptera inbjudan till projektet.",
            "foundDescription": "En inbjudan skickas till den här användaren.",
            "selectedDescription": "Alla valda får en inbjudan med dessa behörigheter."
          },
          "actions": {
            "close": "Stäng",
            next: "Nästa",
            addTeams: "Lägg till i projektet",
            "sendInvite": "Skicka inbjudan"
          }
        },
        "teamMate": {
          "role": {
            "admin": "Administratör",
            "viewer": "Observatör"
          },
          "lastActivity": "Senaste aktivitet:",
          "actions": {
            "closeDetails": "Dölj detaljer",
            "openDetails": "Visa detaljer",
            "removeUserTooltip": "Ta bort medlem från projektet",
            "remove": "Ta bort från projektet",
            "close": "Stäng"
          },
          "permissions": {
            "functionalTitle": "Åtkomstbehörigheter",
            "createTask": "Skapa uppgifter",
            "createTaskDesc": "Medlemmen kan skapa nya uppgifter i projektet.",
            "createChannels": "Skapa kanaler",
            "createChannelsDesc": "Medlemmen kan skapa projektkanaler.",
            "updateDates": "Ändra datum",
            "updateDatesDesc": "Tillåter att ändra start- och slutdatum för uppgifter.",
            "updateColumn": "Ändra status",
            "updateColumnDesc": "Tillåter att ändra uppgifters status.",
            "updatePriority": "Ändra prioritet",
            "updatePriorityDesc": "Tillåter att ändra uppgifters prioritet.",
            "updateLabel": "Ändra etiketter",
            "updateLabelDesc": "Tillåter att tilldela och ändra uppgifters etiketter.",
            "projectSettingsEntrance": "Åtkomst till projektinställningar",
            "projectSettingsEntranceDesc": "Tillåter att öppna projektinställningarna och ändra konfigurationen.",
            "updateSuccess": "Användarens behörigheter har uppdaterats"
          }
        }
      }
    }
  },
  "shop": {
    "addonsView": {
      "header": {
        "title": "Tillägg"
      },
      "actions": {
        "connect": "Anslut",
        "disconnect": "Koppla från",
        "cancel": "Avbryt"
      },
      "scopes": {
        "project": "Projektbaserad",
        "personal": "Personlig"
      },
      "states": {
        "loading": "Läser in…",
        "loadingProjects": "Läser in projekt…",
        "connecting": "Ansluter…",
        "disconnecting": "Kopplar från…",
        "noProjects": "Inga projekt tillgängliga.",
        "projectsLoadError": "Det gick inte att läsa in projekten",
        "projectFallback": "Projekt",
        "connectError": "Det gick inte att ansluta integrationen",
        "connectGmailError": "Det gick inte att ansluta Gmail",
        "connectGoogleCalendarError": "Det gick inte att ansluta Google Kalender",
        "connectOutlookCalendarError": "Det gick inte att ansluta Outlook-kalendern",
        "connectYandexDiskError": "Det gick inte att ansluta Yandex Disk",
        "connectGoogleDriveError": "Det gick inte att ansluta Google Drive",
        "connectDropboxError": "Det gick inte att ansluta Dropbox",
        "authUrlError": "Det gick inte att hämta anslutningslänken",
        "projectPermissionError": "Du har inte behörighet att ansluta integrationen till det här projektet",
        "disconnectError": "Det gick inte att koppla från integrationen",
        "disconnected": "Integrationen har kopplats från"
      },
      "modals": {
        "chooseProjectTitle": "Välj ett projekt att ansluta {{name}} till",
        "chooseProjectDescription": "Integrationen ansluts till det valda projektet.",
        "disconnectTitle": "Koppla från {{name}}?",
        "disconnectDescription": "Är du säker på att du vill koppla från det här tillägget?"
      },
      "categories": {
        "mail": {
          "name": "E-post",
          "description": "Ta emot e-post i Branzy och svara från chatten."
        },
        "cloud_storage": {
          "name": "Molnlagring",
          "description": "Anslut tjänster för att ladda upp och dela filer från chatten."
        },
        "calendars": {
          "name": "Kalendrar",
          "description": "Planera händelser och möten i kalendern."
        },
        "communication": {
          "name": "Kommunikation",
          "description": "Skapa länkar till videomöten direkt från chatten."
        },
        "task_trackers": {
          "name": "Uppgiftshanterare",
          "description": "Skapa uppgifter och länka dem till externa system."
        }
      },
      "integrations": {
        "gmail": {
          "name": "Gmail",
          "description": "Ta emot e-post i Branzy och svara från chatten"
        },
        "google_calendar": {
          "name": "Google Kalender",
          "description": "Möten och händelser i din personliga kalender"
        },
        "outlook_calendar": {
          "name": "Outlook-kalender",
          "description": "Möten och händelser i din Outlook- / Microsoft 365-kalender"
        },
        "yandex_disk": {
          "name": "Yandex Disk",
          "description": "Ladda upp filer direkt från chatten med kommandot /yadisk"
        },
        "google_drive": {
          "name": "Google Drive",
          "description": "Ladda upp filer direkt från chatten med kommandot /gdrive_add"
        },
        "dropbox": {
          "name": "Dropbox",
          "description": "Ladda upp filer direkt från chatten med kommandot /dropbox"
        }
      }
    }
  },
  "navigation": {
    "bottomMenu": {
      "navigation": {
        "projects": "Projekt",
        "messages": "Meddelanden",
        "profile": "Profil"
      }
    },
    "leftMenu": {
        sections: { company: "Företag" },
      "accessibility": {
        "profile": "Din profil",
        "bottomNavigation": "Nedre navigering",
        "openProjectList": "Öppna projektlistan"
      },
      "navigation": {
        "tasks": "Uppgifter",
        "chats": "Chattar",
        "meetings": "Kalender",
        "results": "Resultat"
      },
      "projects": {
        "noActiveProject": "Välj ett projekt",
        "title": "Projekt",
        "create": "Skapa projekt",
        "settings": "Projektinställningar"
      },
      "chats": {
        "emptyPreview": "Inga meddelanden ännu",
        "title": "Privata chattar"
      },
      "profile": {
        "title": "Profil",
        "settings": "Inställningar",
        "integrations": "Tillägg"
      },
      "subscription": {
        "title": "Prenumeration",
        "free": "Ingen prenumeration",
        "personalPro": "Personal Pro",
        "teamPro": "Pro",
        "pending": "Väntar på betalning",
        "unknown": "Status ej tillgänglig"
      }
    }
  },
  "app": {
    "app": {
      "notFound": {
        "message": "Branzy-sidan hittades inte",
        "code": "404"
      }
    }
  },
  "home": {
    "homeWelcome": {
      "sections": {
        "topProjects": "Mina projekt",
        "unreadChats": "Meddelanden",
        "recentTasks": "Senaste uppgifter"
      }
    }
  },
  "pwa": {
    "update": {
      "title": "En ny version finns tillgänglig",
      "action": "Uppdatera",
      "close": "Senare",
    },
    "pwaInstallBanner": {
      "accessibility": {
        "close": "Stäng"
      },
      "header": {
        "title": "Installera Branzy som app?",
        "description": "Snabb åtkomst från startskärmen och ett eget fönster utan adressfält."
      },
      "actions": {
        "install": "Installera"
      }
    }
  },
  "dev": {
    "errorBoundary": {
      "header": {
        "title": "Något gick fel"
      },
      "content": {
        "description": "Appen kunde inte visa den här sidan. Det brukar hjälpa att ladda om – dina data har inte gått förlorade."
      },
      "actions": {
        "reload": "Ladda om sidan"
      },
      "details": {
        "summary": "Detaljer för utvecklaren"
      }
    }
  },
  "components": {
    "paywall": {
      "brand": "BRANZY-PLANER",
      "header": {
        "title": "Välj den plan som passar dig",
        "subtitle": "Testa allt gratis i 30 dagar och välj sedan Pro. Chattar är fortsatt gratis"
      },
      "billing": {
        "ariaLabel": "Betalningsperiod",
        "year": "Årlig betalning",
        "month": "Månadsbetalning",
        "recommended": "Mer förmånligt",
        "save": "Du sparar {{amount}}"
      },
      "states": {
        "loading": "Läser in planer…"
      },
      "errors": {
        "load": "Det gick inte att läsa in prenumerationsalternativen."
      },
      "comparison": {
        "title": "Jämförelse av planer",
        "subtitle": "Allt ingår under de första 30 dagarna. Därefter är chattar fortsatt gratis och resten kräver en prenumeration.",
        "feature": "Funktion",
        "free": "Provperiod",
        "pro": "Pro",
        "freeTeamSize": "Utan kreditkort",
        "alwaysFree": "Alltid gratis",
        "trial": "30 dagar",
        "rows": {
          "chats": {
            "label": "Chattar, grupper och 1:1-samtal"
          },
          "tasks": {
            "label": "Uppgifter och tavlor"
          },
          "meetings": {
            "label": "Möten och kalender"
          },
          "workChats": {
            "label": "Chattar för uppgifter och möten"
          },
          "recording": {
            "label": "Samtalsinspelning och transkriptioner"
          }
        }
      },
      "notifications": {
        "freeSelected": "Chattar är fortsatt gratis. Resten finns under provperioden och med en prenumeration.",
        "providerUnavailable": "Betalning för Pro blir tillgänglig när en ny betalningsleverantör har anslutits."
      },
      "free": {
        "title": "Provperiod",
        "forever": "30 dagar",
        "actions": {
          "continue": "Inte nu",
          "noCardRequired": "Inget kort behövs"
        }
      },
      "pro": {
        "titlePersonal": "Personal Pro",
        "titleTeam": "Pro",
        "recommended": "Rekommenderas",
        "seats": {
          "label": "Teamstorlek",
          "count_one": "{{count}} användare",
          "count_other": "{{count}} användare",
          "yourTeamSize": "Ditt teams storlek",
          "discountLabel": "Teamrabatt",
          "discount": "Rabatt efter teamstorlek: {{discount}} %"
        },
        "modal": {
          "title": "Välj teamstorlek",
          "subtitle": "Ange antalet användare och kontrollera totalkostnaden innan du köper.",
          "close": "Stäng",
          "cancel": "Avbryt"
        },
        "price": {
          "perMonth": "per månad",
          "total": "{{price}} totalt",
          "monthlyEquivalent": "per månad",
          "perUserMonth": "per användare / månad",
          "monthlyTotal": "{{price}} / mån",
          "annualTotal": "{{price}} / år",
          "annualHint": "Vid årlig betalning",
          "monthlyHint": "Vid månadsbetalning",
          "discount": "I stället för {{gross}} per månad · {{discount}} % rabatt för {{users}}",
          "teamHint": "Pris för hela teamet. Ägaren tar den första platsen i licensen."
        },
        "features": {
          "free": "Chattar, grupper och 1:1-samtal",
          "freeDescription": "Meddelanden och samtal mellan två personer är gratis för alltid.",
          "teamwork": "Arbeta tillsammans i delade projekt",
          "teamworkDescription": "Bjud in kollegor, tilldela uppgifter och samla uppdateringar, filer och diskussioner på ett delat ställe.",
          "voiceNotes": "Förvandla röstanteckningar till sökbar text",
          "voiceNotesDescription": "Hitta idéer och beslut direkt, utan att lyssna på varje meddelande igen.",
          "meetings": "Spela in möten och få en transkription",
          "meetingsDescription": "Spara varje diskussion som inspelning och färdig texttranskription.",
          "integrations": "Anslut Codex och Claude till ditt arbetsflöde",
          "integrationsDescription": "Använd AI där du arbetar: för att planera, skriva och driva projekt framåt."
        },
        "actions": {
          "choose": "Välj",
          "selectYearly": "Köp Personal Pro för ett år · {{price}}",
          "selectYearlyTeam": "Köp Pro för ett år för {{users}} · {{price}}",
          "selectMonthly": "Köp Personal Pro · {{price}}",
          "selectMonthlyTeam": "Köp Pro för {{users}} · {{price}}",
          "buying": "Aktiverar licensen…",
          "instantAccess": "Omedelbar åtkomst efter betalning"
        }
      },
      "faq": {
        "title": "Har du frågor?",
        "subtitle": "Allt som är bra att veta innan du går över till Pro",
        "cancel": {
          "question": "Kan jag avsluta prenumerationen när som helst?",
          "answer": "Ja. Du kan stänga av förnyelsen när du vill och Pro förblir aktivt till slutet av den betalda perioden."
        },
        "change": {
          "question": "Kan jag ändra plan, teamstorlek eller förnyelse senare?",
          "answer": "Ja. Du kan ändra plan och antal användare eller stänga av förnyelsen när som helst."
        },
        "pro": {
          "question": "Vad ingår i Pro?",
          "answer": "Efter 30 dagars provperiod låser Pro upp uppgifter, möten, chattar för uppgifter och möten, samtalsinspelning och transkriptioner. Chattar och 1:1-samtal är alltid gratis."
        },
        "reassurance": {
          "private": {
            "title": "Dina data är skyddade"
          },
          "cancel": {
            "title": "Avsluta när som helst"
          },
          "fast": {
            "title": "Gå över till Pro på under en minut"
          }
        }
      },
      "footer": "Antalet användare och planen kan ändras senare. Förnyelsen kan stängas av när som helst."
    },
    "paywallRequiredModal": {
      "title": "Prenumeration krävs",
      "defaultMessage": "Din provperiod har tagit slut. Den här åtgärden kräver en prenumeration – chattar är fortsatt gratis.",
      "actions": {
        "later": "Senare",
        "upgrade": "Teckna prenumeration"
      }
    },
    "avatar": {
      "accessibility": {
        "deletedAccount": "Raderat konto"
      }
    },
    "autoResizeTextarea": {
      "accessibility": {
        "openMenu": "Öppna meny"
      },
      "actions": {
        "menu": "Meny"
      }
    },
    "createModal": {
      "accessibility": {
        "close": "Stäng fönstret"
      },
      "actions": {
        "cancel": "Avbryt",
        "create": "Skapa"
      }
    },
    "modalView": {
      "accessibility": {
        "dialog": "Modalt fönster"
      },
      "actions": {
        "close": "Stäng"
      }
    },
    "snackBar": {
      "accessibility": {
        "close": "Stäng avisering"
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
        "online": "Online nu",
        "recently": "Nyligen"
      },
      "relative": {
        "daysAgo": "för {{count}} d sedan",
        "hoursAgo": "för {{count}} tim sedan"
      }
    },
    "sendCardToChat": {
      "send": "Skicka",
      "success": "Skickat till chatten",
      "partialError": "Det gick inte att skicka till alla chattar. Tryck på ”Skicka” för att försöka igen."
    },
    "chatPickerModal": {
      "title": "Välj chattar",
      "done": "Klar"
    },
    "chatPicker": {
      "kind": {
        "task": "Uppgift",
        "meeting": "Möte",
        "group": "Grupp"
      },
      "deselect": "Ta bort",
      "noSelection": "Ingen chatt vald",
      "loading": "Läser in…",
      "empty": "Inga chattar tillgängliga"
    },
    "userPickerModal": {
      "header": {
        "title": "Lägg till medlem"
      },
      "actions": {
        "done": "Klar"
      }
    },
    "userPicker": {
      "search": {
        "hintWithEmail": "Börja skriva ett namn eller en e-postadress",
        "hint": "Börja skriva ett förnamn eller efternamn",
        "tooShort": "Skriv minst två tecken",
        "emailHint": "Tryck på bocken för att bjuda in via e-post",
        "empty": "Ingen hittades",
        "placeholderWithEmail": "Sök på namn eller e-post",
        "placeholder": "Sök användare"
      },
      "contacts": {
        "empty": "Här visas personer du skriver privat med. Hitta rätt person med sökningen."
      },
      "actions": {
        "deselect": "Ta bort",
        "addEmail": "Bjud in via e-post",
        "closeSearch": "Stäng sökningen"
      },
      "header": {
        "contacts": "Mina kontakter"
      },
      "states": {
        "loading": "Läser in…",
        "loadError": "Det gick inte att läsa in listan"
      }
    },
    "globalSearchModal": {
      "header": {
        "title": "Sök"
      },
      "fields": {
        "placeholder": "Snabbsök"
      },
      "tabs": {
        "tasks": "Uppgifter",
        "contacts": "Personer och grupper",
        "messages": "Meddelanden"
      },
      "sections": {
        "directMatches": "Direkta träffar",
        "similarTasks": "Liknande uppgifter",
        "hasChat": "Har chatt",
        "sameCompany": "Ditt företag",
        "otherContacts": "Övriga"
      },
      "resultTypes": {
        "group": "Grupp",
        "direct": "Privat chatt"
      },
      "results": {
        "emptyMessage": "Meddelande"
      },
      "actions": {
        "clear": "Rensa",
        "close": "Stäng"
      },
      "states": {
        "noResults": "Inget hittades"
      }
    },
    "datePickerTW": {
      "navigation": {
        "previousMonth": "Föregående månad",
        "nextMonth": "Nästa månad"
      },
      "fields": {
        "time": "Tid"
      },
      "actions": {
        "noDate": "Utan datum"
      },
      "quickPicks": {
        "today": "Idag",
        "tomorrow": "I morgon",
        "afterTomorrow": "I övermorgon",
        "inWeek": "Om en vecka",
        "inTwoWeeks": "Om 2 veckor",
        "inMonth": "Om en månad"
      }
    },
    "file": {
      "actions": {
        "download": "Ladda ner",
        "open": "Öppna",
        "drag": "Dra filen hit",
        "more": "Fler åtgärder",
        "rename": "Byt namn",
        "delete": "Ta bort",
        "saveName": "Spara filnamnet",
        "save": "Spara",
        "closeVideo": "Stäng videon"
      },
      "states": {
        "videoLoading": "Läser in…",
        "videoLoadError": "Det gick inte att läsa in videon"
      },
      "units": {
        "bytes": "byte"
      }
    },
    "floatingTextarea": {
      "accessibility": {
        "research": "Utforska: starta en sökning på internet"
      },
      "actions": {
        "research": "Utforska",
        "find": "Hitta"
      },
      "states": {
        "searching": "Söker…"
      }
    },
    "roadmap": {
      "actions": {
        "removeRelation": "Ta bort länken"
      }
    },
    "messenger": {
      "widgets": {
        "callCard": {
          "header": {
            "call": "Samtal",
            "callNow": "Samtal · nu",
            "videoCall": "Videosamtal"
          },
          "states": {
            "expired": "Samtalet har gått ut",
            "ended": "Samtalet har avslutats",
            "active": "Samtal pågår · {{participants}}",
            "empty": "Samtalet har startat – ingen är i rummet",
            "public": "Öppet för externa"
          },
          "participants": {
            "one": "{{count}} deltagare",
            "few": "{{count}} deltagare",
            "many": "{{count}} deltagare"
          },
          "duration": {
            "hours": "{{hours}} tim {{minutes}} min",
            "minutes": "{{count}} min",
            "seconds": "{{count}} s"
          },
          "actions": {
            "unavailable": "Samtalet är inte tillgängligt",
            "return": "Tillbaka till samtalet",
            "join": "Gå med"
          }
        },
        "meetingCard": {
          "header": {
            "title": "Möte"
          },
          "actions": {
            "open": "Öppna →"
          }
        },
        "meetingWidget": {
          "currentUser": "Jag",
          "header": {
            "title": "Möte"
          },
          "fields": {
            "titlePlaceholder": "Mötets ämne",
            "dateTime": "Mötets datum och tid",
            "call": "Samtal",
            "description": "Beskrivning",
            "descriptionPlaceholder": "Beskrivning"
          },
          "durations": {
            "fifteenMinutes": "15 min",
            "thirtyMinutes": "30 min",
            "oneHour": "1 timme",
            "twoHours": "2 timmar"
          },
          "conference": {
            "branzy": "Branzy-konferens",
            "external": "Extern videokonferens"
          },
          "participants": {
            "one": "{{count}} deltagare",
            "many": "{{count}} deltagare"
          },
          "actions": {
            "close": "Stäng",
            "join": "Anslut",
            "openLink": "Öppna länk",
            "removeConference": "Ta bort konferensen",
            "cancel": "Avbryt",
            "create": "Skapa möte",
            "save": "Spara"
          },
          "states": {
            "createError": "Det gick inte att skapa mötet",
            "creating": "Skapar…"
          },
          "modal": {
            "startTitle": "Mötets start"
          }
        },
        "findTaskWidget": {
          "header": {
            "title": "Hitta uppgift"
          },
          "fields": {
            "searchPlaceholder": "Ange uppgiftens namn"
          },
          "actions": {
            "close": "Stäng",
            "cancel": "Avbryt",
            "publish": "Publicera i kanalen"
          }
        },
        "taskCard": {
          "header": {
            "title": "Uppgift"
          },
          "fields": {
            "assignee": "Ansvarig",
            "dueDate": "Deadline",
            "priority": "Prioritet"
          },
          "priority": {
            "low": "Standard",
            "medium": "Medel",
            "high": "Hög",
            "critical": "Kritisk"
          },
          "actions": {
            "open": "Öppna →"
          }
        },
        "taskWidget": {
          "header": {
            "title": "Uppgift"
          },
          "fields": {
            "titlePlaceholder": "Uppgiftens namn",
            "project": "Projekt",
            "column": "Kolumn",
            "participants": "Deltagare"
          },
          "states": {
            "noProject": "Inte vald",
            "firstColumn": "Första statusen",
            "failedAllSubscribers": "Det gick inte att lägga till deltagare i uppgiften",
            "failedSubscribers": "Det gick inte att lägga till deltagare: {{count}}"
          },
          "actions": {
            "close": "Stäng",
            "addParticipant": "Lägg till medlem",
            "cancel": "Avbryt",
            "create": "Skapa uppgift"
          }
        }
      }
    },
    "layout": {
      "topMenu": {
        "navigation": {
          "backToProjectList": "Tillbaka till projektlistan"
        },
        "accessibility": {
          "actions": "Åtgärder"
        }
      }
    },
    "blockEditor": {
      "blockEditor": {
        "dropzone": {
          "hint": "Släpp filerna här"
        },
        "toolbar": {
          "heading1": "Rubrik 1",
          "heading2": "Rubrik 2",
          "heading3": "Rubrik 3",
          "insertTable": "Infoga tabell",
          "addRowAfter": "Lägg till rad nedanför",
          "addColumnAfter": "Lägg till kolumn till höger",
          "deleteRow": "Ta bort rad",
          "deleteColumn": "Ta bort kolumn",
          "increaseIndent": "Öka indrag",
          "decreaseIndent": "Minska indrag",
          "bulletList": "Lista",
          "orderedList": "Numrerad lista",
          "taskList": "Checklista",
          "gantt": "Gantt-diagram",
          "diagram": "Diagram",
          "table": "Tabell"
        },
        "actions": {
          "save": "Spara",
          "removeBlock": "Ta bort block"
        },
        "attachments": {
          "attachFile": "Bifoga fil"
        }
      },
      "blockRow": {
        "accessibility": {
          "dragToReorder": "Dra"
        }
      },
      "ganttBlock": {
        "title": "Gantt-diagram",
        "stages": "Steg",
        "addStage": "Nytt steg",
        "stageNamePlaceholder": "Stegets namn",
        "stagePlaceholder": "Nytt steg",
        "unnamedStage": "Namnlöst steg",
        "dragStage": "Dra steg",
        "color": "Stegets färg",
        "zoom": {
          "day": "Dag",
          "week": "Vecka",
          "month": "Månad"
        }
      },
      "diagramAttachmentBlock": {
        "accessibility": {
          "close": "Stäng diagrammet"
        },
        "states": {
          "loading": "Läser in diagrammet…",
          "loadError": "Det gick inte att läsa in diagrammet"
        },
        "actions": {
          "open": "Öppna diagrammet"
        },
        "hints": {
          "edit": "Klicka för att öppna redigeraren"
        }
      },
      "floatingToolbar": {
        "actions": {
          "bold": "Fet",
          "italic": "Kursiv",
          "underline": "Understruken",
          "strike": "Genomstruken",
          "textColor": "Textfärg"
        }
      }
    }
  },
  "analytics": {
    "analyticsTabView": {
      "header": {
        "title": "Resultat"
      },
      "navigation": {
        "ariaLabel": "Avsnitt i projektanalysen"
      },
      "tabs": {
        "general": "Allmän information",
        "team": "Team",
        "labels": "Etiketter"
      }
    }
  },
  projectList: {
    addProject: "Lägg till projekt",
  },
  createMenu: {
    button: "Snabbåtgärder",
    title: "Starta en konversation",
    call: "Videosamtal",
    callHint: "Ansikte mot ansikte",
    chat: "Chatt",
    chatHint: "Textkonversation",
    task: "Uppgift",
    reminder: "Påminnelse",
    meeting: "Möte",
    callError: "Kunde inte starta samtalet",
    meetingError: "Kunde inte skapa händelsen",
    selectProject: "Välj ett projekt för uppgiften",
  },
  "messages": {
    newChatTitle: "Ny chatt",
    openChatAction: "Öppna",
    "loading_chats": "Läser in chattar",
    "searchTypeContacts": "Personer och grupper",
    "title": "Chattar",
    "archivedChats": "Arkiverade chattar",
    "allChats": "Alla chattar",
    "emptyFolderList": "Inga meddelanden ännu",
    "emptyFolderListHint": "Meddelanden från den här anslutningen visas här.",
    "archiveChat": "Arkivera",
    "unarchiveChat": "Avarkivera",
    "archiveChatSuccess": "Chatten har arkiverats",
    "unarchiveChatSuccess": "Chatten har återställts till listan",
    "archiveChatError": "Det gick inte att uppdatera arkivet",
    "emptyArchivedList": "Inga chattar i arkivet ännu",
    "emptyArchivedListHint": "Arkiverade chattar visas här."
  },
  "cookieConsent": {
    "title": "Cookieinställningar",
    "text": "Vi använder de cookies som behövs för att Branzy ska fungera. Analys aktiveras bara med ditt samtycke.",
    "policy": "Cookiepolicy",
    "necessary": "Endast nödvändiga",
    "analytics": "Godkänn analys",
    "settings": "Cookieinställningar"
  },
  welcomeTour: {
    skip: "Hoppa över",
    next: "Vidare",
    finish: "Skapa det första mötet",
    slides: {
      call: {
        title: "Ett samtal med två tryck",
        text: "Tryck på samtalsknappen så är rummet klart. Lägg till personer från dina kontakter och gå med – inspelningen startar. När samtalet slutar visas sammanfattning och förslag.",
      },
      record: {
        title: "Spela in ett live-samtal",
        text: "Möte på plats? Tryck på liveinspelning, bekräfta att alla vet om det och prata. Du får en utskrift och en lista över överenskommelser.",
      },
      recap: {
        title: "Resultat: AI föreslår, du bestämmer",
        text: "Godkänn eller avvisa föreslagna uppgifter – godkända hamnar direkt på din tavla. Varje förslag länkar till stunden i samtalet.",
      },
    },
  },
  videoCalls: {
    "title": "Videosamtal",
    "subtitle": "Skapa ett samtal och skicka länken till kollegor. Alla med länken kan gå med.",
    "newCall": "Nytt videosamtal",
    "copy": "Kopiera länk",
    "copied": "Länken kopierad",
    "created": "Samtalet skapat, länken kopierad",
    "join": "Gå med",
    "delete": "Ta bort",
    "deleteTitle": "Ta bort samtalet?",
    "deleteText": "Länken slutar att fungera.",
    "room": {
      "title": "Videosamtal",
      "guest": "gäst",
      "screen": "skärm",
      "minimize": "Minimera samtalet",
      "reconnecting": "Återansluter…",
      "reconnectingShort": "Återansluter…",
      "participantsShort": "{{count}} i samtalet",
      "camerasOff": "Kamerorna är av",
      "micOff": "Stäng av mikrofonen",
      "micOn": "Slå på mikrofonen",
      "cameraOff": "Stäng av kameran",
      "cameraOn": "Slå på kameran",
      "shareStart": "Dela skärm",
      "shareStop": "Sluta dela",
      "leave": "Lämna samtalet",
      "returnToCall": "Tillbaka till samtalet",
      "pill": "Samtal · {{time}}"
    },
    "prejoin": {
      "microphone": "Mikrofon",
      "camera": "Kamera",
      "noDevice": "Hittades inte",
      "connecting": "Ansluter…",
      "withCamera": "Gå med med kamera",
      "audioOnly": "Endast ljud"
    },
    "guest": {
      "loading": "Läser in samtalet…",
      "title": "Branzy-videosamtal",
      "name": "Ditt namn"
    },
    "errors": {
      "notFound": "Samtalslänken är inte längre giltig.",
      "notConfigured": "Videosamtal är inte konfigurerade på servern.",
      "join": "Det gick inte att ansluta. Försök igen.",
      "devices": "Ingen åtkomst till kamera och mikrofon. Tillåt det i webbläsaren.",
      "copy": "Kunde inte kopiera. Markera länken och kopiera.",
      "create": "Kunde inte skapa samtalet.",
      "delete": "Kunde inte ta bort samtalet.",
      "load": "Kunde inte läsa in samtalen."
    }
  },
};
