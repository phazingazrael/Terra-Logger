import type { IDBPTransaction } from "idb";
import type {
  TLChronicleDate,
  TLChronicleEdit,
  TLChronicleEvent,
  TLMapEra,
} from "../definitions/History";
import type {
  MapInf,
  TLCity,
  TLCountry,
  TLCulture,
  TLNote,
  TLReligion,
  TLMilitaryEntity,
  TLNPC,
} from "../definitions/TerraLogger";
import {
  collectLegacyChronicleEvents,
  mergeImportedChronicleEvents,
  parseChronicleDate,
} from "../components/HistoryGenerator/eras/eraEvents";
import { initMapsDatabase } from "./connections/mapsDatabase";
import { setCachedStore } from "./mapCache";

type ChronicleTransaction =
  | IDBPTransaction<unknown, string[], "readwrite">
  | IDBPTransaction<unknown, string[], "versionchange">;

const chronicleRoles = [
  "attacker",
  "defender",
  "ally",
  "suzerain",
  "vassal",
  "participant",
  "location",
  "context",
  "commander",
  "combatant",
  "negotiator",
  "witness",
  "affected",
  "orphaned",
  "bereaved",
  "traumatized",
  "displaced",
] as const;

const childImpactRoles = new Set([
  "witness",
  "affected",
  "orphaned",
  "bereaved",
  "traumatized",
  "displaced",
]);

function validateNPCChronicleRole(
  event: Pick<TLChronicleEdit["after"], "type" | "start" | "end">,
  role: string,
  npc: TLNPC,
  currentYear: number | undefined,
): void {
  if (!Number.isFinite(npc.age) || currentYear === undefined) return;
  const birthYear = currentYear - Number(npc.age);
  const eventEndYear = event.end?.year ?? event.start.year;
  if (eventEndYear < birthYear) {
    throw new Error(
      "An NPC cannot be linked to an event that ended before they were born.",
    );
  }
  if (childImpactRoles.has(role)) return;
  const ageAtStart = event.start.year - birthYear;
  const militaryRole = [
    "attacker",
    "defender",
    "ally",
    "commander",
    "combatant",
  ].includes(role);
  if (militaryRole) {
    if (!["war", "battle"].includes(event.type)) {
      throw new Error(
        "Military NPC roles are only available for wars and battles.",
      );
    }
    if (ageAtStart < 14)
      throw new Error(
        "Military NPC roles require an NPC to be at least 14 when the event begins.",
      );
    return;
  }
  if (["negotiator", "suzerain", "vassal"].includes(role)) {
    if (!["alliance", "vassalage", "custom"].includes(event.type)) {
      throw new Error(
        "Diplomatic NPC roles are only available for alliance, vassalage, or custom events.",
      );
    }
    if (ageAtStart < 16)
      throw new Error(
        "Diplomatic NPC roles require an NPC to be at least 16 when the event begins.",
      );
    return;
  }
  if (
    role === "participant" &&
    ["war", "battle"].includes(event.type) &&
    ageAtStart < 14
  ) {
    throw new Error(
      "War and battle participants must be at least 14 when the event begins. Use an impact role for children affected by the event.",
    );
  }
}

function validateEditedDate(date: TLChronicleDate): void {
  const fields = ["year", "month", "day", "hour", "minute"] as const;
  if (
    !date ||
    typeof date !== "object" ||
    Array.isArray(date) ||
    Object.keys(date).some((key) => !fields.some((field) => field === key))
  ) {
    throw new Error(
      "Chronicle dates require a year and supported date components.",
    );
  }
  const pad = (value: number) => String(value).padStart(2, "0");
  const text =
    `${date.year}${date.month === undefined ? "" : `-${pad(date.month)}`}` +
    `${date.day === undefined ? "" : `-${pad(date.day)}`}` +
    `${date.hour === undefined ? "" : `T${pad(date.hour)}:${pad(date.minute ?? Number.NaN)}`}`;
  const parsed = parseChronicleDate(text);
  if (fields.some((field) => parsed[field] !== date[field])) {
    throw new Error(
      "Chronicle date components must retain their supported precision.",
    );
  }
}

