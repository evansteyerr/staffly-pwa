const SMALL = new Set(["de", "des", "du", "la", "le", "les", "sur", "sous", "en", "et", "aux", "lès", "lez"]);

/** « jules » devient « Jules ». Un nom déjà écrit avec des majuscules ne change pas. */
export const firstNameCase = (value: string) =>
  value === value.toLowerCase() ? value.replace(/(^|[\s-])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase()) : value;

/** « la roche-sur-yon » devient « La Roche-sur-Yon ». Sert quand le service des lieux ne répond pas. */
export const cityCase = (value: string) =>
  value !== value.toLowerCase() ? value : value.replace(/[\p{L}]+/gu, (word, index: number) =>
    index > 0 && (SMALL.has(word) || word.length === 1) ? word : word[0].toUpperCase() + word.slice(1));

const simple = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    .replace(/\bst\b/g, "saint").replace(/\bste\b/g, "sainte");

/** Le nom officiel, seulement si c'est bien la ville écrite : jamais une autre qui lui ressemble. */
export const cityName = (typed: string, official: string | undefined) =>
  official && simple(official) === simple(typed) ? official : cityCase(typed);
