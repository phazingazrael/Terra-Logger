import { v7 as uuidv7 } from "uuid";
import type {
  TLChronicleDate,
  TLChronicleEntityReference,
  TLChronicleEvent,
  TLEraEvent,
  TLMapEra,
} from "../../../definitions/History";
import type {
  MapInf,
  NPCHistoryEntry,
  TLChronicleSourceEvent,
  TLCity,
  TLCountry,
  TLCulture,
  TLNote,
  TLNPC,
  TLReligion,
  TLMilitaryEntity,
} from "../../../definitions/TerraLogger";

// Nested events are a compatibility fallback for datasets not yet converted.
// A shared record, including a tombstone, always takes precedence.
export function eraTimelineEvents(
  era: TLMapEra,
  shared: readonly TLChronicleEvent[],
  currentYear: number,
): Array<TLEraEvent & { endYear?: number; kind?: TLChronicleEvent["type"] }> {
  const result: Array<
    TLEraEvent & {
      endYear?: number;
      kind?: TLChronicleEvent["type"];
    }
  > = (era.events ?? [])
    .filter(
      (event) =>
        !shared.some(
          (record) =>
            record.mapId === era.mapId &&
            (record._id === event.id ||
              (record.legacy?.eraId === era._id &&
                record.legacy.eventId === event.id)),
        ),
    )
    .map((event) => ({ ...event }));
  const formatDate = (date: TLChronicleDate): string => {
    const pad = (value: number) => String(value).padStart(2, "0");
    return (
      `${date.year}${date.month === undefined ? "" : `-${pad(date.month)}`}` +
      `${date.day === undefined ? "" : `-${pad(date.day)}`}` +
      `${date.hour === undefined ? "" : `T${pad(date.hour)}:${pad(date.minute ?? 0)}`}`
    );
  };

  for (const event of [...shared].sort(
    (left, right) => left.order - right.order,
  )) {
    if (event.mapId !== era.mapId || event.deleted || event.source?.deleted)
      continue;
    // An ongoing future event has not begun at the map's current date.
    if (!event.end && event.start.year > currentYear) continue;
    const placement = chronicleEraPlacements(event, [era], currentYear)[0];
    if (!placement) continue;
    result.push({
      id: event._id,
      name: event.name,
      year: placement.startYear,
      endYear: placement.endYear,
      kind: event.type,
      dateText: [
        `${event.source ? "Source date" : "Chronology date"}: ${formatDate(event.start)} – ${event.end ? formatDate(event.end) : "ongoing"}`,
        event.dateText,
      ]
        .filter(Boolean)
        .join(" · "),
      description: event.description,
      npcHistory: event.npcHistory,
    });
  }
  // Stable sorting preserves manual order among events in the same local year.
  return result.sort((left, right) => left.year - right.year);
}

export function validateEraEvents(era: TLMapEra): void {
  if (era.events !== undefined && !Array.isArray(era.events))
    throw new Error("Era events must be a list.");
  const ids = new Set<string>();
  for (const event of era.events ?? []) {
    if (
      !event ||
      typeof event.id !== "string" ||
      !event.id ||
      ids.has(event.id)
    ) {
      throw new Error("Era events require unique IDs.");
    }
    ids.add(event.id);
    if (
      typeof event.name !== "string" ||
      !event.name.trim() ||
      typeof event.description !== "string" ||
      (event.dateText !== undefined && typeof event.dateText !== "string")
    ) {
      throw new Error("Every Era event requires a name and text details.");
    }
    if (
      !Number.isSafeInteger(event.year) ||
      event.year < era.firstYear ||
      event.year > era.finalYear
    ) {
      throw new Error(
        `Event "${event.name}" must use a whole local year between ${era.firstYear} and ${era.finalYear}.`,
      );
    }
    if (event.npcHistory !== undefined && !Array.isArray(event.npcHistory))
      throw new Error("NPC history links must be a list.");
    const links = new Set<string>();
    for (const link of event.npcHistory ?? []) {
      if (
        !link ||
        typeof link.npcId !== "string" ||
        !link.npcId ||
        typeof link.entryId !== "string" ||
        !link.entryId
      ) {
        throw new Error(
          "NPC history links require an NPC ID and a history entry ID.",
        );
      }
      const key = `${link.npcId}:${link.entryId}`;
      if (links.has(key))
        throw new Error(
          "An NPC history entry can only be linked once to the same Era event.",
        );
      links.add(key);
    }
  }
}