// The caller owns commit/abort and cache publication. Source baselines are immutable.
export async function applyChronicleEdits(
  tx: ChronicleTransaction,
  mapId: string,
  edits: readonly TLChronicleEdit[],
): Promise<TLChronicleEvent[]> {
  const store = tx.objectStore("chronicleEvents");
  const ids = new Set<string>();
  const pending: TLChronicleEvent[] = [];
  const now = new Date().toISOString();
  const targets = new Set<string>();
  const npcsById = new Map<string, TLNPC>();
  let currentYear: number | undefined;
  const collections = [
    ["city", "cities"],
    ["country", "countries"],
    ["culture", "cultures"],
    ["religion", "religions"],
    ["npc", "npcs"],
    ["note", "notes"],
    ["poi", "pointsOfInterest"],
    ["military", "military"],
  ] as const;
  if (edits.length)
    for (const [type, storeName] of collections) {
      const records = (await tx
        .objectStore(storeName)
        .index("mapIdIndex")
        .getAll(mapId)) as Array<{ _id: string }>;
      if (storeName === "npcs")
        for (const npc of records as TLNPC[]) npcsById.set(npc._id, npc);
      for (const record of records) {
        targets.add(JSON.stringify([type, record._id]));
      }
    }
  if (edits.length) {
    const eras = (await tx
      .objectStore("eras")
      .index("mapIdIndex")
      .getAll(mapId)) as TLMapEra[];
    currentYear =
      eras.find((era) => era.status === "current")?.timelineEndYear ??
      Math.max(...eras.map((era) => era.timelineEndYear));
    if (!Number.isFinite(currentYear)) currentYear = undefined;
  }
  for (const edit of edits) {
    if (
      !edit?.before ||
      !edit.after ||
      typeof edit.removed !== "boolean" ||
      ids.has(edit.before._id)
    ) {
      throw new Error(
        "Chronicle edits require unique record snapshots and a removal flag.",
      );
    }
    ids.add(edit.before._id);
    const current = (await store.get(edit.before._id)) as
      | TLChronicleEvent
      | undefined;
    if (
      !current ||
      current.mapId !== mapId ||
      current.id !== current._id ||
      JSON.stringify(current) !== JSON.stringify(edit.before)
    ) {
      throw new Error(
        "This Chronicle event has changed. Reload it before saving.",
      );
    }
    const after = edit.after;
    if (
      typeof after.type !== "string" ||
      !after.type.trim() ||
      (after.act !== undefined && typeof after.act !== "string")
    ) {
      throw new Error(
        "Chronicle edits require an event type and optional action text.",
      );
    }
    if (after.location !== undefined) {
      const location = after.location;
      if (
        !location ||
        typeof location !== "object" ||
        Array.isArray(location) ||
        Object.keys(location).some(
          (key) => !["cell", "x", "y"].includes(key),
        ) ||
        (location.cell !== undefined &&
          (!Number.isSafeInteger(location.cell) || location.cell < 0)) ||
        (location.x === undefined) !== (location.y === undefined) ||
        (location.x !== undefined && !Number.isFinite(location.x)) ||
        (location.y !== undefined && !Number.isFinite(location.y))
      ) {
        throw new Error(
          "Event locations require an optional non-negative cell and a finite coordinate pair.",
        );
      }
    }
    if (after.type === "battle" && after.battle === undefined) {
      throw new Error("Battle events require winner and side-status details.");
    }
    if (
      after.battle !== undefined &&
      (!after.battle ||
        typeof after.battle !== "object" ||
        Array.isArray(after.battle) ||
        ![null, "attackers", "defenders"].includes(after.battle.winner) ||
        !Array.isArray(after.battle.status) ||
        after.battle.status.length !== 2 ||
        after.battle.status.some((status) => typeof status !== "string"))
    ) {
      throw new Error(
        "Battle details require a supported winner and exactly two text statuses.",
      );
    }
    if (
      !Array.isArray(after.references) ||
      (after.parentId !== undefined &&
        (typeof after.parentId !== "string" || !after.parentId))
    ) {
      throw new Error(
        "Chronicle relationships require a reference list and an optional parent identity.",
      );
    }
    const previousReferences = new Set(
      current.references.map((reference) => JSON.stringify(reference)),
    );
    const referenceKeys = new Set<string>();
    for (const reference of after.references) {
      const key = JSON.stringify(reference);
      if (referenceKeys.has(key))
        throw new Error("A Chronicle reference cannot be repeated.");
      referenceKeys.add(key);
      // Keep existing historical/unresolved references without guessing new targets.
      if (previousReferences.has(key)) continue;
      if (
        !reference ||
        reference.basis !== undefined ||
        !reference.target ||
        typeof reference.target.entityId !== "string" ||
        !reference.target.entityId ||
        Object.keys(reference.target).length !== 1 ||
        !chronicleRoles.includes(
          reference.role as (typeof chronicleRoles)[number],
        ) ||
        !targets.has(
          JSON.stringify([reference.type, reference.target.entityId]),
        )
      ) {
        throw new Error(
          "New Chronicle references must identify an available entity in this map.",
        );
      }
      if (reference.type === "npc") {
        const npc = npcsById.get(reference.target.entityId);
        if (!npc)
          throw new Error(
            "New Chronicle NPC references must identify an available NPC in this map.",
          );
        validateNPCChronicleRole(after, reference.role, npc, currentYear);
      }
    }
    if (
      typeof after.name !== "string" ||
      !after.name.trim() ||
      typeof after.description !== "string" ||
      (after.dateText !== undefined && typeof after.dateText !== "string") ||
      !Number.isSafeInteger(after.order) ||
      after.order < 0 ||
      !Array.isArray(after.tags) ||
      after.tags.some((tag) => typeof tag !== "string") ||
      (after.npcHistory !== undefined && !Array.isArray(after.npcHistory))
    ) {
      throw new Error(
        "Chronicle edits require a name, text details, tags and a non-negative whole order.",
      );
    }
    if (
      after.origin !== undefined &&
      (!after.origin ||
        after.origin.kind !== "npc-history" ||
        typeof after.origin.npcId !== "string" ||
        !after.origin.npcId ||
        typeof after.origin.entryId !== "string" ||
        !after.origin.entryId)
    ) {
      throw new Error(
        "Chronicle event origins must identify their NPC history entry.",
      );
    }
    validateEditedDate(after.start);
    if (after.end !== undefined) {
      validateEditedDate(after.end);
      // Missing end components include the remainder of that year/month/day.
      const start = [
        after.start.year,
        after.start.month ?? 1,
        after.start.day ?? 1,
        after.start.hour ?? 0,
        after.start.minute ?? 0,
      ];
      const end = [
        after.end.year,
        after.end.month ?? 12,
        after.end.day ?? 31,
        after.end.hour ?? 23,
        after.end.minute ?? 59,
      ];
      const differing = start.findIndex((value, index) => value !== end[index]);
      if (differing !== -1 && start[differing] > end[differing]) {
        throw new Error("A Chronicle event cannot end before it starts.");
      }
    }
    const links = new Set<string>();
    for (const link of after.npcHistory ?? []) {
      if (
        !link ||
        typeof link.npcId !== "string" ||
        !link.npcId ||
        typeof link.entryId !== "string" ||
        !link.entryId
      ) {
        throw new Error(
          "NPC history links require an NPC and history-entry identity.",
        );
      }
      const key = JSON.stringify([link.npcId, link.entryId]);
      if (links.has(key))
        throw new Error(
          "An NPC history entry cannot be linked twice to one event.",
        );
      links.add(key);
    }
    if (
      after.origin &&
      !links.has(JSON.stringify([after.origin.npcId, after.origin.entryId]))
    ) {
      throw new Error(
        "A promoted Chronicle event must retain its source NPC history link.",
      );
    }
    pending.push({
      ...current,
      type: after.type.trim(),
      location: structuredClone(after.location),
      act: after.act,
      // Replay JSON and historical mappings are not editable through this payload.
      battle:
        after.battle === undefined
          ? current.battle
          : {
              ...current.battle,
              winner: after.battle.winner,
              status: [after.battle.status[0], after.battle.status[1]],
            },
      name: after.name.trim(),
      description: after.description,
      start: structuredClone(after.start),
      end: structuredClone(after.end),
      dateText: after.dateText,
      tags: [...after.tags],
      order: after.order,
      content: structuredClone(after.content),
      npcHistory: structuredClone(after.npcHistory),
      origin: structuredClone(after.origin),
      parentId: after.parentId,
      references: structuredClone(after.references),
      deleted: edit.removed,
      source: current.source
        ? { ...current.source, deleted: edit.removed }
        : undefined,
      updatedAt: now,
    });
  }
  const previous = (await store
    .index("mapIdIndex")
    .getAll(mapId)) as TLChronicleEvent[];
  const graph = new Map(previous.map((event) => [event._id, event]));
  for (const event of pending) graph.set(event._id, event);
  for (const event of pending) {
    const old = previous.find((item) => item._id === event._id);
    const parent = event.parentId ? graph.get(event.parentId) : undefined;
    if (
      event.parentId !== old?.parentId &&
      event.parentId &&
      (!parent || parent.deleted || parent.source?.deleted)
    ) {
      throw new Error(
        "A new parent must be an available Chronicle event in this map.",
      );
    }
    const visited = new Set<string>([event._id]);
    let parentId = event.parentId;
    while (parentId) {
      if (visited.has(parentId))
        throw new Error("Chronicle parent relationships cannot form a cycle.");
      visited.add(parentId);
      parentId = graph.get(parentId)?.parentId;
    }
  }
  // Validate the entire batch before issuing its first event write.
  for (const event of pending) await store.put(event);
  return (await store.index("mapIdIndex").getAll(mapId)) as TLChronicleEvent[];
}

