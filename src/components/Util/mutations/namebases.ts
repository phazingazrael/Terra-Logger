import { v7 as uuidv7 } from "uuid";

import type {
  TLNameBase,
  TLNameBaseCorpus,
  TLNameBaseDefinition,
} from "../../../definitions/TerraLogger";

function mutateCorpus(corpus: AFMGNameCorpus): TLNameBaseCorpus {
  return {
    names: [...corpus.names],
    ...(corpus.mode === undefined ? {} : { mode: corpus.mode }),
    ...(corpus.length === undefined
      ? {}
      : { length: [corpus.length[0], corpus.length[1]] }),
  };
}

function mutateDefinition(name: AFMGNameBase): TLNameBaseDefinition {
  return {
    id: name.id,
    name: name.name,
    length: [name.length[0], name.length[1]],
    places: mutateCorpus(name.places),
    ...(name.description === undefined
      ? {}
      : { description: name.description }),
    ...(name.extends === undefined ? {} : { extends: name.extends }),
    ...(name.waters === undefined ? {} : { waters: mutateCorpus(name.waters) }),
    ...(name.people === undefined
      ? {}
      : {
          people: {
            ...(name.people.male === undefined
              ? {}
              : { male: mutateCorpus(name.people.male) }),
            ...(name.people.female === undefined
              ? {}
              : { female: mutateCorpus(name.people.female) }),
          },
        }),
    ...(name.rules === undefined ? {} : { rules: structuredClone(name.rules) }),
    ...(name.joining === undefined ? {} : { joining: [...name.joining] }),
    ...(name.grammar === undefined
      ? {}
      : { grammar: structuredClone(name.grammar) }),
    ...(name.lexicon === undefined
      ? {}
      : { lexicon: structuredClone(name.lexicon) }),
    ...(name.patterns === undefined
      ? {}
      : { patterns: structuredClone(name.patterns) }),
    ...(name.settled === undefined ? {} : { settled: name.settled }),
    ...(name.caps === undefined ? {} : { caps: name.caps }),
  };
}

export const mutateNameBases = (
  nameBases: readonly AFMGNameBase[],
): TLNameBase[] =>
  nameBases.map((name) => ({
    _id: uuidv7(),
    credit: "",
    d: name.legacy?.d ?? "",
    definition: mutateDefinition(name),
    m: name.legacy?.m ?? "0",
    max: String(name.length[1]),
    min: String(name.length[0]),
    name: name.name,
    names: [...name.places.names],
    sourceId: name.id,
  }));
