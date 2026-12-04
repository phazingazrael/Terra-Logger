// https://github.com/Azgaar/Fantasy-Map-Generator/tree/ee4c4aebdfc84945084b211a70b83341ca1d5b90/src/data/name-bases
import { loadPinnedAFMGNameBase } from "../json/nameBaseCatalogGroups";

function readRecord(value: unknown, context: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Invalid AFMG namebase: ${context} must be an object.`);
  }

  return value as Record<string, unknown>;
}

function readCorpus(value: unknown, context: string): AFMGNameCorpus {
  const corpus = readRecord(value, context);
  if (
    !Array.isArray(corpus.names) ||
    !corpus.names.every((name) => typeof name === "string") ||
    (corpus.mode !== undefined &&
      corpus.mode !== "chain" &&
      corpus.mode !== "pick") ||
    (corpus.length !== undefined &&
      (!Array.isArray(corpus.length) ||
        corpus.length.length !== 2 ||
        !corpus.length.every(
          (length) => typeof length === "number" && Number.isFinite(length),
        )))
  ) {
    throw new Error(`Invalid AFMG namebase: ${context} is malformed.`);
  }

  return {
    names: [...corpus.names],
    ...(corpus.mode === undefined ? {} : { mode: corpus.mode }),
    ...(corpus.length === undefined
      ? {}
      : { length: [corpus.length[0], corpus.length[1]] as [number, number] }),
  };
}

function readNameBase(value: unknown, context: string): AFMGNameBase {
  const base = readRecord(value, context);
  if (
    typeof base.id !== "string" ||
    !base.id.trim() ||
    typeof base.name !== "string" ||
    !base.name.trim() ||
    !Array.isArray(base.length) ||
    base.length.length !== 2 ||
    !base.length.every(
      (length) => typeof length === "number" && Number.isFinite(length),
    )
  ) {
    throw new Error(
      `Invalid AFMG namebase: ${context} is missing its identity.`,
    );
  }

  const people =
    base.people === undefined
      ? undefined
      : readRecord(base.people, `${context}.people`);

  return {
    id: base.id,
    name: base.name,
    length: [base.length[0], base.length[1]],
    places: readCorpus(base.places, `${context}.places`),
    ...(typeof base.description === "string"
      ? { description: base.description }
      : {}),
    ...(typeof base.extends === "string" ? { extends: base.extends } : {}),
    ...(base.waters === undefined
      ? {}
      : { waters: readCorpus(base.waters, `${context}.waters`) }),
    ...(people === undefined
      ? {}
      : {
          people: {
            ...(people.male === undefined
              ? {}
              : {
                  male: readCorpus(people.male, `${context}.people.male`),
                }),
            ...(people.female === undefined
              ? {}
              : {
                  female: readCorpus(people.female, `${context}.people.female`),
                }),
          },
        }),
    ...(Array.isArray(base.rules)
      ? { rules: structuredClone(base.rules) as Array<Record<string, unknown>> }
      : {}),
    ...(Array.isArray(base.joining) &&
    base.joining.every((entry) => typeof entry === "string")
      ? { joining: [...base.joining] }
      : {}),
    ...(base.grammar && typeof base.grammar === "object"
      ? { grammar: structuredClone(base.grammar) as Record<string, unknown> }
      : {}),
    ...(base.lexicon && typeof base.lexicon === "object"
      ? { lexicon: structuredClone(base.lexicon) as Record<string, unknown> }
      : {}),
    ...(base.patterns && typeof base.patterns === "object"
      ? { patterns: structuredClone(base.patterns) as Record<string, unknown> }
      : {}),
    ...(typeof base.settled === "number" ? { settled: base.settled } : {}),
    ...(typeof base.caps === "boolean" ? { caps: base.caps } : {}),
  };
}

function modernNameBaseOverrides(
  settings: MapInfo["settings"],
): AFMGNameBase[] {
  const source = settings.options.afmgMapSettings;
  if (!source || typeof source !== "object" || Array.isArray(source)) return [];

  const nameBases = (source as Record<string, unknown>).nameBases;
  if (nameBases === undefined) return [];
  if (!Array.isArray(nameBases)) {
    throw new Error(
      "Invalid AFMG settings section (1): nameBases must be a list.",
    );
  }

  return nameBases.map((base, index) =>
    readNameBase(base, `settings.nameBases[${index}]`),
  );
}

function usedModernNameBaseIds(cultures: readonly Culture[]): string[] {
  return [
    ...new Set(
      cultures
        .map((culture) => culture.base)
        .filter((base): base is string => typeof base === "string" && !!base),
    ),
  ];
}

export async function resolveImportedNameBases(
  settings: MapInfo["settings"],
  cultures: readonly Culture[],
): Promise<AFMGNameBase[]> {
  const overrides = modernNameBaseOverrides(settings);
  const usedIds = usedModernNameBaseIds(cultures);
  if (usedIds.length === 0) return [];

  const available = new Map(overrides.map((base) => [base.id, base]));

  const resolved = new Map<string, AFMGNameBase>();
  const include = async (id: string): Promise<void> => {
    if (resolved.has(id)) return;
    const base = available.get(id) ?? (await loadPinnedAFMGNameBase(id));
    if (!base) {
      throw new Error(`AFMG culture references unknown namebase "${id}".`);
    }

    available.set(id, base);
    resolved.set(id, base);
    if (base.extends) await include(base.extends);
  };

  for (const id of usedIds) await include(id);
  return [...resolved.values()];
}