function chronicleEditAfter(event: TLChronicleEvent): TLChronicleEdit["after"] {
  return {
    name: event.name,
    description: event.description,
    start: event.start,
    end: event.end,
    dateText: event.dateText,
    tags: event.tags,
    order: event.order,
    npcHistory: event.npcHistory,
    origin: event.origin,
    content: event.content,
    parentId: event.parentId,
    references: event.references,
    type: event.type,
    location: event.location,
    act: event.act,
    battle: event.battle
      ? { winner: event.battle.winner, status: event.battle.status }
      : undefined,
  };
}

// NPC history and its promoted Chronicle events must commit together. The
// native history record remains intact so removing the shared event is a safe
// return to NPC-only history rather than a lossy conversion.
export async function saveNPCWithChronicleChanges(
  mapId: string,
  npc: TLNPC,
  expected: TLNPC,
  edits: readonly TLChronicleEdit[],
  created: readonly TLChronicleEvent[],
): Promise<void> {
  const db = await initMapsDatabase();
  const tx = db.transaction(
    [
      "maps",
      "npcs",
      "eras",
      "chronicleEvents",
      "cities",
      "countries",
      "cultures",
      "religions",
      "notes",
      "pointsOfInterest",
      "military",
    ],
    "readwrite",
  );
  const done = tx.done;
  void done.catch(() => {});
  try {
    const current = (await tx.objectStore("npcs").get(npc._id)) as
      | TLNPC
      | undefined;
    if (
      !current ||
      current.mapId !== mapId ||
      JSON.stringify(current) !== JSON.stringify(expected)
    ) {
      throw new Error("This NPC has changed. Reload it before saving.");
    }
    if (npc.mapId !== mapId || npc._id !== expected._id) {
      throw new Error("NPC changes must retain the active map and identity.");
    }
    await tx.objectStore("npcs").put(npc);
    const eventStore = tx.objectStore("chronicleEvents");
    for (const event of created) {
      if (
        event.mapId !== mapId ||
        event._id !== event.id ||
        (await eventStore.get(event._id))
      ) {
        throw new Error(
          "A promoted Chronicle event has an invalid or duplicate identity.",
        );
      }
      await eventStore.add(event);
    }
    const createdIds = new Set(created.map((event) => event._id));
    const createdEdits = created.map(
      (event) =>
        edits.find((edit) => edit.before._id === event._id) ?? {
          before: event,
          after: chronicleEditAfter(event),
          removed: false,
        },
    );
    await applyChronicleEdits(tx, mapId, [
      ...createdEdits,
      ...edits.filter((edit) => !createdIds.has(edit.before._id)),
    ]);
    await done;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* A failed request may already have aborted it. */
    }
    await done.catch(() => {});
    throw error;
  }
  const [npcs, events] = await Promise.all([
    db.getAllFromIndex("npcs", "mapIdIndex", mapId) as Promise<TLNPC[]>,
    db.getAllFromIndex("chronicleEvents", "mapIdIndex", mapId) as Promise<
      TLChronicleEvent[]
    >,
  ]);
  setCachedStore(mapId, "npcs", npcs);
  setCachedStore(mapId, "chronicleEvents", events);
}

