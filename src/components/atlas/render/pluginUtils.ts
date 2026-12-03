import type { AtlasRenderContext } from "../../../definitions/Atlas";
import type { TLNameMeaning } from "../../../definitions/TerraLogger";

export type AtlasEntityReference = {
  href: string;
  label: string;
};

export function getValueAtPath(source: unknown, path?: string): unknown {
  if (!path) return undefined;
  return path.split(".").reduce<unknown>((current, segment) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[segment];
  }, source);
}

export function formatValue(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  if (Array.isArray(value)) {
    return value
      .flatMap((entry) => {
        let text: string;

        if (typeof entry === "string") text = entry;
        else if (entry && typeof entry === "object" && "name" in entry)
          text = String(entry.name);
        else if (entry && typeof entry === "object" && "Name" in entry)
          text = String(entry.Name);
        else text = String(entry);

        return text ? [text] : [];
      })
      .join(", ");
  }
  if (typeof value === "object" && "name" in value) return String(value.name);
  if (typeof value === "object" && "Name" in value) return String(value.Name);
  return JSON.stringify(value);
}

export function formatNameMeaning(meaning: TLNameMeaning | undefined): string {
  if (!meaning) return "";
  const tokens = meaning.tokens
    .map((token) => token.trim().replace(/^~/, ""))
    .filter(Boolean)
    .map(humanizeNameMeaningValue);
  const interpretation = formatNameMeaningInterpretation(
    meaning.pattern,
    tokens,
  );
  const origin = meaning.origin
    ? humanizeNameMeaningValue(meaning.origin.replace(/-generic$/, ""))
    : "";
  const namedAfter = meaning.after
    ? `Named after a ${humanizeNameMeaningValue(meaning.after.type).toLocaleLowerCase()}`
    : "";
  const details = [origin, namedAfter].filter(Boolean).join(" · ");
  return details ? `${interpretation} — ${details}` : interpretation;
}

function humanizeNameMeaningValue(value: string): string {
  const words = value.replaceAll("-", " ").trim();
  return words ? `${words[0].toUpperCase()}${words.slice(1)}` : "";
}

function formatNameMeaningInterpretation(
  pattern: string | undefined,
  tokens: readonly string[],
): string {
  const [first = "", ...remaining] = tokens;
  const generic = remaining.join(" ");
  if (pattern === "owner-generic" || pattern === "proper") {
    return first ? `Named for ${first}` : "Named from a proper name";
  }
  if (pattern === "generic-of") {
    return first && generic ? `${first} of ${generic}` : tokens.join(" ");
  }
  if (pattern === "relative") {
    return first && generic ? `${first} of ${generic}` : tokens.join(" ");
  }
  return tokens.join(" ");
}

export function getEntityValue(
  context: AtlasRenderContext,
  path?: string,
): unknown {
  return getValueAtPath(context.entity, path);
}

/** Resolve stored identities only; matching a display name does not establish a link. */
export function getAtlasEntityReference(
  context: AtlasRenderContext,
  value: unknown,
  path?: string,
): AtlasEntityReference | undefined {
  const roots: Record<string, string> = {
    country: "country",
    countryId: "country",
    culture: "culture",
    religion: "religion",
    religions: "religion",
    cities: "city",
    center: "city",
    currentLocation: "city",
    ownedLocations: "city",
    notes: "note",
    military: "military",
    pointsOfInterest: "poi",
    city: "city",
    npc: "npc",
    poi: "poi",
    era: "era",
    developmentalEra: "developmental_era",
    historicalEvent: "historical_event",
  };
  const root = path?.split(".")[0] ?? "";
  const source =
    path?.includes(".") && roots[root] ? getEntityValue(context, root) : value;
  if (!roots[root] && (!source || typeof source !== "object")) return undefined;
  const id =
    source && typeof source === "object"
      ? (Reflect.get(source, "_id") ?? Reflect.get(source, "id"))
      : source;
  if (typeof id !== "string" || !id) return undefined;
  const related = context.related;
  const mapId = "mapId" in context.entity ? context.entity.mapId : undefined;
  const collections = [
    ["city", related?.cities],
    ["country", related?.countries],
    ["culture", related?.cultures],
    ["religion", related?.religions],
    ["npc", related?.npcs],
    ["note", related?.notes],
    ["poi", related?.pointsOfInterest],
    ["military", related?.military],
    ["era", related?.eras],
    ["developmental_era", related?.developmentalEras],
  ] as const;
  const matches = collections.flatMap(([type, records]) => {
    if (roots[root] && type !== roots[root]) return [];
    return (records ?? []).flatMap((record) => {
      if (
        record._id !== id ||
        (mapId && "mapId" in record && record.mapId !== mapId)
      )
        return [];
      const label =
        "fullName" in record
          ? record.fullName
          : "nameFull" in record
            ? record.nameFull
            : record.name;
      return [
        {
          href: `/view_${type}/${encodeURIComponent(id)}`,
          label: label || record.name,
        },
      ];
    });
  });
  return matches.length === 1 ? matches[0] : undefined;
}