export function createEraEventFromNPC(
  era: TLMapEra,
  npc: TLNPC,
  entry: NPCHistoryEntry,
): TLEraEvent {
  return {
    id: uuidv7(),
    name: `${npc.name}: ${entry.title}`,
    year:
      entry.year === undefined
        ? Number.NaN
        : era.firstYear + entry.year - era.timelineStartYear,
    description: entry.description,
    npcHistory: [{ npcId: npc._id, entryId: entry.id }],
  };
}

export function npcEraEventLinks(
  eras: readonly TLMapEra[],
  npcId: string,
  shared: readonly TLChronicleEvent[] = [],
) {
  const result = new Map<
    string,
    Array<{ eraId: string; eventId: string; name: string }>
  >();
  for (const era of eras) {
    const currentYear =
      eras.find((item) => item.mapId === era.mapId && item.status === "current")
        ?.timelineEndYear ?? era.timelineEndYear;
    for (const event of eraTimelineEvents(era, shared, currentYear))
      for (const link of event.npcHistory ?? []) {
        if (link.npcId !== npcId) continue;
        const matches = result.get(link.entryId) ?? [];
        if (
          matches.some(
            (match) => match.eraId === era._id && match.eventId === event.id,
          )
        )
          continue;
        matches.push({
          eraId: era._id,
          eventId: event.id,
          name: `${era.name}: ${event.name}`,
        });
        result.set(link.entryId, matches);
      }
  }
  return result;
}

// https://github.com/Azgaar/Fantasy-Map-Generator/blob/27f484f36a7570ca3698c0758f9a751acc0db92d/src/model/story/dates.ts
export function parseChronicleDate(value: string): TLChronicleDate {
  const match = /^(-?\d+)(?:-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2}))?)?)?$/.exec(
    value,
  );
  if (!match) throw new Error(`Invalid Chronicle date: ${value}`);
  const parts = match
    .slice(1)
    .map((part) => (part === undefined ? undefined : Number(part)));
  const [year, month, day, hour, minute] = parts;
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (
    year === undefined ||
    !Number.isSafeInteger(year) ||
    (month !== undefined && (month < 1 || month > 12)) ||
    (day !== undefined &&
      (month === undefined || day < 1 || day > days[month - 1])) ||
    (hour !== undefined && (hour > 23 || minute === undefined || minute > 59))
  ) {
    throw new Error(`Invalid Chronicle date: ${value}`);
  }
  return {
    year,
    ...(month === undefined ? {} : { month }),
    ...(day === undefined ? {} : { day }),
    ...(hour === undefined ? {} : { hour, minute }),
  };
}

// A spanning event appears in every intersecting historical era without copying the event.
// Ongoing events extend to the map's current year, rather than acquiring an invented end date.
export function chronicleEraPlacements(
  event: Pick<TLChronicleEvent, "_id" | "start" | "end">,
  eras: readonly TLMapEra[],
  currentYear: number,
): Array<{
  eventId: string;
  eraId: string;
  startYear: number;
  endYear: number;
  ongoing: boolean;
}> {
  const endYear = event.end?.year ?? currentYear;
  if (
    !Number.isSafeInteger(event.start.year) ||
    !Number.isSafeInteger(endYear) ||
    endYear < event.start.year
  ) {
    throw new Error("Chronicle event requires an ordered whole-year range.");
  }
  return [...eras]
    .sort((left, right) => left.timelineStartYear - right.timelineStartYear)
    .filter(
      (era) =>
        event.start.year <= era.timelineEndYear &&
        endYear >= era.timelineStartYear,
    )
    .map((era) => ({
      eventId: event._id,
      eraId: era._id,
      startYear:
        era.firstYear +
        Math.max(event.start.year, era.timelineStartYear) -
        era.timelineStartYear,
      endYear:
        era.firstYear +
        Math.min(endYear, era.timelineEndYear) -
        era.timelineStartYear,
      ongoing: event.end === undefined,
    }));
}