// The caller owns commit/abort: Era changes and their shared events must remain atomic.
export async function synchronizeLegacyChronicleEvents(
  tx: ChronicleTransaction,
  mapId: string,
  eras: readonly TLMapEra[],
): Promise<TLChronicleEvent[]> {
  const store = tx.objectStore("chronicleEvents");
  const previous = (await store
    .index("mapIdIndex")
    .getAll(mapId)) as TLChronicleEvent[];
  const records = collectLegacyChronicleEvents(mapId, eras, previous);
  for (const event of records) {
    const existing = (await store.get(event._id)) as
      | TLChronicleEvent
      | undefined;
    if (existing && existing.mapId !== mapId)
      throw new Error("This Chronicle ID belongs to another map.");
    await store.put(event);
  }
  // Remove the old arrays only after every recovered event has been written.
  for (const era of eras)
    if ("events" in era) {
      const record = { ...era };
      delete record.events;
      await tx.objectStore("eras").put(record);
    }
  return records;
}

// Import and migration share this caller-owned transaction; reimport cannot erase authored events.
export async function importChronicleEvents(
  tx: ChronicleTransaction,
  map: MapInf,
  eras: readonly TLMapEra[],
): Promise<{ events: TLChronicleEvent[]; issues: string[] }> {
  const previous = await synchronizeLegacyChronicleEvents(tx, map.mapId, eras);
  if (map.chronicleSource === undefined)
    return { events: previous, issues: [] };
  const [cities, countries, cultures, religions, notes, military] =
    await Promise.all([
      tx.objectStore("cities").index("mapIdIndex").getAll(map.mapId) as Promise<
        TLCity[]
      >,
      tx
        .objectStore("countries")
        .index("mapIdIndex")
        .getAll(map.mapId) as Promise<TLCountry[]>,
      tx
        .objectStore("cultures")
        .index("mapIdIndex")
        .getAll(map.mapId) as Promise<TLCulture[]>,
      tx
        .objectStore("religions")
        .index("mapIdIndex")
        .getAll(map.mapId) as Promise<TLReligion[]>,
      tx.objectStore("notes").index("mapIdIndex").getAll(map.mapId) as Promise<
        TLNote[]
      >,
      tx
        .objectStore("military")
        .index("mapIdIndex")
        .getAll(map.mapId) as Promise<TLMilitaryEntity[]>,
    ]);
  const result = mergeImportedChronicleEvents(
    map,
    eras,
    { cities, countries, cultures, religions, notes, military },
    previous,
  );
  const store = tx.objectStore("chronicleEvents");
  for (const event of result.events) {
    const existing = (await store.get(event._id)) as
      | TLChronicleEvent
      | undefined;
    if (existing && existing.mapId !== map.mapId)
      throw new Error("This Chronicle ID belongs to another map.");
    await store.put(event);
  }
  return result;
}
