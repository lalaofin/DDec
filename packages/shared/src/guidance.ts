import type { Language, SafetyGuidance } from "./types";

/**
 * General guidance bundled with the app, shown when no official source is
 * configured. It is NOT region-specific and has NOT yet been validated by a
 * competent organisation: `validatedByCompetentOrg` is false and the UI says so.
 * Before any public release, replace or confirm it with the civil protection
 * authority for each country served (see docs/SOURCES.md).
 *
 * Principles: shelter first, move away from danger, follow official
 * instructions. Never approach, touch, film at length, follow, retrieve or
 * attempt to disable a device or debris.
 */
const ts = { createdAt: "2026-12-12T00:00:00.000Z", updatedAt: "2026-12-12T00:00:00.000Z" };

export const BUNDLED_GUIDANCE_SOURCE =
  "Bundled general guidance (pending review by a competent organisation)";

export const BUNDLED_GUIDANCE: SafetyGuidance[] = [
  {
    id: "general-shelter-en",
    regionId: null,
    language: "en",
    title: "If an air threat alert is issued",
    steps: [
      "Follow instructions from official authorities and local emergency services first.",
      "Go indoors immediately. Use a designated shelter, a basement or an interior room without windows if you can.",
      "Stay away from windows, glass and exterior walls.",
      "If you are outside and cannot reach a building, move away from open areas and lie flat in a low spot, protecting your head.",
      "Stay sheltered until the authorities announce that the danger has passed.",
      "Keep your phone charged and check official channels for updates.",
    ],
    sourceName: BUNDLED_GUIDANCE_SOURCE,
    issuedAt: null,
    validatedByCompetentOrg: false,
    isDemo: false,
    ...ts,
  },
  {
    id: "general-debris-en",
    regionId: null,
    language: "en",
    title: "If you see debris or an unknown object",
    steps: [
      "Do not approach, touch, move or pick up the object or any debris.",
      "Move away calmly and keep others away.",
      "Report it to the emergency services or the police using the official number for your country.",
      "Do not stay to film or photograph it.",
    ],
    sourceName: BUNDLED_GUIDANCE_SOURCE,
    issuedAt: null,
    validatedByCompetentOrg: false,
    isDemo: false,
    ...ts,
  },
  {
    id: "general-shelter-fr",
    regionId: null,
    language: "fr",
    title: "En cas d'alerte à une menace aérienne",
    steps: [
      "Suivez d'abord les consignes des autorités officielles et des services d'urgence locaux.",
      "Mettez-vous à l'abri immédiatement : abri désigné, sous-sol ou pièce intérieure sans fenêtre si possible.",
      "Éloignez-vous des fenêtres, des vitres et des murs extérieurs.",
      "Si vous êtes dehors sans bâtiment à proximité, éloignez-vous des espaces dégagés et allongez-vous dans un creux en protégeant votre tête.",
      "Restez à l'abri jusqu'à ce que les autorités annoncent la fin du danger.",
      "Gardez votre téléphone chargé et consultez les canaux officiels.",
    ],
    sourceName: "Consignes générales intégrées (en attente de validation par un organisme compétent)",
    issuedAt: null,
    validatedByCompetentOrg: false,
    isDemo: false,
    ...ts,
  },
  {
    id: "general-debris-fr",
    regionId: null,
    language: "fr",
    title: "Si vous voyez des débris ou un objet inconnu",
    steps: [
      "N'approchez pas, ne touchez pas, ne déplacez pas et ne ramassez pas l'objet ni les débris.",
      "Éloignez-vous calmement et tenez les autres à distance.",
      "Signalez-le aux services d'urgence ou à la police via le numéro officiel de votre pays.",
      "Ne restez pas pour filmer ou photographier.",
    ],
    sourceName: "Consignes générales intégrées (en attente de validation par un organisme compétent)",
    issuedAt: null,
    validatedByCompetentOrg: false,
    isDemo: false,
    ...ts,
  },
];

export function bundledGuidanceFor(language: Language): SafetyGuidance[] {
  const items = BUNDLED_GUIDANCE.filter((g) => g.language === language);
  return items.length > 0 ? items : BUNDLED_GUIDANCE.filter((g) => g.language === "en");
}