// Recover missing nested events once; existing shared records are authoritative.
export function collectLegacyChronicleEvents(
  mapId: string,
  eras: readonly TLMapEra[],
  previous: readonly TLChronicleEvent[],
  now = new Date().toISOString(),
): TLChronicleEvent[] {
  const byLegacy = new Map<string, TLChronicleEvent>();
  const usedIds = new Set<string>();
  const key = (eraId: string, eventId: string) =>
    JSON.stringify([eraId, eventId]);
  for (const event of previous) {
    if (
      event.mapId !== mapId ||
      !event._id ||
      event.id !== event._id ||
      usedIds.has(event._id)
    ) {
      throw new Error(
        "Chronicle records require unique matching identities in this map.",
      );
    }
    usedIds.add(event._id);
    if (event.legacy) {
      const legacyKey = key(event.legacy.eraId, event.legacy.eventId);
      if (byLegacy.has(legacyKey) || event.source)
        throw new Error("Conflicting legacy Chronicle provenance.");
      byLegacy.set(legacyKey, event);
    }
  }
  const eraIds = new Set<string>();
  for (const era of eras) {
    if (era.mapId !== mapId || era.id !== era._id || eraIds.has(era._id)) {
      throw new Error(
        "Chronicle migration requires unique Eras belonging to this map.",
      );
    }
    eraIds.add(era._id);
    validateEraEvents(era);
  }
  const records = [...previous];
  for (const era of eras)
    for (const [order, event] of (era.events ?? []).entries()) {
      const existing = byLegacy.get(key(era._id, event.id));
      if (existing) continue;
      const year = era.timelineStartYear + event.year - era.firstYear;
      if (!Number.isSafeInteger(year))
        throw new Error("Chronicle event year exceeds the safe integer range.");
      let id = event.id;
      if (usedIds.has(id)) id = uuidv7();
      if (usedIds.has(id))
        throw new Error("Could not allocate a unique Chronicle event ID.");
      usedIds.add(id);
      const next: TLChronicleEvent = {
        id,
        _id: id,
        mapId,
        type: "custom",
        name: event.name,
        // Nested Era events are points, not ongoing events.
        start: { year },
        end: { year },
        dateText: event.dateText,
        description: event.description,
        tags: [],
        order,
        references: [],
        npcHistory: structuredClone(event.npcHistory),
        legacy: { eraId: era._id, eventId: event.id, order },
        createdAt: era.createdAt ?? now,
        updatedAt: now,
      };
      records.push(next);
    }
  return records;
}

