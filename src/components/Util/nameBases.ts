import type {
  TLCity,
  TLCountry,
  TLCulture,
  TLNameBaseCorpus,
  TLNameBaseDefinition,
  TLReligion,
} from "../../definitions/TerraLogger";

// Adapted from AFMG's pinned name generator:
// https://github.com/Azgaar/Fantasy-Map-Generator/blob/ee4c4aebdfc84945084b211a70b83341ca1d5b90/src/model/society/names/names-generator.ts
// https://github.com/Azgaar/Fantasy-Map-Generator/blob/ee4c4aebdfc84945084b211a70b83341ca1d5b90/src/model/society/names/corpora.ts

type NameBaseCorpusKind = "place" | "person";
type NameBasePersonStyle =
  | "masculine"
  | "feminine"
  | "mixed"
  | "neutral"
  | "custom";

type NameBaseMapContext = {
  cultures: readonly TLCulture[];
  nameBases: readonly { sourceId: string; definition: TLNameBaseDefinition }[];
};

function randomItem<T>(
  values: readonly T[],
  random: () => number,
): T | undefined {
  return values.length
    ? values[Math.floor(random() * values.length)]
    : undefined;
}

function nameBaseLineage(
  base: TLNameBaseDefinition,
  available: readonly TLNameBaseDefinition[],
): TLNameBaseDefinition[] {
  const result = [base];
  for (
    let parentId = base.extends;
    parentId && !result.some((entry) => entry.id === parentId);
  ) {
    const parent = available.find((entry) => entry.id === parentId);
    if (!parent) break;
    result.push(parent);
    parentId = parent.extends;
  }
  return result;
}

function inheritedCorpus(
  base: TLNameBaseDefinition,
  available: readonly TLNameBaseDefinition[],
  kind: NameBaseCorpusKind,
  style: NameBasePersonStyle,
  random: () => number,
): TLNameBaseCorpus | undefined {
  for (const entry of nameBaseLineage(base, available)) {
    if (kind === "place" && entry.places.names.length) return entry.places;
    if (kind !== "person") continue;

    const people = entry.people;
    if (!people) continue;
    if (style === "masculine" && people.male?.names.length) return people.male;
    if (style === "feminine" && people.female?.names.length)
      return people.female;
    const names = [people.male, people.female].filter(
      (corpus): corpus is TLNameBaseCorpus => Boolean(corpus?.names.length),
    );
    if (names.length) return randomItem(names, random);
  }
  return undefined;
}

function wordRules(base: TLNameBaseDefinition): Array<{
  match: RegExp;
  replace: string;
}> {
  return (base.rules ?? []).flatMap((rule) => {
    if (
      typeof rule.match !== "string" ||
      typeof rule.replace !== "string" ||
      rule.at !== undefined ||
      rule.when !== undefined ||
      rule.as !== undefined ||
      rule.chance !== undefined
    ) {
      return [];
    }
    try {
      return [{ match: new RegExp(rule.match, "gu"), replace: rule.replace }];
    } catch {
      return [];
    }
  });
}

function capitalize(value: string, base: TLNameBaseDefinition): string {
  if (base.caps) return value.toLocaleUpperCase();
  const joining = new Set(
    (base.joining ?? [])
      .filter((word) => !word.startsWith("-") && !word.endsWith("'"))
      .map((word) => word.toLocaleLowerCase()),
  );
  return value
    .split(/(\s+)/u)
    .map((word, index) => {
      if (!word.trim() || (index > 0 && joining.has(word))) return word;
      return word.charAt(0).toLocaleUpperCase() + word.slice(1);
    })
    .join("");
}

function coinName(
  corpus: TLNameBaseCorpus,
  base: TLNameBaseDefinition,
  random: () => number,
): string | undefined {
  const [minimum, maximum] = corpus.length ?? base.length;
  const entries = corpus.names.map((name) => name.trim()).filter(Boolean);
  if (!entries.length) return undefined;
  if (corpus.mode === "pick") return randomItem(entries, random);

  const transitions = new Map<string, string[]>();
  for (const entry of entries) {
    const letters = [...entry.toLocaleLowerCase()];
    let previous = "";
    for (const letter of [...letters, ""]) {
      const choices = transitions.get(previous) ?? [];
      choices.push(letter);
      transitions.set(previous, choices);
      previous = letter;
    }
  }

  let result = "";
  let previous = "";
  for (let index = 0; index < 20; index += 1) {
    const next = randomItem(transitions.get(previous) ?? [], random);
    if (!next) {
      if (result.length >= minimum) break;
      previous = "";
      continue;
    }
    if (result.length + next.length > maximum) break;
    result += next;
    previous = next;
  }
  if (result.length < 2) return randomItem(entries, random);

  for (const rule of wordRules(base))
    result = result.replace(rule.match, rule.replace);
  return capitalize(result.replace(/[' -]+$/u, ""), base);
}

export function getCultureNameBase(
  map: Pick<NameBaseMapContext, "nameBases">,
  culture: Pick<TLCulture, "base"> | undefined,
): TLNameBaseDefinition | undefined {
  if (!culture) return undefined;
  if (typeof culture.base === "number")
    return map.nameBases[culture.base]?.definition;
  return map.nameBases.find((base) => base.sourceId === culture.base)
    ?.definition;
}

export function getCityNameBase(
  map: NameBaseMapContext,
  city: Pick<TLCity, "culture"> | undefined,
): TLNameBaseDefinition | undefined {
  const culture = map.cultures.find(
    (entry) => String(entry.id) === String(city?.culture.id),
  );
  return getCultureNameBase(map, culture);
}

export function getCountryNameBase(
  map: NameBaseMapContext,
  country: Pick<TLCountry, "culture"> | undefined,
): TLNameBaseDefinition | undefined {
  const culture = map.cultures.find(
    (entry) => String(entry.id) === String(country?.culture.id),
  );
  return getCultureNameBase(map, culture);
}

export function getReligionNameBase(
  map: NameBaseMapContext,
  religion: Pick<TLReligion, "culture"> | undefined,
): TLNameBaseDefinition | undefined {
  const culture = map.cultures.find(
    (entry) => String(entry.id) === String(religion?.culture.id),
  );
  return getCultureNameBase(map, culture);
}

export function generateNameBaseValue(
  base: TLNameBaseDefinition,
  available: readonly TLNameBaseDefinition[],
  kind: NameBaseCorpusKind,
  style: NameBasePersonStyle,
  random = Math.random,
): string | undefined {
  const corpus = inheritedCorpus(base, available, kind, style, random);
  return corpus ? coinName(corpus, base, random) : undefined;
}

export function generateEraName(
  map: NameBaseMapContext,
  random = Math.random,
): { name: string; shortName: string } | undefined {
  const bases = map.cultures.flatMap((culture) => {
    const base = getCultureNameBase(map, culture);
    return base ? [base] : [];
  });
  const base = randomItem(bases, random);
  if (!base) return undefined;

  const root = generateNameBaseValue(
    base,
    map.nameBases.map((entry) => entry.definition),
    "place",
    "neutral",
    random,
  );
  if (!root) return undefined;
  const name = `${root} Era`;
  return {
    name,
    shortName: name
      .split(/\s+/u)
      .filter(Boolean)
      .map((word) => word.charAt(0).toLocaleUpperCase())
      .join(""),
  };
}
