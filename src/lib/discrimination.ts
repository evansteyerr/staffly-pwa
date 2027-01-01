/**
 * Repère des formulations qui évoquent un critère interdit (article L1132-1 du Code du travail).
 * C'est une aide à la relecture, pas un avis juridique : elle peut se tromper dans les deux sens.
 */
const RULES: { reason: string; pattern: RegExp }[] = [
  { reason: "âge", pattern: /\b(jeunes?|juniors?|seniors?|moins de \d{2} ans|entre \d{2} et \d{2} ans|\d{2} ans (max|maximum))\b/ },
  { reason: "sexe", pattern: /\b(hommes?|femmes?|masculin|feminin|jeune fille|garcons?|demoiselles?)\b/ },
  { reason: "apparence", pattern: /\b(belle|beau|jolie?|mince|physique (agreable|avantageux)|bonne presentation|presentation (soignee|irreprochable)|photo)\b/ },
  { reason: "origine ou nationalité", pattern: /\b(nationalite|francais(e)? (de souche|uniquement)|de type (europeen|africain|asiatique)|langue maternelle|sans accent|origine)\b/ },
  { reason: "situation familiale ou grossesse", pattern: /\b(celibataires?|sans enfants?|mariee?s?|enceintes?|sans charge de famille)\b/ },
  { reason: "religion ou opinions", pattern: /\b(religion|musulmane?s?|chretien(ne)?s?|catholiques?|juifs?|juives?|voile|syndique(e|s)?|syndicat)\b/ },
  { reason: "santé ou handicap", pattern: /\b(bonne sante|handicap(e|ee|es)?|valides? uniquement|non[- ]fumeu(r|se)s?)\b/ },
];

export type Alerte = { reason: string; term: string };

export function findDiscrimination(...texts: (string | null | undefined)[]): Alerte[] {
  // Sans accents ni majuscules, pour reconnaître « Célibataire » comme « celibataire ».
  const text = texts.filter(Boolean).join(" \n ").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return RULES.flatMap(({ reason, pattern }) => {
    const term = text.match(pattern)?.[0];
    return term ? [{ reason, term }] : [];
  });
}
