import { v7 as uuidv7 } from "uuid";

import type { TLNameBase } from "../../../definitions/TerraLogger";

export const mutateNameBases = (nameBases: readonly NameBase[]): TLNameBase[] =>
  nameBases.map((name) => ({
    _id: uuidv7(),
    credit: "",
    d: name.d,
    m: String(name.m),
    max: String(name.max),
    min: String(name.min),
    name: name.name,
    names: name.b
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
  }));
