import type { Language } from "./types";

const en = {
  "nav.home": "Alerts",
  "nav.map": "Map",
  "nav.report": "Report",
  "nav.guidance": "Guidance",
  "nav.stats": "History",
  "nav.settings": "Settings",
  "demo.banner": "DEMO MODE – all alerts, reports and figures shown are fictional.",
  "notice.noGuarantee":
    "No alert does not mean no danger. This app does not replace official alert systems or local emergency instructions.",
  "notice.map":
    "This map is informational. Areas are approximate, information may be incomplete or delayed, and it never shows people or movement.",
  "notice.reportNotConfirmation":
    "A report is not a confirmation. It stays private and is checked by moderators. Do not approach, follow or keep filming anything to make a report. Your safety comes first.",
  "notice.liveUnavailable":
    "Live alerts are unavailable: no authorised source is configured. Below is general safety guidance included in the app.",
  "state.loading": "Loading…",
  "state.error": "Something went wrong. Please try again.",
  "state.empty": "No active alerts from the configured sources. This does not mean there is no danger.",
  "state.offline": "You appear to be offline. Showing the last information saved on this device.",
  "onboarding.title": "Welcome",
  "onboarding.intro":
    "This app shares safety alerts and guidance from verified sources and lets you send private observations to moderators.",
  "onboarding.data":
    "We ask for your region (to filter alerts) and your language. Location is optional: if you allow it once, your phone picks the nearest broad area and the exact position is discarded on the device. An account is only needed to send reports.",
  "onboarding.sources":
    "Alerts come only from sources authorised for this app. Each alert shows its source. Without an authorised source, the app shows general guidance and demo data clearly labelled as fictional.",
  "action.continue": "Continue",
  "action.tryDemo": "Try demo mode",
  "action.retry": "Retry",
} as const;

export type MessageKey = keyof typeof en;

const fr: Record<MessageKey, string> = {
  "nav.home": "Alertes",
  "nav.map": "Carte",
  "nav.report": "Signaler",
  "nav.guidance": "Consignes",
  "nav.stats": "Historique",
  "nav.settings": "Réglages",
  "demo.banner": "MODE DÉMO – toutes les alertes, signalements et chiffres affichés sont fictifs.",
  "notice.noGuarantee":
    "L'absence d'alerte ne signifie pas l'absence de danger. Cette application ne remplace ni les systèmes d'alerte officiels ni les consignes locales d'urgence.",
  "notice.map":
    "Cette carte est indicative. Les zones sont approximatives, les informations peuvent être incomplètes ou retardées, et elle n'affiche jamais de personnes ni de déplacements.",
  "notice.reportNotConfirmation":
    "Un signalement n'est pas une confirmation. Il reste privé et est vérifié par des modérateurs. N'approchez pas, ne suivez pas et ne filmez pas plus longtemps pour signaler. Votre sécurité passe d'abord.",
  "notice.liveUnavailable":
    "Alertes en direct indisponibles : aucune source autorisée n'est configurée. Voici les consignes générales incluses dans l'application.",
  "state.loading": "Chargement…",
  "state.error": "Une erreur est survenue. Veuillez réessayer.",
  "state.empty": "Aucune alerte active des sources configurées. Cela ne signifie pas qu'il n'y a pas de danger.",
  "state.offline": "Vous semblez hors ligne. Affichage des dernières informations enregistrées sur cet appareil.",
  "onboarding.title": "Bienvenue",
  "onboarding.intro":
    "Cette application diffuse des alertes et consignes de sources vérifiées et permet d'envoyer des observations privées aux modérateurs.",
  "onboarding.data":
    "Nous demandons votre région (pour filtrer les alertes) et votre langue. La localisation est facultative : si vous l'autorisez une fois, le téléphone choisit la zone large la plus proche et la position exacte est effacée sur l'appareil. Un compte n'est nécessaire que pour envoyer des signalements.",
  "onboarding.sources":
    "Les alertes proviennent uniquement de sources autorisées. Chaque alerte indique sa source. Sans source autorisée, l'application affiche des consignes générales et des données de démonstration clairement identifiées comme fictives.",
  "action.continue": "Continuer",
  "action.tryDemo": "Essayer le mode démo",
  "action.retry": "Réessayer",
};

const dictionaries: Record<Language, Record<MessageKey, string>> = { en, fr };

export function t(language: Language, key: MessageKey): string {
  return dictionaries[language]?.[key] ?? en[key];
}