// https://github.com/Azgaar/Fantasy-Map-Generator/blob/27f484f36a7570ca3698c0758f9a751acc0db92d/src/model/story/events.ts
// https://github.com/Azgaar/Fantasy-Map-Generator/blob/27f484f36a7570ca3698c0758f9a751acc0db92d/src/model/political/battle/replay.ts
// https://github.com/Azgaar/Fantasy-Map-Generator/blob/27f484f36a7570ca3698c0758f9a751acc0db92d/src/model/political/battle/battle.ts
export function mergeImportedChronicleEvents(
  map: MapInf,
  eras: readonly TLMapEra[],
  related: {
    cities: readonly TLCity[];
    countries: readonly TLCountry[];
    cultures: readonly TLCulture[];
    religions: readonly TLReligion[];
    notes: readonly TLNote[];
    military: readonly TLMilitaryEntity[];
  },
  previous: readonly TLChronicleEvent[],
  now = new Date().toISOString(),
): { events: TLChronicleEvent[]; issues: string[] } {
  if (map.chronicleSource === undefined)
    return { events: [...previous], issues: [] };
  const issues: string[] = [];
  const bySource = new Map<number, TLChronicleEvent>();
  const usedIds = new Set<string>();
  for (const event of previous) {
    if (
      event.mapId !== map.mapId ||
      event.id !== event._id ||
      !event._id ||
      usedIds.has(event._id)
    ) {
      throw new Error("Chronicle records have conflicting map identities.");
    }
    usedIds.add(event._id);
    if (event.source) {
      if (bySource.has(event.source.eventId) || event.legacy)
        throw new Error("Conflicting Chronicle source provenance.");
      bySource.set(event.source.eventId, event);
    }
  }
  const sourceIds = new Map<number, string>();
  for (const event of map.chronicleSource) {
    if (!Number.isSafeInteger(event.i) || event.i < 0 || sourceIds.has(event.i))
      throw new Error(
        "Chronicle source IDs must be unique non-negative integers.",
      );
    const id = bySource.get(event.i)?._id ?? uuidv7();
    if (!bySource.has(event.i) && usedIds.has(id))
      throw new Error("Could not allocate a unique Chronicle source ID.");
    sourceIds.set(event.i, id);
    usedIds.add(id);
  }
  const index = <T>(
    rows: readonly T[],
    id: (row: T) => number | string,
  ): Map<number | string, T> => {
    const result = new Map<number | string, T>();
    for (const row of rows) {
      const key = id(row);
      if (result.has(key))
        throw new Error(`Ambiguous Chronicle entity source ID: ${key}.`);
      result.set(key, row);
    }
    return result;
  };
  const countries = index(related.countries, (row) => row.id);
  const cities = index(related.cities, (row) => row.id);
  const cultures = index(related.cultures, (row) => row.id);
  const religions = index(related.religions, (row) => row.i);
  const notes = index(related.notes, (row) => row.id);
  const military = new Map<string, string>();
  for (const unit of related.military) {
    if (
      unit.mapId !== map.mapId ||
      unit.source?.stateId === undefined ||
      unit.source.formationId === undefined
    )
      continue;
    const key = JSON.stringify([unit.source.stateId, unit.source.formationId]);
    if (military.has(key))
      throw new Error("Ambiguous Chronicle regiment identity.");
    military.set(key, unit._id);
  }
  const assignments = [17, 19, 25, 26].map((section) =>
    map.renderingSource?.sections[section]?.split(",").map(Number),
  );
  const fields = [
    "type",
    "name",
    "start",
    "end",
    "description",
    "tags",
    "parentId",
    "references",
    "location",
    "battle",
    "act",
  ] as const;
  type ImportedFields = Pick<TLChronicleEvent, (typeof fields)[number]>;
  const project = (
    event: TLChronicleSourceEvent,
    parentId: string | undefined,
    references: TLChronicleEntityReference[],
  ): ImportedFields => ({
    type: event.type,
    name: event.name,
    start: parseChronicleDate(event.start),
    end: event.end === undefined ? undefined : parseChronicleDate(event.end),
    description: event.note ?? "",
    tags: structuredClone(event.tags ?? []),
    parentId,
    references,
    location:
      event.type === "battle"
        ? { cell: event.cell, x: event.x, y: event.y }
        : undefined,
    battle:
      event.type === "battle"
        ? {
            winner: event.winner ?? null,
            status: structuredClone(event.status ?? ["", ""]),
            replay: structuredClone(event.replay),
            fought: structuredClone(event.fought),
          }
        : undefined,
    act: event.act,
  });
  const same = (left: unknown, right: unknown) =>
    JSON.stringify(left) === JSON.stringify(right);
  const events = previous.filter((event) => !event.source);
  for (const [order, source] of map.chronicleSource.entries()) {
    const references: TLChronicleEntityReference[] = [];
    const seen = new Set<string>();
    const add = (
      type: TLChronicleEntityReference["type"],
      id: number | string,
      role: TLChronicleEntityReference["role"],
      entityId?: string,
      state?: number,
      basis: TLChronicleEntityReference["basis"] = "source",
    ) => {
      const sourceRef = { id, ...(state === undefined ? {} : { state }) };
      const key = JSON.stringify([type, sourceRef, role, basis]);
      if (seen.has(key)) return;
      seen.add(key);
      references.push({
        type,
        role,
        basis,
        target: entityId
          ? { entityId, source: sourceRef }
          : { source: sourceRef },
      });
      if (!entityId && basis !== "replay")
        issues.push(
          `Chronicle event ${source.i}: unresolved ${role} ${type} ${state === undefined ? "" : `${state}:`}${id}; reference retained.`,
        );
    };
    const country = (id: number, role: TLChronicleEntityReference["role"]) =>
      add("country", id, role, countries.get(id)?._id);
    if (source.type === "war" || source.type === "battle") {
      for (const id of source.attackers ?? []) country(id, "attacker");
      for (const id of source.defenders ?? []) country(id, "defender");
    } else if (source.type === "alliance") {
      for (const id of source.states ?? []) country(id, "ally");
    } else if (source.type === "vassalage") {
      if (source.suzerain !== undefined) country(source.suzerain, "suzerain");
      if (source.vassal !== undefined) country(source.vassal, "vassal");
    } else for (const id of source.states ?? []) country(id, "participant");
    if (source.type === "battle") {
      for (const ref of source.regiments ?? []) {
        add(
          "military",
          ref.i,
          "participant",
          military.get(JSON.stringify([ref.state, ref.i])),
          ref.state,
        );
        const note = notes.get(`regiment${ref.state}-${ref.i}`);
        if (note) add("note", note.id, "context", note._id);
      }
      const cell = source.cell;
      if (cell !== undefined) {
        const ids = assignments.map((values) => values?.[cell]);
        if (ids[0])
          add(
            "city",
            ids[0],
            "location",
            cities.get(ids[0])?._id,
            undefined,
            "cell",
          );
        if (ids[1])
          add(
            "culture",
            ids[1],
            "context",
            cultures.get(ids[1])?._id,
            undefined,
            "cell",
          );
        const owner = map.geography?.cells.country[cell] ?? ids[2];
        if (owner !== undefined)
          add(
            "country",
            owner,
            "context",
            countries.get(owner)?._id,
            undefined,
            "cell",
          );
        if (ids[3])
          add(
            "religion",
            ids[3],
            "context",
            religions.get(ids[3])?._id,
            undefined,
            "cell",
          );
      }
      // Replay IDs are historical. Only fought maps their Countries to current owners.
      // Never resolve a replay regiment by a possibly reused current (state, i) pair.
      const replayCountry = (
        id: number,
        role: TLChronicleEntityReference["role"],
      ) => {
        const current = source.fought?.[id] ?? id;
        add(
          "country",
          id,
          role,
          current === 0 ? undefined : countries.get(current)?._id,
          undefined,
          "replay",
        );
      };
      const replayUnit = (
        value: unknown,
        role: TLChronicleEntityReference["role"],
      ) => {
        if (!value || typeof value !== "object" || Array.isArray(value)) return;
        const unit = value as Record<string, unknown>;
        if (
          typeof unit.state !== "number" ||
          !Number.isSafeInteger(unit.state) ||
          unit.state < 0
        )
          return;
        replayCountry(unit.state, role);
        if (
          typeof unit.i === "number" &&
          Number.isSafeInteger(unit.i) &&
          unit.i >= 0
        )
          add("military", unit.i, role, undefined, unit.state, "replay");
      };
      for (const [side, role] of [
        ["attackers", "attacker"],
        ["defenders", "defender"],
      ] as const) {
        const units = source.replay?.[side];
        if (Array.isArray(units))
          for (const unit of units) replayUnit(unit, role);
      }
      const changes = source.replay?.interventions;
      if (Array.isArray(changes))
        for (const change of changes) {
          if (change && typeof change === "object" && change.kind === "add") {
            replayUnit(
              change.regiment,
              change.side === "attackers"
                ? "attacker"
                : change.side === "defenders"
                  ? "defender"
                  : "participant",
            );
          }
        }
      for (const id of Object.keys(source.fought ?? {}))
        replayCountry(Number(id), "context");
    }
    const attached = notes.get(`event${source.i}`);
    if (attached) add("note", attached.id, "context", attached._id);
    const parentId =
      source.parent === undefined
        ? undefined
        : (sourceIds.get(source.parent) ?? bySource.get(source.parent)?._id);
    if (source.parent !== undefined && !parentId)
      issues.push(
        `Chronicle event ${source.i}: parent ${source.parent} is unavailable; source reference retained.`,
      );
    const imported = project(source, parentId, references);
    const existing = bySource.get(source.i);
    const baseline = existing?.source?.baseline as
      | TLChronicleSourceEvent
      | undefined;
    const old = baseline
      ? project(
          baseline,
          existing?.source?.linkBaseline?.parentId,
          existing?.source?.linkBaseline?.references ?? [],
        )
      : undefined;
    const id = sourceIds.get(source.i);
    if (!id) throw new Error("Chronicle source identity was not allocated.");
    const next: TLChronicleEvent = existing
      ? structuredClone(existing)
      : {
          ...imported,
          id,
          _id: id,
          mapId: map.mapId,
          order,
          createdAt: now,
          updatedAt: now,
        };
    const conflicts: string[] = [];
    // Keep edited start/end together; mixing them with a changed source range can invert the dates.
    const editedRange =
      existing &&
      old &&
      (!same(existing.start, old.start) || !same(existing.end, old.end));
    if (existing && !existing.source?.deleted)
      for (const field of fields) {
        if (
          field === "battle" &&
          existing.battle &&
          old?.battle &&
          imported.battle
        ) {
          const battle = structuredClone(existing.battle);
          for (const part of [
            "winner",
            "status",
            "replay",
            "fought",
          ] as const) {
            if (same(existing.battle[part], old.battle[part])) {
              Object.assign(battle, {
                [part]: structuredClone(imported.battle[part]),
              });
            } else if (
              !same(existing.battle[part], imported.battle[part]) &&
              (existing.source?.conflicts?.includes(`battle.${part}`) ||
                existing.source?.conflicts?.includes("battle") ||
                !same(old.battle[part], imported.battle[part]))
            ) {
              conflicts.push(`battle.${part}`);
            }
          }
          next.battle = battle;
          continue;
        }
        if (editedRange && (field === "start" || field === "end")) {
          if (
            !same(existing[field], imported[field]) &&
            (existing.source?.conflicts?.includes(field) ||
              !same(old[field], imported[field]))
          )
            conflicts.push(field);
          continue;
        }
        if (old && same(existing[field], old[field]))
          Object.assign(next, { [field]: structuredClone(imported[field]) });
        else if (
          !same(existing[field], imported[field]) &&
          (existing.source?.conflicts?.includes(field) ||
            (old && !same(old[field], imported[field])))
        )
          conflicts.push(field);
      }
    next.source = {
      ...existing?.source,
      eventId: source.i,
      present: true,
      baseline: structuredClone(source),
      linkBaseline: { parentId, references: structuredClone(references) },
      conflicts,
    };
    if (conflicts.length)
      issues.push(
        `Chronicle event ${source.i}: kept authored changes to ${conflicts.join(", ")} over changed source values.`,
      );
    if (!next.source.deleted) {
      const end = next.end?.year ?? map.settings.options.year;
      if (
        !eras.some(
          (era) =>
            next.start.year <= era.timelineEndYear &&
            end >= era.timelineStartYear,
        )
      ) {
        issues.push(
          `Chronicle event ${source.i} falls outside historical Era coverage; dates retained.`,
        );
      }
    }
    events.push(
      existing && same(existing, next) ? existing : { ...next, updatedAt: now },
    );
  }
  for (const existing of bySource.values())
    if (!sourceIds.has(existing.source?.eventId ?? -1)) {
      const source = existing.source;
      if (!source) continue;
      events.push(
        source.present
          ? {
              ...existing,
              source: { ...source, present: false },
              updatedAt: now,
            }
          : existing,
      );
      issues.push(
        `Chronicle source event ${source.eventId} is absent from the new snapshot; saved event retained.`,
      );
    }
  return { events, issues };
}
