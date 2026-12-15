export const it = {
  desktopUpdate: {
    available: "È disponibile la versione {{version}}",
    downloading: "Download dell’aggiornamento… {{percent}}%",
    ready: "La versione {{version}} è pronta per l’installazione",
    error: "Impossibile scaricare l’aggiornamento",
    afterCall: "Potrai aggiornare al termine della chiamata",
    restart: "Riavvia",
  },
  repeats: {
    tab: "Ripetizioni", projected: "Ripetizione futura", loading: "Caricamento…", loadError: "Impossibile caricare le ripetizioni", retry: "Riprova",
    noDue: "Senza scadenza", completedOn: "Completata il {{date}}", more: "Mostra precedenti",
    status: { cancelled: "Annullata", inProgress: "In corso", done: "Completata", onTime: "Completata in tempo", late: "Completata in ritardo" },
  },
  requestForms: {"formsTitle": "Moduli di richiesta", "title": "Richieste", "create": "Nuovo modulo di richiesta", "hint": "I colleghi compilano una richiesta, passa l'approvazione e diventa un'attività.", "empty": "Ancora nessun modulo di richiesta.", "noProject": "Nessun progetto scelto", "enabled": "Accetta richieste", "disabled": "Disattivato", "name": "Nome del modulo", "description": "A cosa serve questo modulo", "taskSection": "Dove va l’attività", "project": "Progetto", "chooseProject": "Scegli un progetto", "column": "Colonna", "firstColumn": "Prima colonna", "questions": "Domande", "questionText": "Domanda", "route": "Approvazione", "routeHint": "Le fasi si susseguono. Senza fasi la richiesta diventa subito un’attività.", "executors": "Chi svolge l’attività", "executorsHint": "Vengono aggiunti all’attività quando la richiesta è approvata.", "addAssignee": "Aggiungi persona", "responsible": "Responsabile", "noResponsible": "Non scelto", "delete": "Elimina", "types": {"list": "Elenco", "number": "Numero", "text": "Testo"}, "targets": {"priority": "Priorità"}, "errors": {"generic": "Qualcosa è andato storto. Riprova.", "bad_name": "Inserisci il nome del modulo.", "bad_description": "La descrizione è troppo lunga.", "bad_project": "Scegli un progetto per le attività.", "bad_column": "Scegli un’altra colonna.", "project_access_denied": "Non puoi creare attività in questo progetto.", "access_denied": "Solo gli amministratori dell’azienda possono modificare i moduli di richiesta.", "bad_label": "Ogni domanda deve avere un testo.", "bad_options": "Compila le opzioni: nessuna vuota o ripetuta.", "bad_questions": "Controlla le domande.", "no_executors": "Scegli chi svolgerà l’attività.", "unknown_user": "Qualcuno nelle impostazioni della richiesta non è più in azienda.", "unknown_team": "Uno dei team non esiste più.", "bad_responsible": "Il responsabile deve essere tra gli assegnatari.", "too_many_executors": "Troppi assegnatari.", "too_many_members": "Troppe persone in una fase.", "too_many_forms": "L’azienda ha troppi moduli di richiesta.", "not_found": "La richiesta non è più disponibile.", "no_questions": "Aggiungi almeno una domanda.", "too_deep": "L'albero è troppo profondo.", "bad_term": "Scegli un altro termine."}, "cancel": "Annulla", "confirmDelete": "Eliminare? Clicca di nuovo", "multiple": "Consenti più valori", "removeOption": "Rimuovi opzione", "optionName": "Nome dell'opzione", "addOption": "Aggiungi opzione", "newQuestion": "Nuova domanda", "deleteForm": "Elimina modulo", "answerType": "Tipo di risposta", "steps": {"form": "Modulo", "questions": "Domande", "task": "Attività", "approval": "Approvazione", "activate": "Attivazione"}, "start": "Inizio", "followUp": "Aggiungi domanda successiva", "numberHint": "La risposta è un numero intero.", "textHint": "La risposta è un testo libero.", "next": "Avanti", "back": "Indietro", "done": "Fine", "addTeam": "Aggiungi team", "activateTitle": "Attiva il modulo", "activateHint": "Una volta attivato, i colleghi potranno inviare richieste con questo modulo.", "views": {"new": "Nuova richiesta", "mine": "Le mie richieste", "incoming": "In arrivo"}, "status": {"draft": "Bozza", "on_approval": "In approvazione", "approved": "Approvata", "rejected": "Non approvata", "withdrawn": "Ritirata"}, "choose": "Scegli…", "submit": "Invia richiesta", "saveAnswers": "Salva risposte", "editAnswers": "Modifica risposte", "noAvailable": "Ancora nessuna richiesta disponibile. Un amministratore le attiva in Company → Moduli di richiesta.", "noRequests": "Ancora nessuna richiesta.", "projectUnavailable": "L'attività non è stata creata: il progetto di questa richiesta non è disponibile.", "requestErrors": {"form_unavailable": "Questa richiesta non è più accettata.", "form_broken": "La richiesta è configurata male. Gli amministratori sono stati avvisati.", "answer_required": "Rispondi a tutte le domande.", "bad_answer": "La richiesta è cambiata. Controlla le risposte.", "not_editable": "Questa richiesta non si può più modificare.", "not_submittable": "Questa richiesta è già stata inviata.", "not_found": "La richiesta non è disponibile."}, "term": "Termine", "noTerm": "Senza termine", "progress": {"title": "Avanzamento", "due": "Scadenza {{date}}", "noDue": "Senza scadenza", "overdue": "In ritardo, giorni: {{count}}", "done": "Completata il {{date}}", "deleted": "L'attività è stata eliminata."}, "search": "Cerca richieste", "nothingFound": "Nessun risultato.", "formsSearch": "Cerca moduli"},
  approvals: {"cancel": "Annulla", "loading": "Caricamento…", "tab": "Approvazione", "open": "Apri", "you": "Tu", "stage": "Fase {{number}}", "round": "Giro {{number}}", "decision": {"approved": "Approvato", "rejected": "Non approvato", "auto": "Approvato per silenzio", "autoRejected": "Non approvato (termine scaduto)", "yourTurn": "Serve la tua decisione", "waiting": "In attesa"}, "stageState": {"approved": "Superata", "rejected": "Respinta", "activeUntil": "Entro il {{date}}", "waiting": "Dopo la fase {{number}}"}, "panel": {"active": "In approvazione", "approved": "Approvato", "rejected": "Non approvato", "dueToday": "Scade oggi", "startedBy": "Avviata da {{name}}", "taskChanged": "L'attività è stata modificata dopo l'invio.", "comments": "Commenti", "decisionPlaceholder": "Commento alla tua decisione…", "approve": "Approva", "reject": "Non approvare", "withdraw": "Ritira", "withdrawText": "L’approvazione si fermerà e le persone del percorso perderanno l’accesso all’attività. Il percorso resta: puoi modificarlo e inviarlo di nuovo.", "resend": "Invia di nuovo", "newRoute": "Nuovo percorso", "sharedForApproval": "Questa attività è condivisa con te per l'approvazione.", "daysLeft_one": "Manca {{count}} giorno", "daysLeft_other": "Mancano {{count}} giorni", "withdrawn": "Ritirata"}, "delegate": {"title": "Aggiungi approvatore", "submit": "Aggiungi"}, "send": {"title": "Invia in approvazione", "submit": "Invia", "hint": "Le fasi si susseguono, le persone di una fase approvano in parallelo. Chi è aggiunto sotto un approvatore esprime un parere, la decisione resta all’approvatore. Nessuna risposta entro il termine vale come approvazione.", "term": "Termine", "removeStage": "Rimuovi fase", "addStage": "Aggiungi fase", "notePlaceholder": "Cosa va approvato…", "workingDays_one": "{{count}} giorno lavorativo", "workingDays_other": "{{count}} giorni lavorativi", "total_one": "Totale: {{count}} giorno lavorativo", "total_other": "Totale: {{count}} giorni lavorativi", "withdrawnHint": "L’approvazione è stata ritirata. Modifica il percorso e invialo di nuovo."}, "picker": {"addPerson": "Aggiungi una persona…", "remove": "Rimuovi", "done": "Fatto", "groupName": "Nome del gruppo", "companyWide": "Disponibile per tutta l'azienda", "deleteGroup": "Elimina gruppo", "confirmDelete": "Clicca di nuovo per eliminare il gruppo", "editGroup": "Modifica gruppo", "nothing": "Nessuno trovato"}, "errors": {"generic": "Qualcosa è andato storto. Riprova.", "already_active": "Questa attività è già in approvazione.", "access_denied": "Non hai il permesso.", "unknown_user": "Una di queste persone non può essere aggiunta: non è nel progetto né nella tua azienda.", "unknown_group": "Il gruppo non è più disponibile.", "empty_stage": "Ogni fase richiede almeno una persona.", "too_many_members": "Troppe persone in una fase.", "too_many_groups": "Hai troppi gruppi.", "bad_name": "Inserisci il nome del gruppo.", "no_company": "Non fai parte di un'azienda.", "not_your_turn": "La tua decisione non è più attesa.", "not_active": "L'approvazione è già chiusa.", "already_decided": "Hai già deciso.", "already_in_stage": "Queste persone sono già nella fase.", "too_deep": "Non si può passare oltre.", "not_rejected": "Si può reinviare solo un'approvazione respinta."}, "list": {"title": "Approvazioni", "pending": "In attesa di me", "mine": "Avviate da me", "done": "Concluse", "all": "Tutte le approvazioni", "withdrawn": "Ritirata", "emptyPending": "Niente aspetta la tua decisione.", "emptyMine": "Invia un’attività in approvazione dal suo menu.", "emptyDone": "Non ci sono ancora approvazioni concluse."}, "groups": {"apply": "Applica gruppo", "save": "Salva come gruppo", "update": "Aggiorna gruppo", "empty": "Nessun gruppo salvato", "summary": "Fasi: {{stages}} · persone: {{people}}"}, "assignments": {"title": "Incarichi", "routeHint": "Le persone a cui affidi le attività sono nel percorso. Spostale di fase se l’ordine conta.", "missing": "Non decidono nel percorso: {{names}}. I loro incarichi restano bozze.", "send": "Invia agli assegnatari", "sent": "Inviato", "returned": "Restituito", "return": "Restituisci", "returnTitle": "Restituisci con un commento", "returnPlaceholder": "Cosa non va…", "after": "Dopo: {{names}}", "accept": "Accetta", "acceptTitle": "Porta sulla tua bacheca", "project": "Progetto", "noProjects": "Non hai un progetto per l’attività. Creane uno.", "accepted": "Accettato"}},
  phases: { all: "Tutte le fasi", none: "Senza fase", allShort: "Tutte", completed: "Completate", create: "Nuova fase", name: "Nome", description: "Descrizione", start: "Inizio", end: "Fine", badDates: "L’inizio non può essere successivo alla fine", color: "Colore", delete: "Elimina fase", deleteConfirm: "Eliminare? Le attività restano", saveError: "Impossibile salvare la fase", assign: "Assegna fase", assignError: "Impossibile cambiare la fase", field: "Fase", edit: "Modifica", complete: "Completa fase", reopen: "Riapri fase", archive: "Archivia", archived: "Archiviata", done: "Completata", progress: "Avanzamento", namePlaceholder: "Nome della fase", createFor: "Crea la fase “{{name}}”", ready: "Fatto" },
  chatEmptyPrompt: "Inizia una conversazione con il tuo team",
  agentChatEmpty: "Lavora a questa attività insieme a {{name}}",
  agentDockTask: "Attività",
  agentDockProject: "Progetto",
  agentDockNoContext: "Nessun contesto",
  agentDockOpen: "Chat con {{name}}",
  agentDockClose: "Chiudi chat",
  agentDockToTab: "Mostra in una scheda dell’attività",
  agentDockFloat: "Apri in finestra mobile",
  agentDockConnectMcp: "Collega Branzy MCP",
  agentMcpChecking: "Verifica di Branzy MCP…",
  agentMcpOk: "Branzy MCP è collegato",
  agentMcpMissing: "Branzy MCP non è aggiunto",
  agentMcpAuth: "Branzy MCP richiede l’accesso",
  agentMcpFailed: "Branzy MCP non risponde",
  agentMcpUnknown: "Impossibile verificare Branzy MCP",
  agentMcpStepsClaude: "Esegui questo comando nel terminale, poi avvia claude, digita /mcp e accedi a Branzy. Quindi premi Aggiorna.",
  agentMcpStepsCodex: "Esegui questi comandi nel terminale, accedi a Branzy nel browser e premi Aggiorna.",
  agentMcpRefresh: "Aggiorna",
  agentMcpGuide: "Istruzioni per Branzy MCP",
  agentBridgeDownload: "Scarica Branzy",
  agentBridgeStepCli: "Controlla che Codex o Claude Code sia installato sul computer.",
  agentBridgeStepInstall: "Installa l’app Branzy e aprila.",
  agentBridgeStepRefresh: "Premi «Aggiorna».",
  agentDockConnect: "Collega agente",
  agentDockNotConnected: "Non collegato",
  agentDockSettings: "Impostazioni agente",
  agentDockBack: "Indietro",
  agentDockConnector: "Connettore",
  agentDockConnectTitle: "Lavora con un agente IA in Branzy",
  agentDockConnectText: "Avvia Branzy Bridge, scegli Claude Code o Codex e collega Branzy MCP.",
  agentAvatarTitle: "Avatar",
  agentAvatarHeading: "Scegli l’avatar dell’agente",
  agentAvatarText: "Sta nella colonna di sinistra e apre questa finestra.",
  agentAvatarRobot: "Robot",
  agentAvatarOwl: "Gufo",
  agentAvatarCube: "Cubo",
  agentBridgeConnected: "Branzy Bridge è collegato",
  agentGeneralChatEmpty: "Chiedi a {{name}} del tuo lavoro",
  agentUserTools: "I miei strumenti Claude",
  agentUserToolsDescription: "Le tue skill, i connettori e Chrome. Le risposte consumano più limite.",
  projectsPage: { title: "Progetti", loading: "Caricamento dei progetti…", error: "Impossibile caricare i progetti.", retry: "Riprova", empty: "Nessun progetto per ora.", unnamed: "Progetto senza titolo", settings: "Impostazioni del progetto", settingsFor: "Impostazioni di {{name}}" },
  "globalSettings": {
    "settingsView": {
      "navigation": {
        "title": "Impostazioni",
        "ariaNav": "Sezioni delle impostazioni",
        "tabs": {
          "profile": "Profilo",
          "notifications": "Notifiche",
          "feedback": "Feedback",
          "legal": "Informazioni legali",
          "subscription": "Abbonamento"
        }
      },
      "actions": {
        "saveProfile": "Salva profilo"
      },
      "errors": {
        "namePartsRequired": "Inserisci nome e cognome",
        "aboutMeTooLong": "La descrizione non può superare i 2000 caratteri",
        "profileSaveFailed": "Impossibile salvare il profilo",
        "passwordChangeFailed": "Errore durante la modifica della password",
        "passwordsNotMatch": "Le password non corrispondono"
      },
      "notifications": {
        "passwordChanged": "Password modificata"
      },
      "logoutModal": {
        "title": "Uscire dall’account?",
        "description": "Vuoi davvero uscire dall’account? Per accedere di nuovo dovrai inserire le tue credenziali.",
        "cancel": "Annulla",
        "confirm": "Sì, esci"
      }
    },
    "feedbackTab": {
      "header": {
        "title": "Feedback",
        "description": "Fai una domanda o segnala un problema direttamente al nostro supporto."
      },
      "support": {
        "name": "Branzy Support",
        "imageAlt": "Assistenza Branzy",
        "writeButton": "Scrivi"
      }
    },
    "profileView": {
      "appearance": {
        "title": "Aspetto",
        "subtitle": "Scegli il tema: chiaro, scuro o automatico (come il sistema).",
        "system": {
          "aria": "Tema di sistema",
          "label": "Come il sistema",
          "description": "Il tema cambia insieme alle impostazioni di sistema"
        },
        "light": {
          "aria": "Tema chiaro",
          "label": "Chiaro",
          "description": "Sfondo bianco, testo scuro"
        },
        "dark": {
          "aria": "Tema scuro",
          "label": "Scuro",
          "description": "Sfondo scuro, testo chiaro"
        }
      },
      "language": {
        "title": "Lingua dell’interfaccia",
        "subtitle": "Scegli la lingua da usare in Branzy.",
        "option": {
          "ru": "Russo",
          "en": "Inglese"
        }
      },
      "profile": {
        "firstNameLabel": "Nome",
        "firstNamePlaceholder": "Nome",
        "secondNameLabel": "Cognome",
        "secondNamePlaceholder": "Cognome",
        "editProfile": "Modifica profilo",
        "saveProfile": "Salva profilo",
        "aboutMePlaceholder": "Raccontaci qualcosa di te",
        "emailChange": {
          "save": "Salva e-mail",
          "edit": "Modifica e-mail"
        },
        "emailVerification": {
          "verified": "Confermato",
          "sentLabel": "E-mail inviata",
          "action": "Conferma",
          "loading": "Caricamento…",
          "sent": "E-mail con il codice inviata",
          "error": "Impossibile inviare l’e-mail con il codice",
          "codeDescription": "Inserisci il codice di 6 cifre inviato a {{email}}.",
          "invalidCode": "Codice errato",
          "cancel": "Annulla"
        }
      },
      "password": {
        "title": "Modifica della password",
        "description": "Per la sicurezza del tuo account, imposta una password sicura.",
        "newPasswordLabel": "Nuova password",
        "repeatPasswordLabel": "Ripeti la password",
        "submitButton": "Cambia password"
      },
      "account": {
        "title": "Account",
        "description": "Gestione ed eliminazione dell’account.",
        "configure": "Configura"
      },
      "logout": {
        "title": "Esci dall’account",
        "action": "Esci"
      }
    },
    "userImage": {
      "accessibility": {
        "avatar": "Avatar dell’utente",
        "preview": "Anteprima"
      },
      "actions": {
        "change": "Cambia immagine",
        "save": "Salva"
      },
      "modal": {
        "title": "Scelta dell’immagine",
        "noImage": "Nessuna immagine selezionata",
        "selectButton": "Scegli immagine"
      },
      "notifications": {
        "uploaded": "Foto del profilo aggiornata"
      }
    },
    "legalTab": {
      "header": {
        "title": "Informazioni legali",
        "subtitle": "I documenti si aprono in una nuova scheda su branzy.app."
      },
      "documents": {
        "privacy": {
          "title": "Informativa sulla privacy",
          "description": "Come raccogliamo, utilizziamo e proteggiamo i tuoi dati personali."
        },
        "terms": {
          "title": "Condizioni d’uso",
          "description": "Regole d’uso della piattaforma Branzy."
        },
        "cookies": {
          "title": "Cookie policy",
          "description": "Quali cookie utilizziamo e perché."
        }
      },
      "analytics": {
        "title": "Cookie analitici",
        "description": "Ci aiutano a migliorare Branzy in base alle statistiche d’uso (Yandex Metrica, Google Analytics). Puoi disattivarli in qualsiasi momento."
      }
    },
    "notificationsTab": {
      "header": {
        "title": "Impostazioni delle notifiche",
        "subtitle": "Scegli i canali da cui vuoi ricevere le notifiche."
      },
      "errors": {
        "load": "Impossibile caricare le impostazioni delle notifiche"
      },
      "work": {
        "title": "Notifiche di lavoro",
        "subtitle": "Attività e riunioni.",
        "mail": {
          "label": "Ricevi le notifiche di lavoro via e-mail",
          "description": "Le e-mail sulle attività arrivano nella tua casella e aprono la pagina giusta con un clic."
        }
      },
      "private": {
        "title": "Notifiche personali",
        "subtitle": "Messaggi privati e gruppi.",
        "mail": {
          "label": "Ricevi le notifiche personali via e-mail",
          "description": "Le e-mail sui messaggi privati e sui gruppi arrivano nella tua casella e aprono la pagina giusta con un clic."
        }
      },
      "sound": {
        "title": "Suono",
        "subtitle": "Segnali acustici all’invio e alla ricezione dei messaggi in questo browser.",
        "label": "Notifiche sonore",
        "description": "Riproduci un suono per i nuovi messaggi."
      }
    },
    "profileActiveIntegrations": {
      "header": {
        "title": "Integrazioni",
        "subtitle": "Connessioni personali del tuo account con servizi esterni."
      },
      "states": {
        "loading": "Caricamento…",
        "empty": "Non ci sono ancora integrazioni personali attive.",
        "active": "Attivo"
      },
      "actions": {
        "add": "Collega altro in Estensioni",
        "disconnect": "Disconnetti"
      },
      "notifications": {
        "disconnected": "Integrazione disconnessa"
      },
      "errors": {
        "disconnect": "Impossibile disconnettere l’integrazione"
      }
    },
    "licenseTabView": {
      "header": {
        "title": "Gestione degli abbonamenti",
        "subtitle": "Scegli un piano personale o di team e gestisci le licenze acquistate."
      },
      "tabs": {
        "my": "Il mio abbonamento",
        "team": "Licenze di team"
      }
    },
    "subscriptionPurchasePage": {
      "navigation": {
        "back": "Indietro"
      }
    },
    "companyPage": {
      "actions": {
        "back": "All’abbonamento"
      },
      "states": {
        "loading": "Caricamento dell’azienda…",
        "error": "Azienda non disponibile"
      },
      "name": {
        "title": "Nome",
        "description": "È il nome con cui l’azienda appare nell’abbonamento.",
        "label": "Nome dell’azienda",
        "save": "Salva"
      },
      "admins": {
        "title": "Responsabili dell’abbonamento",
        "hint": "Aggiungono e rimuovono persone dall’abbonamento e scelgono altri responsabili. Ne deve rimanere almeno uno.",
        "grant": "Nomina",
        "revoke": "Rimuovi"
      },
      "tokens": {
        "title": "Token",
        "hint": "I token permettono al sistema HR dell’azienda di creare e bloccare automaticamente gli account dei dipendenti.",
        "add": "Aggiungi",
        "empty": "Nessun token per ora",
        "issued": "Creato",
        "lastUsed": "Usato",
        "neverUsed": "non ancora usato",
        "reissue": "Rigenera",
        "revoke": "Revoca",
        "types": {
          "scim": "Token SCIM"
        }
      },
      "reveal": {
        "title": "Token SCIM creato",
        "close": "Fatto",
        "warning": "Il token viene mostrato una sola volta. Copialo ora e incollalo nelle impostazioni di Entra ID o Okta.",
        "url": "SCIM Base URL",
        "token": "Secret Token"
      },
      "confirm": {
        "cancel": "Annulla",
        "reissueTitle": "Rigenerare il token?",
        "revokeTitle": "Revocare il token?",
        "reissueText": "Il token precedente smetterà subito di funzionare. Quello nuovo dovrà essere inserito nel sistema HR.",
        "revokeText": "Il sistema HR non potrà più creare né bloccare account finché non crei un nuovo token."
      },
      "notifications": {
        "renamed": "Nome salvato",
        "tokenRevoked": "Token revocato"
      },
      "errors": {
        "rename": "Impossibile salvare il nome",
        "admin": "Impossibile modificare i responsabili",
        "tokenCreate": "Impossibile creare il token",
        "tokenRevoke": "Impossibile revocare il token"
      }
    },
    "subscriptionCompanyPage": {
      "header": {
        "title": "Come si chiama la tua azienda?",
        "hint": "L’abbonamento sarà intestato all’azienda, così potrai gestirlo insieme al tuo team."
      },
      "fields": {
        "companyNamePlaceholder": "Nome dell’azienda"
      },
      "summary": {
        "plan": "Pro per {{count}} utenti",
        "periodYear": "all’anno",
        "periodMonth": "al mese"
      },
      "states": {
        "loading": "Caricamento del piano…",
        "planMissing": "Piano non trovato. Sceglilo di nuovo."
      },
      "actions": {
        "toPlans": "Ai piani",
        "continue": "Vai al pagamento"
      }
    },
    "licensePurchase": {
      "notifications": {
        "success": "Licenza attivata"
      },
      "errors": {
        "unavailable": "Il pagamento al momento non è disponibile. Riprova più tardi.",
        "purchase": "Impossibile attivare la licenza"
      }
    },
    "myLicenseTab": {
      "company": {
        "label": "Azienda",
        "manage": "Impostazioni dell’azienda"
      },
      "header": {
        "title": "Abbonamento",
        "subtitle": "Licenze, membri e rinnovo"
      },
      "states": {
        "loading": "Caricamento dei tuoi abbonamenti…",
        "loadingMembers": "Caricamento dei membri…",
        "empty": "Non hai ancora un abbonamento attivo."
      },
      "license": {
        "team": "Pro",
        "teamPlan": "Piano Pro",
        "seatSummary": "Posti",
        "totalSlots": "Posti totali",
        "seatsInUse": "Posti occupati: {{count}}",
        "personal": "Personal Pro",
        "billingYear": "annuale",
        "billingMonth": "mensile",
        "pricePerYear": "/ anno",
        "pricePerMonth": "/ mese",
        "seats": "{{count}} posti",
        "periodEnds": "Pagato fino al: {{date}}",
        "paidThrough": "Pagato fino al",
        "availableSlots": "Posti liberi",
        "occupiedSeats": "{{used}}/{{total}} posti"
      },
      "status": {
        "pending": "In attesa di pagamento",
        "active": "Attivo",
        "pastDue": "Pagamento richiesto",
        "cancelAtPeriodEnd": "Rinnovo disattivato",
        "expired": "Scaduto",
        "canceled": "Annullato"
      },
      "actions": {
        "updating": "Aggiornamento…",
        "resumeRenewal": "Attiva il rinnovo automatico",
        "cancelRenewal": "Annulla l’abbonamento",
        "cancelHint": "L’accesso resta attivo fino alla fine del periodo pagato",
        "buyLicense": "Acquista una licenza",
        "buyAnotherPackage": "Acquista un altro pacchetto",
        "paymentHistory": "Cronologia dei pagamenti",
        "modifySubscription": "Modifica abbonamento",
        "choosePlan": "Scegli una licenza",
        "addMember": "Aggiungi membro",
        "add": "Aggiungi",
        "removeMember": "Rimuovi dall’abbonamento",
        "closePicker": "Chiudi"
      },
      "notifications": {
        "renewalResumed": "Rinnovo automatico attivato",
        "renewalCanceled": "Rinnovo automatico disattivato",
        "subscriptionModified": "Abbonamento modificato",
        "memberAdded": "Membro aggiunto all’abbonamento",
        "memberRemoved": "Membro rimosso dall’abbonamento"
      },
      "errors": {
        "renewal": "Impossibile modificare il rinnovo automatico",
        "memberAdd": "Impossibile aggiungere il membro",
        "memberRemove": "Impossibile rimuovere il membro",
        "seatsLoad": "Impossibile caricare i posti. Riprova",
        "modifySubscription": "Impossibile modificare l’abbonamento",
        "previewSubscription": "Impossibile calcolare il costo"
      },
      "members": {
        "title": "Membri dell’abbonamento",
        "description": "Gestisci i posti di questa licenza",
        "owner": "Titolare della licenza",
        "assigned": "Questa licenza ti è stata assegnata dal titolare.",
        "pickerTitle": "Cerca una persona da aggiungere"
      },
      "cancelModal": {
        "title": "Annullare l’abbonamento?",
        "description": "Il rinnovo automatico verrà disattivato. I membri mantengono l’accesso fino alla fine del periodo pagato.",
        "cancel": "Non annullare",
        "confirm": "Annulla l’abbonamento",
        "confirming": "Annullamento…"
      },
      "memberRemoveModal": {
        "title": "Rimuovere il membro?",
        "description": "{{name}} perderà l’accesso all’abbonamento.",
        "cancel": "Annulla",
        "confirm": "Rimuovi dall’abbonamento",
        "removing": "Rimozione…"
      },
      "paymentHistory": {
        "title": "Cronologia dei pagamenti",
        "close": "Chiudi",
        "loading": "Caricamento dei pagamenti…",
        "empty": "Nessun pagamento per ora",
        "error": "Impossibile caricare la cronologia dei pagamenti",
        "status": {
          "succeeded": "Riuscito",
          "failed": "Non riuscito"
        }
      },
      "modifyModal": {
        "title": "Modifica abbonamento",
        "description": "Scegli la dimensione di Pro. Il periodo di pagamento resterà invariato.",
        "cancel": "Annulla",
        "confirm": "Applica modifiche",
        "saving": "Salvataggio…",
        "loading": "Caricamento dei pacchetti…",
        "calculating": "Calcolo del costo…",
        "loadError": "Impossibile caricare i pacchetti",
        "package": "Pacchetto",
        "assignedSeats": "Posti attualmente occupati: {{count}}",
        "currentPeriod": "Supplemento per il periodo corrente",
        "nextPeriod": "Pagamento dal periodo successivo",
        "remainingDays": "Proporzionale ai {{count}} giorni rimanenti",
        "fullPrice": "Costo totale del pacchetto scelto",
        "shrinkBlocked": "Non è possibile ridurre il pacchetto finché i posti occupati dagli utenti non vengono liberati."
      }
    },
    "subscriptionModification": {
      "title": "Modifica Pro",
      "subtitle": "Modifica il numero di posti e vedi subito il costo.",
      "billing": {
        "year": "annuale",
        "month": "mensile"
      },
      "actions": {
        "back": "All’abbonamento",
        "save": "Applica modifiche",
        "saving": "Salvataggio…"
      },
      "states": {
        "loading": "Caricamento dell’abbonamento…",
        "calculating": "Calcolo del costo…"
      },
      "errors": {
        "load": "Impossibile caricare l’abbonamento",
        "preview": "Impossibile calcolare il costo",
        "save": "Impossibile modificare l’abbonamento"
      },
      "notifications": {
        "saved": "Abbonamento modificato"
      },
      "package": {
        "label": "Nuovo pacchetto",
        "occupied": "Posti occupati: {{count}}",
        "shrinkBlocked": "Prima di ridurre, libera i posti occupati dagli utenti."
      },
      "prices": {
        "current": "Supplemento per il periodo corrente",
        "next": "Pagamento dal periodo successivo",
        "discount": "Importo dello sconto",
        "discountAmount": "Sconto {{amount}}",
        "remaining": "Proporzionale ai {{count}} giorni rimanenti",
        "full": "Costo totale del pacchetto scelto",
        "discountPercent": "Sconto del {{count}}% sul periodo successivo",
        "noDiscount": "Per il pacchetto scelto non è previsto alcuno sconto"
      }
    },
    "subscriptionPayments": {
      "title": "Cronologia dei pagamenti",
      "subtitle": "Operazioni riuscite e non riuscite di questo abbonamento.",
      "actions": {
        "back": "All’abbonamento"
      },
      "states": {
        "loading": "Caricamento dei pagamenti…",
        "error": "Impossibile caricare la cronologia dei pagamenti",
        "empty": "Nessun pagamento per ora"
      },
      "status": {
        "succeeded": "Riuscito",
        "failed": "Non riuscito"
      }
    },
    "deleteAccountPage": {
      "navigation": {
        "back": "Torna al profilo"
      },
      "header": {
        "title": "Eliminazione dell’account",
        "warning": "L’eliminazione dell’account è irreversibile. Perderai l’accesso su tutti i dispositivi. Una nuova registrazione non ripristinerà i tuoi dati."
      },
      "states": {
        "loading": "Verifica dei dati collegati…"
      },
      "actions": {
        "retry": "Riprova",
        "sendCode": "Invia codice",
        "resend": "Invia di nuovo il codice",
        "sending": "Invio…",
        "submit": "Elimina account",
        "deleting": "Rimozione…"
      },
      "data": {
        "removed": "Cosa verrà eliminato",
        "personalData": "Dati personali del profilo, avatar, metodi di accesso, sottoscrizioni push e integrazioni personali.",
        "summary": "Progetti senza altri membri: {{projects}}. Attività: {{tasks}}. Anche i loro messaggi e allegati verranno eliminati.",
        "retained": "Cosa verrà conservato",
        "sharedData": "I progetti con altri membri, le relative attività e file resteranno invariati. Le chat indipendenti, i messaggi e le riunioni verranno conservati. Nella cronologia apparirai come utente eliminato. La proprietà dei progetti condivisi non viene trasferita automaticamente."
      },
      "confirmation": {
        "password": "Password attuale",
        "emailHint": "Conferma l’eliminazione con il codice inviato all’e-mail verificata dell’account.",
        "codeSent": "Codice inviato. È valido per 10 minuti.",
        "code": "Codice dell’e-mail",
        "verifyEmail": "Prima conferma l’e-mail nel profilo o imposta una password. Poi torna a questa pagina.",
        "confirmation": "Digita DELETE per confermare l’eliminazione"
      },
      "errors": {
        "loadFailed": "Impossibile ottenere l’elenco dei dati. Riprova.",
        "rateLimited": "Troppi tentativi. Riprova più tardi.",
        "codeFailed": "Impossibile inviare il codice. Controlla la conferma dell’e-mail e riprova.",
        "previewChanged": "I dati sono cambiati. Controlla l’elenco aggiornato e conferma di nuovo l’eliminazione.",
        "invalidConfirmation": "Password o codice errati, oppure il codice è scaduto.",
        "deleteFailed": "Impossibile confermare l’eliminazione. Controlla la connessione e riprova."
      }
    }
  },
  "auth": {
    desktop: {
      title: "Accedi a Branzy",
      subtitle: "Apriremo il browser per l’accesso, poi tornerai qui.",
      button: "Accedi con il browser",
      waiting: "In attesa dell’accesso nel browser…",
      failed: "Accesso non riuscito. Riprova.",
    },
    desktopApprove: {
      title: "Accedi all’app Branzy",
      as: "Consenti all’app di accedere al tuo account",
      allow: "Consenti",
      deny: "Annulla",
      done: "Fatto. Puoi tornare all’app.",
      invalid: "Questo link di accesso non è valido o è scaduto. Avvia di nuovo l’accesso dall’app.",
    },
    "emailCode": {
      "fields": {
        "code": "Codice di conferma dell’e-mail",
        "digit": "Cifra {{count}}"
      },
      "actions": {
        "resend": "Invia di nuovo il codice",
        "resendIn": "Nuovo invio tra {{seconds}} s"
      },
      "states": {
        "resending": "Invio…"
      }
    },
    "authMethodsScreen": {
      "actions": {
        "submit": "Accedi",
        "emailConfirm": "Hai dimenticato la password?",
        "signUp": "Registrazione gratuita",
        "or": "oppure"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "tu@esempio.it",
        "password": "Password",
        "passwordPlaceholder": "Inserisci la password"
      },
      "states": {
        "loading": "Caricamento…"
      },
      "accessibility": {
        "googleLogin": "Accedi con Google"
      },
      "account": {
        "noAccount": "Non hai ancora un account?"
      },
      "header": {
        "title": "Trasforma la comunicazione in risultati",
        "description": "Progetti, attività e riunioni: tutto in un unico posto."
      }
    },
    "termsAgreement": {
      "title": "Benvenuto in Branzy",
      "description": "Prima di iniziare, leggi i documenti legali e accettali.",
      "accept": "Accetto e continuo",
      "prefix": "Continuando, accetto i ",
      "terms": "Condizioni d’uso",
      "connector": " e l’",
      "privacy": "Informativa sulla privacy"
    },
    "emailConfirmLoginScreen": {
      "actions": {
        "back": "Indietro",
        "submit": "Invia codice"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "Inserisci la tua e-mail"
      },
      "header": {
        "title": "Accesso con conferma via e-mail",
        "description": "Ti invieremo un codice per accedere senza password.",
        "codeDescription": "Inserisci il codice di 6 cifre inviato a {{email}}."
      },
      "notifications": {
        "invalidEmail": "Inserisci un’e-mail valida",
        "invalidCode": "Codice errato",
        "restoreError": "Impossibile inviare l’e-mail. Riprova più tardi",
        "accountNotFound": "Nessun account trovato con questa e-mail"
      }
    },
    "googleNameScreen": {
      "actions": {
        "back": "Indietro",
        "submit": "Registrati"
      },
      "fields": {
        "firstName": "Nome",
        "firstNamePlaceholder": "Inserisci il tuo nome",
        "secondName": "Cognome",
        "secondNamePlaceholder": "Inserisci il tuo cognome"
      },
      "header": {
        "title": "Come ti chiami?",
        "description": "Inserisci nome e cognome, così gli altri utenti sapranno con chi stanno parlando.",
        "descriptionWithEmail": "L’account {{email}} non esiste ancora. Inserisci nome e cognome per completare la registrazione."
      },
      "errors": {
        "namePartsRequired": "Inserisci nome e cognome",
        "nameTooLong": "Nome e cognome non possono superare i 50 caratteri ciascuno"
      },
      "states": {
        "submitting": "Registrazione…"
      }
    },
    "signUpScreen": {
      "actions": {
        "back": "Indietro",
        "backToLogin": "Torna all’accesso",
        "continue": "Continua",
        "submit": "Registrati",
        "next": "Avanti",
        "choosePhoto": "Scegli foto",
        "skip": "Salta"
      },
      "notifications": {
        "codeSent": "Abbiamo inviato un codice di 6 cifre alla tua e-mail"
      },
      "fields": {
        "email": "E-mail",
        "emailPlaceholder": "tu@esempio.it",
        "password": "Password",
        "passwordPlaceholder": "Crea una password",
        "passwordRepeat": "Ripeti la password",
        "passwordRepeatPlaceholder": "Ripeti la password",
        "firstName": "Nome",
        "firstNamePlaceholder": "Inserisci il tuo nome",
        "secondName": "Cognome",
        "secondNamePlaceholder": "Inserisci il tuo cognome"
      },
      "header": {
        "title": "Registrazione rapida",
        "codeDescription": "Inserisci il codice di 6 cifre inviato a {{email}}.",
        "description": "Crea un account Branzy con la tua e-mail per passare subito alle attività e alle bacheche.",
        "passwordDescription": "Crea una password per il tuo account.",
        "nameDescription": "Inserisci nome e cognome, così gli altri utenti sapranno con chi stanno parlando.",
        "avatarTitle": "Aggiungi una foto del profilo",
        "avatarDescription": "Così i colleghi ti riconosceranno più facilmente. Potrai sempre cambiarla in seguito."
      },
      "success": {
        "title": "Grazie per esserti registrato su Branzy!",
        "description": "Esplora attività e riunioni per orientarti più in fretta e scoprire tutte le funzioni dell’app."
      },
      "captcha": {
        "hint": "Conferma di non essere un robot.",
        "sitekeyMissing": "reCAPTCHA non è configurato."
      },
      "errors": {
        "invalidEmail": "Inserisci un’e-mail valida",
        "nameRequired": "Inserisci il tuo nome",
        "namePartsRequired": "Inserisci nome e cognome",
        "nameTooLong": "Nome e cognome non possono superare i 50 caratteri ciascuno",
        "passwordTooShort": "La password deve contenere almeno 6 caratteri",
        "passwordsMismatch": "Le password inserite non coincidono",
        "requestFailed": "Errore durante la registrazione",
        "avatarUploadFailed": "Impossibile caricare la foto",
        "termsRequired": "Accetta le Condizioni d’uso per continuare"
      },
      "states": {
        "submitting": "Registrazione…"
      }
    },
    "logoutScreen": {
      "states": {
        "inProgress": "…Uscita da Branzy"
      }
    },
    "loginView": {
      "notifications": {
        "authorized": "Accesso effettuato",
        "profileLoadFailed": "Impossibile caricare il profilo dopo l’accesso",
        "invalidCredentials": "E-mail o password errate",
        "serverUnavailable": "Server non disponibile. Riprova più tardi.",
        "termsRequired": "Accetta le Condizioni d’uso per continuare"
      },
      "accessibility": {
        "logo": "Branzy"
      }
    },
    "authLanguageSwitcher": {
      "accessibility": {
        "label": "Lingua dell’interfaccia"
      }
    }
  },
  "messenger": {
    "settings": {"privateChat": {"actions": {"share": "Condividi"}}, "shareContact": {"title": "Condividi contatto", "send": "Invia", "success": "Contatto inviato", "error": "Impossibile inviare il contatto. Premi «Invia» per riprovare."}},
    "soundBar": {
      "actions": {
        "cancel": "Annulla registrazione",
        "stopAndSend": "Interrompi e invia la registrazione"
      },
      "states": {
        "sending": "Invio…",
        "starting": "Avvio…",
        "sendingVoice": "Invio del messaggio vocale",
        "loading": "Caricamento…"
      }
    },
    "slashCommandPopover": {
      "header": {
        "title": "Comandi"
      },
      "actions": {
        "settings": "Impostazioni"
      },
      "commands": {
        "task": {
          "label": "Attività",
          "description": "Crea e assegna un’attività"
        },
        "meeting": {
          "label": "Riunione",
          "description": "Pianifica una riunione"
        },
        "call": {
          "label": "Chiamata",
          "description": "Avvia una videochiamata o una chiamata audio in questa chat"
        },
        "gdrive": {
          "label": "Google Drive",
          "description": "Carica un file su Google Drive e condividilo"
        },
        "yadisk": {
          "label": "Yandex Disk",
          "description": "Carica un file su Yandex Disk e condividilo"
        },
        "dropbox": {
          "label": "Dropbox",
          "description": "Carica un file su Dropbox e condividilo"
        },
        "find": {
          "label": "Trova attività",
          "description": "Trova un’attività sulla bacheca e pubblicala nel canale"
        }
      }
    },
    "inviteToast": {
      "header": {
        "title": "Invito a un progetto"
      },
      "states": {
        "invitedBy": "Invitato da {{name}}",
        "acceptError": "Impossibile accettare l’invito",
        "declineError": "Impossibile rifiutare l’invito"
      },
      "actions": {
        "dismiss": "Nascondi invito",
        "decline": "Rifiuta",
        "accept": "Accetta"
      }
    },
    "chatComposer": {
      "actions": {
        "commands": "Comandi",
        "emoji": "Emoji",
        "stickers": "Sticker",
        "attachFile": "Allega file",
        "voiceRecording": "Registrazione audio"
      }
    },
    "widgets": {
      "callCard": {
        "header": {
          "call": "Chiamata",
          "callNow": "Chiamata · ora",
          "videoCall": "Videochiamata"
        },
        "states": {
          "expired": "La chiamata è scaduta",
          "ended": "Chiamata terminata",
          "active": "Chiamata in corso · {{participants}}",
          "empty": "Chiamata avviata — nessuno nella stanza",
          "public": "Aperta agli esterni"
        },
        "participants": {
          "one": "{{count}} partecipante",
          "few": "{{count}} partecipanti",
          "many": "{{count}} partecipanti"
        },
        "duration": {
          "hours": "{{hours}} h {{minutes}} min",
          "minutes": "{{count}} min",
          "seconds": "{{count}} s"
        },
        "actions": {
          "unavailable": "Chiamata non disponibile",
          "return": "Torna alla chiamata",
          "join": "Partecipa"
        }
      },
      "meetingCard": {
        "header": {
          "title": "Riunione"
        },
        "actions": {
          "open": "Apri →"
        }
      },
      "meetingWidget": {
        "currentUser": "Io",
        "header": {
          "title": "Riunione"
        },
        "fields": {
          "titlePlaceholder": "Argomento della riunione",
          "dateTime": "Data e ora della riunione",
          "call": "Chiamata",
          "description": "Descrizione",
          "descriptionPlaceholder": "Descrizione"
        },
        "durations": {
          "fifteenMinutes": "15 min",
          "thirtyMinutes": "30 min",
          "oneHour": "1 ora",
          "twoHours": "2 ore"
        },
        "conference": {
          "branzy": "Conferenza Branzy",
          "external": "Videoconferenza esterna"
        },
        "participants": {
          "one": "{{count}} partecipante",
          "many": "{{count}} partecipanti"
        },
        "actions": {
          "close": "Chiudi",
          "join": "Connettiti",
          "openLink": "Apri link",
          "removeConference": "Rimuovi conferenza",
          "cancel": "Annulla",
          "create": "Crea riunione",
          "save": "Salva"
        },
        "states": {
          "createError": "Impossibile creare la riunione",
          "creating": "Creazione…"
        },
        "modal": {
          "startTitle": "Inizio della riunione"
        }
      },
      "findTaskWidget": {
        "header": {
          "title": "Trova attività"
        },
        "fields": {
          "searchPlaceholder": "Inserisci il nome dell’attività"
        },
        "actions": {
          "close": "Chiudi",
          "cancel": "Annulla",
          "publish": "Pubblica nel canale"
        }
      },
      "htmlCard": {
        "header": {
          "title": "E-mail"
        },
        "actions": {
          "openInGmail": "Apri in Gmail",
          "expand": "Espandi",
          "collapse": "Comprimi"
        },
        "states": {
          "truncated": "L’e-mail non è mostrata per intero"
        }
      },
      "contactCard": {
        "header": {
          "title": "Contatto"
        },
        "actions": {
          "openProfile": "Apri profilo"
        }
      },
      "taskCard": {
        "header": {
          "title": "Attività"
        },
        "fields": {
          "assignee": "Assegnatario",
          "dueDate": "Scadenza",
          "priority": "Priorità"
        },
        "priority": {
          "low": "Standard",
          "medium": "Media",
          "high": "Alta",
          "critical": "Critica"
        },
        "actions": {
          "open": "Apri →"
        }
      },
      "taskWidget": {
        "header": {
          "title": "Attività"
        },
        "fields": {
          "titlePlaceholder": "Nome dell’attività",
          "project": "Progetto",
          "column": "Colonna",
          "participants": "Partecipanti"
        },
        "states": {
          "noProject": "Non selezionato",
          "firstColumn": "Primo stato",
          "failedAllSubscribers": "Impossibile aggiungere i partecipanti all’attività",
          "failedSubscribers": "Impossibile aggiungere partecipanti: {{count}}"
        },
        "actions": {
          "close": "Chiudi",
          "addParticipant": "Aggiungi membro",
          "cancel": "Annulla",
          "create": "Crea attività"
        }
      }
    }
  },
  "meetings": {
    "meetingsView": {
      "header": {
        "title": "Calendario"
      }
    },
    "colorPicker": {
      "label": "Colore della riunione",
      "default": "Predefinito",
      "colors": {
        "red": "Tramonto",
        "orange": "Brace",
        "amber": "Sabbia",
        "green": "Prato",
        "teal": "Laguna",
        "blue": "Cielo",
        "violet": "Crepuscolo",
        "pink": "Rosa"
      }
    },
    "meetingView": {
      "accessibility": {
        "close": "Chiudi riunione",
        "save": "Salva modifiche",
        "saveTitle": "Salva titolo",
        "settings": "Impostazioni della riunione"
      },
      "fields": {
        "titlePlaceholder": "Argomento della riunione",
        "description": "Descrizione",
        "descriptionEmpty": "Ancora nessuna descrizione — clicca per aggiungerla",
        "members": "Partecipanti",
        "durationChange": "clicca per modificare"
      },
      "rsvp": {
        "title": "La tua risposta",
        "accept": "Parteciperò",
        "decline": "Non potrò"
      },
      "tabs": {
        "join": "Connessione",
        "participants": "Partecipanti",
        "summary": "Riepilogo",
        "transcript": "Trascrizione",
        "description": "Descrizione"
      },
      "organizer": "Organizzatore",
      "status": {
        "accepted": "Parteciperà",
        "declined": "Non potrà",
        "pending": "Nessuna risposta"
      },
      "emptyMembers": "Nessun partecipante",
      "actions": {
        "save": "Salva",
        "cancelMeeting": "Annulla riunione",
        "copy": "Copia link",
        "delete": "Rimuovi videoconferenza"
      },
      "cancel": {
        "confirm": "Annullare la riunione? Questa azione non può essere annullata."
      },
      "unsavedChanges": {
        "confirm": "Salvare le modifiche alla riunione?"
      },
      "modal": {
        "dateTime": "Data e ora della riunione",
        "duration": "Durata"
      },
      "durations": {
        "minutes": "{{count}} min",
        "hour": "{{count}} h",
        "hoursMinutes": "{{hours}} h {{minutes}} min"
      },
      "errors": {
        "load": "Impossibile caricare la riunione",
        "save": "Impossibile salvare le modifiche",
        "delete": "Impossibile eliminare la riunione",
        "respond": "Impossibile inviare la risposta",
        "externalAccess": "Impossibile aprire l’accesso ai partecipanti esterni"
      },
      "sendToChat": {
        "menuItem": "Invia nella chat",
        "title": "Invia la riunione nella chat"
      },
      "recurrence": {
        "menu": {
          "item": "Ricorrenza"
        },
        "errors": {
          "createFailed": "Impossibile creare le riunioni ricorrenti"
        }
      }
    },
    "proposals": {
      "title": "Suggerimenti",
      "decisions": "Decisioni",
      "preparing": "Il riepilogo della riunione è in preparazione…",
      "failed": "Impossibile analizzare la trascrizione.",
      "empty": "Nessun suggerimento per questa riunione.",
      "createdIn": "Creato in",
      "project": "Progetto:",
      "changeProject": "Cambia",
      "agreed": "Concordato di fare",
      "directives": "Incarichi senza conferma",
      "directivesHint": "Nessuno li ha confermati nella conversazione. Verifica che siano tuoi.",
      "noteTasks": "Attività",
      "noteTasksHint": "Create in Le mie attività",
      "calls": "Chiamate",
      "creating": "Creazione…",
      "acceptAll": "Accetta tutti ({{count}})",
      "accept": "Accetta",
      "okAlreadyCreated": "Ok, già creato",
      "dismiss": "Ignora",
      "restore": "Ripristina",
      "created": "Creato",
      "create": "Crea",
      "chooseProject": "Scegli un progetto",
      "onlyForYou": "solo per te",
      "dueDate": "fino al {{date}}",
      "assignee": "assegnatario: {{names}}",
      "kind": {
        "task": "Attività",
        "meeting": "Riunione",
        "reminder": "Promemoria"
      },
      "errors": {
        "action": "Impossibile eseguire l’azione"
      }
    },
    "meetingConferenceSection": {
      "ended": "La riunione è terminata",
      "title": "Videoconferenza",
      "join": "Connettiti",
      "openLink": "Partecipa alla chiamata",
      "add": "Aggiungi",
      "copy": "Copia link",
      "delete": "Rimuovi videoconferenza",
      "saveError": "Impossibile salvare il link"
    },
    "callRecording": {
      "rowReady": "{{duration}} · trascrizione pronta",
      "rowReadyMany": "Registrazioni: {{count}} · {{duration}} · trascrizione pronta",
      "rowProcessing": "Elaborazione…",
      "rowFailed": "Impossibile elaborare la registrazione",
      "button": "Registrazione della chiamata",
      "processing": "Registrazione della chiamata · in elaborazione",
      "failed": "Registrazione della chiamata · errore di elaborazione",
      "endedNoRecording": "La chiamata è terminata, nessuna registrazione",
      "title": "Registrazione della chiamata",
      "close": "Chiudi",
      "loading": "Caricamento della registrazione…",
      "noAccess": "Nessun accesso alla registrazione di questa chiamata",
      "notReady": "La registrazione è ancora in elaborazione",
      "loadError": "Impossibile caricare la registrazione",
      "audioMissing": "L’audio della registrazione non è disponibile",
      "part": "Registrazione {{n}}",
      "participants": "Partecipanti",
      "transcript": "Trascrizione",
      "empty": "Nessun parlato riconosciuto nella registrazione",
      "follow": "Vai all’intervento corrente",
      "play": "Riproduci",
      "pause": "Pausa",
      "guest": "ospite",
      "speed": "Velocità"
    },
    "conferenceMenuButton": {
      "addTitle": "Aggiungi videoconferenza",
      "conference": "Conferenza",
      "defaultTopic": "Riunione in Branzy"
    },
    "callAccessToggle": {
      "publicLabel": "Apri l’accesso agli utenti esterni",
      "externalParticipants": "Consenti partecipanti esterni",
      "externalDescription": "Chiunque abbia il link entrerà nella chiamata senza un account Branzy e sarà contrassegnato come ospite.",
      "publicInfo": "Aperta ai partecipanti esterni",
      "changeError": "Impossibile modificare l’accesso alla chiamata"
    },
    "copyIconButton": {
      "copy": "Copia",
      "copied": "Copiato"
    },
    "meetingParticipantsTable": {
      "currentUser": "Io",
      "defaultMeeting": "Riunione",
      "fields": {
        "members": "Partecipanti"
      },
      "schedule": {
        "current": "Riunione corrente",
        "new": "Nuova riunione",
        "unavailable": "Calendario non disponibile"
      },
      "accessibility": {
        "removeMember": "Rimuovi partecipante",
        "removeEmail": "Rimuovi {{email}}"
      },
      "actions": {
        "addMember": "Aggiungi membro"
      },
      "remove": {
        "title": "Rimuovere il membro?",
        "confirm": "Conferma"
      }
    },
    "durations": {
      "fifteen": "15 min",
      "thirty": "30 min",
      "oneHour": "1 ora",
      "twoHours": "2 ore",
      "threeHours": "3 ore",
      "oneDay": "1 giorno"
    },
    "meetingRecurrenceModal": {
      "header": {
        "title": "Ricorrenza"
      },
      "actions": {
        "create": "Crea",
        "saving": "Creazione…"
      },
      "period": {
        "label": "Prolunga di",
        "value": "{{count}} mesi",
        "accessibility": "Periodo di ricorrenza in mesi"
      },
      "frequency": {
        "label": "Ogni",
        "week": "settimana",
        "twoWeeks": "2 settimane",
        "month": "mese"
      }
    },
    "meetingDeleteModal": {
      "header": {
        "title": "Annullare la riunione?"
      },
      "description": "Questa azione non può essere annullata.",
      "actions": {
        "confirm": "Annulla riunione",
        "deleting": "Annullamento…"
      },
      "series": {
        "following": "Elimina tutte le riunioni successive"
      }
    }
  },
  "project": {
    socket: { status: { noConnection: "In attesa di connessione", serverNotResponding: "Il server non risponde", emitError: "Invio non riuscito. Riprova.", reauthRequired: "Sessione scaduta. Accedi di nuovo." } },
    "column": { "editor": { "edit": "Modifica stato", "name": "Nome dello stato", "delete": "Elimina", "confirmDelete": "Sì, elimina", "cancel": "Annulla", "notEmpty": "Prima sposta o elimina le attività" } },
    "shell": { "filter": "Filtro", "clearFilter": "Rimuovi filtro", "notifications": "Notifiche", "moveToColumn": "Cambia stato", "bulkStageError": "Impossibile aggiornare alcune attività. Riprova.", "deleting": "Eliminazione", "moving": "Spostamento", "updating": "Aggiornamento" },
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
      "settings": "Impostazioni",
      "open": "Menu del progetto"
    },
    "task": {
      "header": {
        "addDueDate": "Aggiungi scadenza",
        "noDueDate": "Nessuna scadenza",
        "dueBy": "Entro il {{date}}",
        "changeStatus": "Cambia stato",
        "statusProgress": "Avanzamento dell’attività",
        "completeStage": "Completa lo stato corrente",
        "reopenStage": "Rimetti lo stato in lavorazione",
        "countdown": {
          "remaining": {
            "one": "Manca {{count}} giorno",
            "few": "Mancano {{count}} giorni",
            "many": "Mancano {{count}} giorni"
          },
          "overdue": {
            "one": "{{count}} giorno di ritardo",
            "few": "{{count}} giorni di ritardo",
            "many": "{{count}} giorni di ritardo"
          }
        }
      },
      "priority": {
        "selectTitle": "Scegli priorità",
        "modal": {
          "title": "Priorità",
          "submit": "Scegli"
        },
        "low": {
          "label": "Standard",
          "description": "Ritmo di lavoro normale"
        },
        "medium": {
          "label": "Media",
          "description": "Richiede attenzione"
        },
        "high": {
          "label": "Alta",
          "description": "Da fare per prima"
        },
        "critical": {
          "label": "Critica",
          "description": "Richiede attenzione immediata"
        }
      },
      "messages": {
        "forward": "Inoltra",
        "forwardTitle": "Inoltra messaggio",
        "forwardSend": "Invia",
        "forwarded": "Messaggio inoltrato",
        "forwardError": "Impossibile inoltrare il messaggio",
        "forwardedLabel": "Messaggio inoltrato",
        "viaAgent": "agente",
        "translation": {
          "title": "Traduci i messaggi",
          "menuOn": "Traduzione: {{language}}",
          "off": "Disattivata",
          "readingIn": "Leggo in: {{language}}",
          "pickerTitle": "Leggi questa chat in…",
          "hint": "I messaggi degli altri partecipanti verranno tradotti in questa lingua. I tuoi messaggi li scrivi come sempre.",
          "auto": "Auto",
          "chooseTarget": "Traduci in…",
          "close": "Disattiva la traduzione",
          "from": "Traduci da",
          "to": "Traduci in",
          "fromPickerTitle": "Lingua originale",
          "toPickerTitle": "Traduci in",
          "saveError": "Impossibile cambiare la lingua di traduzione",
          "translateMessage": "Traduci",
          "translating": "Traduzione…",
          "failedRetry": "Traduzione non riuscita · Riprova",
          "showOriginal": "Tradotto · Mostra originale",
          "showTranslation": "Mostra traduzione"
        }
      },
      "date": {
        "relative": {
          "afterTomorrow": "Dopodomani",
          "tomorrow": "Domani",
          "today": "Oggi",
          "yesterday": "Ieri",
          "overdue": "Scaduta"
        },
        "progress": {
          "summary": "Trascorsi: {{elapsed}} g · Rimanenti: {{remaining}} g",
          "overdue": "In ritardo: {{count}} g"
        }
      },
      "changes": {
        "noDate": "—",
        "createdLabel": "Creata",
        "spentTitle": "Tempo per stato",
        "infoTitle": "Informazioni"
      },
      "subscribers": {
        "sectionTitle": "Partecipanti",
        "addParticipantTooltip": "Aggiungi membro",
        "addToTaskTitle": "Aggiungi all’attività",
        "outsideTitle": "Fuori da questo progetto",
        "needsApproval": "Richiede approvazione",
        "onApproval": "In approvazione",
        "approvedAssignment": "Approvato",
        "searchPlaceholder": "Cerca nel team",
        "addButton": "Aggiungi",
        "addedBadge": "Aggiunto",
        "notFoundDescription": "Impossibile trovare l’utente in questo progetto. Puoi invitarlo dalle impostazioni del progetto.",
        "inviteUser": "Invita al progetto",
        "message": "Messaggio",
        "messageTooltip": "Scrivi un messaggio",
        "actionsTooltip": "Azioni",
        "responsible": "Responsabile",
        "assignResponsible": "Nomina responsabile",
        "removeResponsible": "Rimuovi la responsabilità",
        "removeFromTaskButton": "Rimuovi dall’attività",
        "empty": "Nessun partecipante"
      }
    },
    "board": {
      "card": {
        "dueDate": {
          "inDays": "Tra {{count}} g"
        }
      }
    },
    "settings": {
      "pageTitle": "Impostazioni del progetto",
      "title": "Impostazioni",
      "nav": {
        "ariaLabel": "Sezioni delle impostazioni"
      },
      "tabs": {
        "general": "Generale",
        "team": "Team",
        "notifications": "Notifiche",
        "access": "Accesso"
      },
      "general": {
        "projectName": {
          "label": "Nome del progetto",
          "placeholder": "Nome del progetto",
          "save": "Salva",
          "edit": "Modifica"
        },
        "deleteProject": {
          "title": "Elimina progetto",
          "description": "Il progetto scomparirà subito dagli elenchi di tutti gli utenti. Dopo 30 giorni verrà eliminato definitivamente e non sarà possibile ripristinarlo.",
          "button": "Elimina progetto",
          "errors": {
            "default": "Impossibile eliminare il progetto"
          },
          "modal": {
            "title": "Conferma l’eliminazione del progetto",
            "cancel": "Annulla",
            "pending": "Eliminazione…",
            "confirm": "Conferma eliminazione",
            "description": "Questa azione è irreversibile. Per confermare, digita il nome esatto del progetto.",
            "inputHint": "Digita il nome del progetto: {{projectName}}",
            "inputPlaceholder": "Nome del progetto"
          }
        },
        "exit": {
          "title": "Esci dal progetto",
          "description": "Dopo l’uscita, le attività e le notifiche del progetto non saranno più disponibili per te. Per tornare ad accedere alla bacheca servirà un invito da parte di un membro del progetto.",
          "button": "Esci dal progetto",
          "modal": {
            "title": "Esci dal progetto",
            "cancel": "Annulla",
            "confirm": "Sì, esci dal progetto",
            "description": "Dopo l’uscita, le attività e le notifiche del progetto non saranno più disponibili per te. Per tornare ad accedere alla bacheca servirà un invito da parte di un membro del progetto."
          }
        },
        "projectImage": {
          "imageModalTitle": "Scelta dell’immagine",
          "imageChooseButton": "Scegli immagine",
          "imageCloseButton": "Chiudi",
          "imageSaveButton": "Salva"
        }
      },
      "notifications": {
        "title": "Impostazioni delle notifiche degli eventi via e-mail",
        "upcomingTasks": {
          "label": "Avvisa se la scadenza di un’attività è domani",
          "description": "La notifica viene inviata a tutti i partecipanti all’attività via push e/o e-mail, in base alle loro impostazioni personali di notifica."
        },
        "todaysTasks": {
          "label": "Avvisa se la scadenza di un’attività è oggi",
          "description": "La notifica viene inviata a tutti i partecipanti all’attività via push e/o e-mail, in base alle loro impostazioni personali di notifica."
        },
        "expiredTasks": {
          "label": "Avvisa sulle attività scadute",
          "description": "La notifica viene inviata a tutti i partecipanti all’attività via push e/o e-mail, in base alle loro impostazioni personali di notifica."
        }
      },
      "team": {
        "title": "Team del progetto",
        "actions": {
          "invite": "Invita"
        },
        "search": {
          "placeholder": "Trova utente per e-mail"
        },
        "empty": "Questo progetto non ha ancora membri…",
        "invite": "Invita al progetto",
        "errors": {
          "inviteError": "Errore di invito"
        },
        "group": {
          "disconnected": "Team scollegato, le persone restano nel gruppo",
          "hint": "I membri del team entrano subito nel gruppo. Finché il team è collegato, le modifiche ai suoi membri si ripetono nel gruppo."
        },
        "sections": { "teams": "Team", "users": "Utenti" },
        "linked": {
          "disconnect": "Scollega team",
          "disconnected": "Team scollegato, le persone restano nel progetto",
          "updated": "Permessi del team aggiornati",
          "error": "Impossibile modificare il team",
          "permissionsHint": "Le modifiche si applicano a tutti i membri del team in questo progetto e sostituiscono i loro permessi personali."
        },
        "modal": {
          "title": "Invita membro",
          "pickTitle": "Cerca una persona da invitare",
          "alreadyInProject": "L’utente è già nel progetto",
          "changeTarget": "Modifica selezione",
          tabs: { users: "Utenti", teams: "Team" },
          teams: {
            sent: "Inviti inviati: {{count}}",
            added: "Aggiunti al progetto: {{count}}",
            nobody: "Team collegato, tutti i membri sono già nel progetto",
            description: "I membri del team entrano subito nel progetto con questi permessi. Finché il team è collegato, le modifiche ai suoi membri vengono ripetute nel progetto.",
            empty: "Non fai ancora parte di nessun team",
          },
          "permissionsLabel": "Permessi dell’utente",
          "lookup": {
            "notFoundDescription": "L’utente non è registrato su Branzy — invieremo un’e-mail con l’invito a registrarsi. Dopo la registrazione potrà accettare l’invito al progetto.",
            "foundDescription": "A questo utente verrà inviato un invito.",
            "selectedDescription": "Gli inviti con questi permessi saranno inviati a tutti i selezionati."
          },
          "actions": {
            "close": "Chiudi",
            next: "Avanti",
            addTeams: "Aggiungi al progetto",
            "sendInvite": "Invia invito"
          }
        },
        "teamMate": {
          "role": {
            "admin": "Amministratore",
            "viewer": "Osservatore"
          },
          "lastActivity": "Ultima attività:",
          "actions": {
            "closeDetails": "Nascondi dettagli",
            "openDetails": "Mostra dettagli",
            "removeUserTooltip": "Rimuovi il membro dal progetto",
            "remove": "Rimuovi dal progetto",
            "close": "Chiudi"
          },
          "permissions": {
            "functionalTitle": "Permessi di accesso",
            "createTask": "Creazione di attività",
            "createTaskDesc": "Il membro potrà creare nuove attività nel progetto.",
            "createChannels": "Creazione di canali",
            "createChannelsDesc": "Il membro potrà creare canali del progetto.",
            "updateDates": "Modifica delle date",
            "updateDatesDesc": "Consente di modificare le date di inizio e fine delle attività.",
            "updateColumn": "Modifica dello stato",
            "updateColumnDesc": "Consente di modificare lo stato delle attività.",
            "updatePriority": "Modifica della priorità",
            "updatePriorityDesc": "Consente di modificare la priorità delle attività.",
            "updateLabel": "Modifica delle etichette",
            "updateLabelDesc": "Consente di assegnare e modificare le etichette delle attività.",
            "projectSettingsEntrance": "Accesso alle impostazioni del progetto",
            "projectSettingsEntranceDesc": "Consente di aprire le impostazioni del progetto e modificarne la configurazione.",
            "updateSuccess": "Permessi dell’utente aggiornati"
          }
        }
      }
    }
  },
  "shop": {
    "addonsView": {
      "header": {
        "title": "Estensioni"
      },
      "actions": {
        "connect": "Collega",
        "disconnect": "Disconnetti",
        "cancel": "Annulla"
      },
      "scopes": {
        "project": "Di progetto",
        "personal": "Personale"
      },
      "states": {
        "loading": "Caricamento…",
        "loadingProjects": "Caricamento dei progetti…",
        "connecting": "Connessione…",
        "disconnecting": "Disconnessione…",
        "noProjects": "Nessun progetto disponibile.",
        "projectsLoadError": "Impossibile caricare i progetti",
        "projectFallback": "Progetto",
        "connectError": "Impossibile collegare l’integrazione",
        "connectGmailError": "Impossibile collegare Gmail",
        "connectGoogleCalendarError": "Impossibile collegare Google Calendar",
        "connectOutlookCalendarError": "Impossibile collegare Outlook Calendar",
        "connectYandexDiskError": "Impossibile collegare Yandex Disk",
        "connectGoogleDriveError": "Impossibile collegare Google Drive",
        "connectDropboxError": "Impossibile collegare Dropbox",
        "authUrlError": "Impossibile ottenere il link di collegamento",
        "projectPermissionError": "Non hai i permessi per collegare l’integrazione a questo progetto",
        "disconnectError": "Impossibile disconnettere l’integrazione",
        "disconnected": "Integrazione disconnessa"
      },
      "modals": {
        "chooseProjectTitle": "Scegli un progetto a cui collegare {{name}}",
        "chooseProjectDescription": "L’integrazione verrà collegata al progetto scelto.",
        "disconnectTitle": "Disconnettere {{name}}?",
        "disconnectDescription": "Vuoi davvero disconnettere questa estensione?"
      },
      "categories": {
        "mail": {
          "name": "Posta",
          "description": "Ricevi le e-mail in Branzy e rispondi dalla chat."
        },
        "cloud_storage": {
          "name": "Archiviazione cloud",
          "description": "Collega servizi per caricare e condividere file dalla chat."
        },
        "calendars": {
          "name": "Calendari",
          "description": "Pianifica eventi e riunioni nel calendario."
        },
        "communication": {
          "name": "Comunicazione",
          "description": "Crea link per videoriunioni direttamente dalla chat."
        },
        "task_trackers": {
          "name": "Task tracker",
          "description": "Crea attività e collegale a sistemi esterni."
        }
      },
      "integrations": {
        "gmail": {
          "name": "Gmail",
          "description": "Ricevi le e-mail in Branzy e rispondi dalla chat"
        },
        "google_calendar": {
          "name": "Google Calendar",
          "description": "Riunioni ed eventi del tuo calendario personale"
        },
        "outlook_calendar": {
          "name": "Outlook Calendar",
          "description": "Riunioni ed eventi del tuo calendario Outlook / Microsoft 365"
        },
        "yandex_disk": {
          "name": "Yandex Disk",
          "description": "Carica file direttamente dalla chat con il comando /yadisk"
        },
        "google_drive": {
          "name": "Google Drive",
          "description": "Carica file direttamente dalla chat con il comando /gdrive_add"
        },
        "dropbox": {
          "name": "Dropbox",
          "description": "Carica file direttamente dalla chat con il comando /dropbox"
        }
      }
    }
  },
  "navigation": {
    "bottomMenu": {
      "navigation": {
        "projects": "Progetti",
        "messages": "Messaggi",
        "profile": "Profilo"
      }
    },
    "leftMenu": {
        sections: { company: "Azienda" },
      "accessibility": {
        "profile": "Il tuo profilo",
        "bottomNavigation": "Navigazione inferiore",
        "openProjectList": "Apri l’elenco dei progetti"
      },
      "navigation": {
        "tasks": "Attività",
        "chats": "Chat",
        "meetings": "Calendario",
        "results": "Risultati"
      },
      "projects": {
        "noActiveProject": "Scegli un progetto",
        "title": "Progetto",
        "create": "Crea progetto",
        "settings": "Impostazioni del progetto"
      },
      "chats": {
        "emptyPreview": "Nessun messaggio per ora",
        "title": "Chat private"
      },
      "profile": {
        "title": "Profilo",
        "settings": "Impostazioni",
        "integrations": "Estensioni"
      },
      "subscription": {
        "title": "Abbonamento",
        "free": "Nessun abbonamento",
        "personalPro": "Personal Pro",
        "teamPro": "Pro",
        "pending": "In attesa di pagamento",
        "unknown": "Stato non disponibile"
      }
    }
  },
  "app": {
    "app": {
      "notFound": {
        "message": "Pagina di Branzy non trovata",
        "code": "404"
      }
    }
  },
  "home": {
    "homeWelcome": {
      "sections": {
        "topProjects": "I miei progetti",
        "unreadChats": "Messaggi",
        "recentTasks": "Attività recenti"
      }
    }
  },
  "pwa": {
    "update": {
      "title": "È disponibile una nuova versione",
      "action": "Aggiorna",
      "close": "Più tardi",
    },
    "pwaInstallBanner": {
      "accessibility": {
        "close": "Chiudi"
      },
      "header": {
        "title": "Installare Branzy come app?",
        "description": "Accesso rapido dalla schermata iniziale e finestra dedicata senza barra degli indirizzi."
      },
      "actions": {
        "install": "Installa"
      }
    }
  },
  "dev": {
    "errorBoundary": {
      "header": {
        "title": "Qualcosa è andato storto"
      },
      "content": {
        "description": "L’app non è riuscita a mostrare questa pagina. Di solito basta ricaricare — i tuoi dati non sono andati persi."
      },
      "actions": {
        "reload": "Ricarica la pagina"
      },
      "details": {
        "summary": "Dettagli per lo sviluppatore"
      }
    }
  },
  "components": {
    "paywall": {
      "brand": "PIANI BRANZY",
      "header": {
        "title": "Scegli il piano più adatto",
        "subtitle": "Prova tutto gratis per 30 giorni, poi scegli Pro. Le chat restano gratuite"
      },
      "billing": {
        "ariaLabel": "Periodo di pagamento",
        "year": "Pagamento annuale",
        "month": "Pagamento mensile",
        "recommended": "Più conveniente",
        "save": "Risparmi {{amount}}"
      },
      "states": {
        "loading": "Caricamento dei piani…"
      },
      "errors": {
        "load": "Impossibile caricare le opzioni di abbonamento."
      },
      "comparison": {
        "title": "Confronto dei piani",
        "subtitle": "Nei primi 30 giorni è incluso tutto. Dopo, le chat restano gratuite e il resto richiede un abbonamento.",
        "feature": "Funzione",
        "free": "Periodo di prova",
        "pro": "Pro",
        "freeTeamSize": "Senza carta di credito",
        "alwaysFree": "Sempre gratis",
        "trial": "30 giorni",
        "rows": {
          "chats": {
            "label": "Chat, gruppi e chiamate 1:1"
          },
          "tasks": {
            "label": "Attività e bacheche"
          },
          "meetings": {
            "label": "Riunioni e calendario"
          },
          "workChats": {
            "label": "Chat di attività e riunioni"
          },
          "recording": {
            "label": "Registrazione delle chiamate e trascrizioni"
          }
        }
      },
      "notifications": {
        "freeSelected": "Le chat restano gratuite. Il resto è disponibile durante il periodo di prova e con un abbonamento.",
        "providerUnavailable": "Il pagamento di Pro sarà disponibile dopo il collegamento di un nuovo provider di pagamenti."
      },
      "free": {
        "title": "Periodo di prova",
        "forever": "30 giorni",
        "actions": {
          "continue": "Non ora",
          "noCardRequired": "Carta non necessaria"
        }
      },
      "pro": {
        "titlePersonal": "Personal Pro",
        "titleTeam": "Pro",
        "recommended": "Consigliato",
        "seats": {
          "label": "Dimensione del team",
          "count_one": "{{count}} utente",
          "count_other": "{{count}} utenti",
          "yourTeamSize": "Dimensione del tuo team",
          "discountLabel": "Sconto per team",
          "discount": "Sconto per dimensione del team: {{discount}}%"
        },
        "modal": {
          "title": "Scegli la dimensione del team",
          "subtitle": "Indica il numero di utenti e controlla il costo totale prima dell’acquisto.",
          "close": "Chiudi",
          "cancel": "Annulla"
        },
        "price": {
          "perMonth": "al mese",
          "total": "{{price}} in totale",
          "monthlyEquivalent": "al mese",
          "perUserMonth": "per utente / mese",
          "monthlyTotal": "{{price}} / mese",
          "annualTotal": "{{price}} / anno",
          "annualHint": "Con pagamento annuale",
          "monthlyHint": "Con pagamento mensile",
          "discount": "Invece di {{gross}} al mese · sconto del {{discount}}% per {{users}}",
          "teamHint": "Prezzo per tutto il team. Il titolare occupa il primo posto della licenza."
        },
        "features": {
          "free": "Chat, gruppi e chiamate 1:1",
          "freeDescription": "I messaggi e le chiamate tra due persone restano gratuiti per sempre.",
          "teamwork": "Lavorate insieme su progetti condivisi",
          "teamworkDescription": "Invita i colleghi, assegna attività e tieni aggiornamenti, file e discussioni in un unico spazio condiviso.",
          "voiceNotes": "Trasforma le note vocali in testo ricercabile",
          "voiceNotesDescription": "Trova subito idee e decisioni, senza riascoltare ogni messaggio.",
          "meetings": "Registra le riunioni e ricevi la trascrizione",
          "meetingsDescription": "Conserva ogni discussione in una registrazione e in una trascrizione di testo già pronta.",
          "integrations": "Collega Codex e Claude al tuo flusso di lavoro",
          "integrationsDescription": "Usa l’IA dove lavori: per pianificare, scrivere e far avanzare i progetti."
        },
        "actions": {
          "choose": "Scegli",
          "selectYearly": "Acquista Personal Pro per un anno · {{price}}",
          "selectYearlyTeam": "Acquista Pro per un anno per {{users}} · {{price}}",
          "selectMonthly": "Acquista Personal Pro · {{price}}",
          "selectMonthlyTeam": "Acquista Pro per {{users}} · {{price}}",
          "buying": "Attivazione della licenza…",
          "instantAccess": "Accesso immediato dopo il pagamento"
        }
      },
      "faq": {
        "title": "Hai domande?",
        "subtitle": "Tutto ciò che c’è da sapere prima di passare a Pro",
        "cancel": {
          "question": "Posso annullare l’abbonamento in qualsiasi momento?",
          "answer": "Sì. Puoi disattivare il rinnovo quando vuoi e Pro resta attivo fino alla fine del periodo pagato."
        },
        "change": {
          "question": "Posso cambiare in seguito piano, dimensione del team o rinnovo?",
          "answer": "Sì. Puoi modificare il piano e il numero di utenti o disattivare il rinnovo in qualsiasi momento."
        },
        "pro": {
          "question": "Cosa include Pro?",
          "answer": "Dopo i 30 giorni di prova, Pro sblocca attività, riunioni, chat di attività e riunioni, registrazione delle chiamate e trascrizioni. Le chat e le chiamate 1:1 sono sempre gratuite."
        },
        "reassurance": {
          "private": {
            "title": "I tuoi dati sono protetti"
          },
          "cancel": {
            "title": "Annulla in qualsiasi momento"
          },
          "fast": {
            "title": "Passa a Pro in meno di un minuto"
          }
        }
      },
      "footer": "Il numero di utenti e il piano possono essere modificati in seguito. Il rinnovo può essere disattivato in qualsiasi momento."
    },
    "paywallRequiredModal": {
      "title": "Abbonamento richiesto",
      "defaultMessage": "Il periodo di prova è terminato. Questa azione richiede un abbonamento — le chat restano gratuite.",
      "actions": {
        "later": "Più tardi",
        "upgrade": "Abbonati"
      }
    },
    "avatar": {
      "accessibility": {
        "deletedAccount": "Account eliminato"
      }
    },
    "autoResizeTextarea": {
      "accessibility": {
        "openMenu": "Apri menu"
      },
      "actions": {
        "menu": "Menu"
      }
    },
    "createModal": {
      "accessibility": {
        "close": "Chiudi finestra"
      },
      "actions": {
        "cancel": "Annulla",
        "create": "Crea"
      }
    },
    "modalView": {
      "accessibility": {
        "dialog": "Finestra modale"
      },
      "actions": {
        "close": "Chiudi"
      }
    },
    "snackBar": {
      "accessibility": {
        "close": "Chiudi notifica"
      }
    },
    "statusSnackbar": {
      "time": {
        "seconds": "s"
      }
    },
    "lastSeen": {
      "states": {
        "now": "adesso",
        "online": "Online ora",
        "recently": "Di recente"
      },
      "relative": {
        "daysAgo": "{{count}} g fa",
        "hoursAgo": "{{count}} h fa"
      }
    },
    "sendCardToChat": {
      "send": "Invia",
      "success": "Inviato nella chat",
      "partialError": "Non è stato possibile inviare a tutte le chat. Tocca «Invia» per riprovare."
    },
    "chatPickerModal": {
      "title": "Scegli le chat",
      "done": "Fatto"
    },
    "chatPicker": {
      "kind": {
        "task": "Attività",
        "meeting": "Riunione",
        "group": "Gruppo"
      },
      "deselect": "Rimuovi",
      "noSelection": "Nessuna chat selezionata",
      "loading": "Caricamento…",
      "empty": "Nessuna chat disponibile"
    },
    "userPickerModal": {
      "header": {
        "title": "Aggiungi membro"
      },
      "actions": {
        "done": "Fatto"
      }
    },
    "userPicker": {
      "search": {
        "hintWithEmail": "Inizia a digitare un nome o un’e-mail",
        "hint": "Inizia a digitare un nome o un cognome",
        "tooShort": "Inserisci almeno due caratteri",
        "emailHint": "Tocca il segno di spunta per invitare via e-mail",
        "empty": "Nessuno trovato",
        "placeholderWithEmail": "Cerca per nome o e-mail",
        "placeholder": "Cerca utenti"
      },
      "contacts": {
        "empty": "Qui compariranno le persone con cui scrivi in privato. Trova quella che ti serve con la ricerca."
      },
      "actions": {
        "deselect": "Rimuovi",
        "addEmail": "Invita via e-mail",
        "closeSearch": "Chiudi la ricerca"
      },
      "header": {
        "contacts": "I miei contatti"
      },
      "states": {
        "loading": "Caricamento…",
        "loadError": "Impossibile caricare l’elenco"
      }
    },
    "globalSearchModal": {
      "header": {
        "title": "Ricerca"
      },
      "fields": {
        "placeholder": "Ricerca rapida"
      },
      "tabs": {
        "tasks": "Attività",
        "contacts": "Persone e gruppi",
        "messages": "Messaggi"
      },
      "sections": {
        "directMatches": "Corrispondenze dirette",
        "similarTasks": "Attività simili",
        "hasChat": "Con chat",
        "sameCompany": "La tua azienda",
        "otherContacts": "Altri"
      },
      "resultTypes": {
        "group": "Gruppo",
        "direct": "Chat privata"
      },
      "results": {
        "emptyMessage": "Messaggio"
      },
      "actions": {
        "clear": "Cancella",
        "close": "Chiudi"
      },
      "states": {
        "noResults": "Nessun risultato"
      }
    },
    "datePickerTW": {
      "navigation": {
        "previousMonth": "Mese precedente",
        "nextMonth": "Mese successivo"
      },
      "fields": {
        "time": "Ora"
      },
      "actions": {
        "noDate": "Senza data"
      },
      "quickPicks": {
        "today": "Oggi",
        "tomorrow": "Domani",
        "afterTomorrow": "Dopodomani",
        "inWeek": "Tra una settimana",
        "inTwoWeeks": "Tra 2 settimane",
        "inMonth": "Tra un mese"
      }
    },
    "file": {
      "actions": {
        "download": "Scarica",
        "open": "Apri",
        "drag": "Trascina il file",
        "more": "Altre azioni",
        "rename": "Rinomina",
        "delete": "Elimina",
        "saveName": "Salva il nome del file",
        "save": "Salva",
        "closeVideo": "Chiudi video"
      },
      "states": {
        "videoLoading": "Caricamento…",
        "videoLoadError": "Impossibile caricare il video"
      },
      "units": {
        "bytes": "byte"
      }
    },
    "floatingTextarea": {
      "accessibility": {
        "research": "Esplora: avvia una ricerca su Internet"
      },
      "actions": {
        "research": "Esplora",
        "find": "Trova"
      },
      "states": {
        "searching": "Ricerca…"
      }
    },
    "roadmap": {
      "actions": {
        "removeRelation": "Rimuovi collegamento"
      }
    },
    "messenger": {
      "widgets": {
        "callCard": {
          "header": {
            "call": "Chiamata",
            "callNow": "Chiamata · ora",
            "videoCall": "Videochiamata"
          },
          "states": {
            "expired": "La chiamata è scaduta",
            "ended": "Chiamata terminata",
            "active": "Chiamata in corso · {{participants}}",
            "empty": "Chiamata avviata — nessuno nella stanza",
            "public": "Aperta agli esterni"
          },
          "participants": {
            "one": "{{count}} partecipante",
            "few": "{{count}} partecipanti",
            "many": "{{count}} partecipanti"
          },
          "duration": {
            "hours": "{{hours}} h {{minutes}} min",
            "minutes": "{{count}} min",
            "seconds": "{{count}} s"
          },
          "actions": {
            "unavailable": "Chiamata non disponibile",
            "return": "Torna alla chiamata",
            "join": "Partecipa"
          }
        },
        "meetingCard": {
          "header": {
            "title": "Riunione"
          },
          "actions": {
            "open": "Apri →"
          }
        },
        "meetingWidget": {
          "currentUser": "Io",
          "header": {
            "title": "Riunione"
          },
          "fields": {
            "titlePlaceholder": "Argomento della riunione",
            "dateTime": "Data e ora della riunione",
            "call": "Chiamata",
            "description": "Descrizione",
            "descriptionPlaceholder": "Descrizione"
          },
          "durations": {
            "fifteenMinutes": "15 min",
            "thirtyMinutes": "30 min",
            "oneHour": "1 ora",
            "twoHours": "2 ore"
          },
          "conference": {
            "branzy": "Conferenza Branzy",
            "external": "Videoconferenza esterna"
          },
          "participants": {
            "one": "{{count}} partecipante",
            "many": "{{count}} partecipanti"
          },
          "actions": {
            "close": "Chiudi",
            "join": "Connettiti",
            "openLink": "Apri link",
            "removeConference": "Rimuovi conferenza",
            "cancel": "Annulla",
            "create": "Crea riunione",
            "save": "Salva"
          },
          "states": {
            "createError": "Impossibile creare la riunione",
            "creating": "Creazione…"
          },
          "modal": {
            "startTitle": "Inizio della riunione"
          }
        },
        "findTaskWidget": {
          "header": {
            "title": "Trova attività"
          },
          "fields": {
            "searchPlaceholder": "Inserisci il nome dell’attività"
          },
          "actions": {
            "close": "Chiudi",
            "cancel": "Annulla",
            "publish": "Pubblica nel canale"
          }
        },
        "taskCard": {
          "header": {
            "title": "Attività"
          },
          "fields": {
            "assignee": "Assegnatario",
            "dueDate": "Scadenza",
            "priority": "Priorità"
          },
          "priority": {
            "low": "Standard",
            "medium": "Media",
            "high": "Alta",
            "critical": "Critica"
          },
          "actions": {
            "open": "Apri →"
          }
        },
        "taskWidget": {
          "header": {
            "title": "Attività"
          },
          "fields": {
            "titlePlaceholder": "Nome dell’attività",
            "project": "Progetto",
            "column": "Colonna",
            "participants": "Partecipanti"
          },
          "states": {
            "noProject": "Non selezionato",
            "firstColumn": "Primo stato",
            "failedAllSubscribers": "Impossibile aggiungere i partecipanti all’attività",
            "failedSubscribers": "Impossibile aggiungere partecipanti: {{count}}"
          },
          "actions": {
            "close": "Chiudi",
            "addParticipant": "Aggiungi membro",
            "cancel": "Annulla",
            "create": "Crea attività"
          }
        }
      }
    },
    "layout": {
      "topMenu": {
        "navigation": {
          "backToProjectList": "Torna all’elenco dei progetti"
        },
        "accessibility": {
          "actions": "Azioni"
        }
      }
    },
    "blockEditor": {
      "blockEditor": {
        "dropzone": {
          "hint": "Trascina qui i file"
        },
        "toolbar": {
          "heading1": "Titolo 1",
          "heading2": "Titolo 2",
          "heading3": "Titolo 3",
          "insertTable": "Inserisci tabella",
          "addRowAfter": "Aggiungi riga sotto",
          "addColumnAfter": "Aggiungi colonna a destra",
          "deleteRow": "Elimina riga",
          "deleteColumn": "Elimina colonna",
          "increaseIndent": "Aumenta rientro",
          "decreaseIndent": "Riduci rientro",
          "bulletList": "Elenco",
          "orderedList": "Elenco numerato",
          "taskList": "Checklist",
          "gantt": "Diagramma di Gantt",
          "diagram": "Diagramma",
          "table": "Tabella"
        },
        "actions": {
          "save": "Salva",
          "removeBlock": "Elimina blocco"
        },
        "attachments": {
          "attachFile": "Allega file"
        }
      },
      "blockRow": {
        "accessibility": {
          "dragToReorder": "Trascina"
        }
      },
      "ganttBlock": {
        "title": "Diagramma di Gantt",
        "stages": "Fasi",
        "addStage": "Nuova fase",
        "stageNamePlaceholder": "Nome della fase",
        "stagePlaceholder": "Nuova fase",
        "unnamedStage": "Fase senza nome",
        "dragStage": "Trascina fase",
        "color": "Colore della fase",
        "zoom": {
          "day": "Giorno",
          "week": "Settimana",
          "month": "Mese"
        }
      },
      "diagramAttachmentBlock": {
        "accessibility": {
          "close": "Chiudi diagramma"
        },
        "states": {
          "loading": "Caricamento del diagramma…",
          "loadError": "Impossibile caricare il diagramma"
        },
        "actions": {
          "open": "Apri diagramma"
        },
        "hints": {
          "edit": "Clicca per aprire l’editor"
        }
      },
      "floatingToolbar": {
        "actions": {
          "bold": "Grassetto",
          "italic": "Corsivo",
          "underline": "Sottolineato",
          "strike": "Barrato",
          "textColor": "Colore del testo"
        }
      }
    }
  },
  "analytics": {
    "analyticsTabView": {
      "header": {
        "title": "Risultati"
      },
      "navigation": {
        "ariaLabel": "Sezioni dell’analisi del progetto"
      },
      "tabs": {
        "general": "Informazioni generali",
        "team": "Team",
        "labels": "Etichette"
      }
    }
  },
  projectList: {
    addProject: "Aggiungi progetto",
  },
  createMenu: {
    button: "Azioni rapide",
    title: "Inizia una conversazione",
    call: "Videochiamata",
    callHint: "Faccia a faccia",
    chat: "Chat",
    chatHint: "Conversazione di testo",
    task: "Attività",
    reminder: "Promemoria",
    meeting: "Riunione",
    callError: "Impossibile avviare la chiamata",
    meetingError: "Impossibile creare l'evento",
    selectProject: "Scegli un progetto per l’attività",
  },
  "messages": {
    newChatTitle: "Nuova chat",
    openChatAction: "Apri",
    "loading_chats": "Caricamento delle chat",
    "searchTypeContacts": "Persone e gruppi",
    "title": "Chat",
    "archivedChats": "Chat archiviate",
    "allChats": "Tutte le chat",
    "emptyFolderList": "Nessun messaggio per ora",
    "emptyFolderListHint": "I messaggi di questa connessione appariranno qui.",
    "archiveChat": "Archivia",
    "unarchiveChat": "Rimuovi dall’archivio",
    "archiveChatSuccess": "Chat archiviata",
    "unarchiveChatSuccess": "Chat riportata nell’elenco",
    "archiveChatError": "Impossibile aggiornare l’archivio",
    "emptyArchivedList": "Nessuna chat nell’archivio per ora",
    "emptyArchivedListHint": "Le chat archiviate appariranno qui."
  },
  "cookieConsent": {
    "title": "Impostazioni dei cookie",
    "text": "Utilizziamo i cookie necessari al funzionamento di Branzy. L’analisi si attiva solo con il tuo consenso.",
    "policy": "Cookie policy",
    "necessary": "Solo quelli necessari",
    "analytics": "Accetta l’analisi",
    "settings": "Impostazioni dei cookie"
  },
  welcomeTour: {
    skip: "Salta",
    next: "Avanti",
    finish: "Crea la prima riunione",
    slides: {
      call: {
        title: "Una chiamata in due tocchi",
        text: "Tocca il pulsante di chiamata e la stanza è pronta. Aggiungi persone dai contatti e unisciti: parte la registrazione. Alla fine compaiono riepilogo e suggerimenti.",
      },
      record: {
        title: "Registra una conversazione dal vivo",
        text: "Riunione di persona? Tocca la registrazione dal vivo, conferma che tutti lo sanno e parla. Ottieni una trascrizione e un elenco di accordi.",
      },
      recap: {
        title: "Risultati: l’IA suggerisce, tu decidi",
        text: "Accetta o rifiuta le attività suggerite: quelle accettate arrivano subito sulla tua bacheca. Ogni suggerimento rimanda al momento della conversazione.",
      },
    },
  },
  videoCalls: {
    "title": "Videochiamate",
    "subtitle": "Crea una chiamata e invia il link ai colleghi. Chiunque abbia il link può partecipare.",
    "newCall": "Nuova videochiamata",
    "copy": "Copia link",
    "copied": "Link copiato",
    "created": "Chiamata creata, link copiato",
    "join": "Partecipa",
    "delete": "Elimina",
    "deleteTitle": "Eliminare questa chiamata?",
    "deleteText": "Il link smetterà di funzionare.",
    "room": {
      "title": "Videochiamata",
      "guest": "ospite",
      "screen": "schermo",
      "minimize": "Riduci chiamata",
      "reconnecting": "Riconnessione…",
      "reconnectingShort": "Riconnessione…",
      "participantsShort": "{{count}} in chiamata",
      "camerasOff": "Fotocamere spente",
      "micOff": "Disattiva microfono",
      "micOn": "Attiva microfono",
      "cameraOff": "Disattiva fotocamera",
      "cameraOn": "Attiva fotocamera",
      "shareStart": "Condividi schermo",
      "shareStop": "Interrompi condivisione",
      "leave": "Esci dalla chiamata",
      "returnToCall": "Torna alla chiamata",
      "pill": "Chiamata · {{time}}"
    },
    "prejoin": {
      "microphone": "Microfono",
      "camera": "Fotocamera",
      "noDevice": "Non trovato",
      "connecting": "Connessione…",
      "withCamera": "Entra con la fotocamera",
      "audioOnly": "Solo audio"
    },
    "guest": {
      "loading": "Caricamento chiamata…",
      "title": "Videochiamata Branzy",
      "name": "Il tuo nome"
    },
    "errors": {
      "notFound": "Questo link non è più valido.",
      "notConfigured": "Le videochiamate non sono configurate sul server.",
      "join": "Impossibile collegarsi alla chiamata. Riprova.",
      "devices": "Nessun accesso a fotocamera e microfono. Consentilo nel browser.",
      "copy": "Copia non riuscita. Seleziona il link e copialo.",
      "create": "Impossibile creare la chiamata.",
      "delete": "Impossibile eliminare la chiamata.",
      "load": "Impossibile caricare le chiamate."
    }
  },
};
