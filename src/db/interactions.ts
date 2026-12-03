import {
  synchronizeAtlasEntities,
  transferEntityNotes,
  preparePOIOrMilitarySave,
} from "./atlasEntities";
import { getImportedNoteKey } from "../components/UploadMap/utils/mergeMapEntities";
import { importChronicleEvents } from "./chronicle";
import {
  refreshDevelopmentSummaries,
  createMapEraRecords,
  getMapEras,
  mapWithEraRecords,
  mapWithoutEraRecords,
  refreshNPCEraReferences,
  validateMapEras,
} from "../components/HistoryGenerator/eras/mapEras";
import type { TLDevelopmentalEra, TLMapEra } from "../definitions/History";
import { applyGeographyChanges } from "../components/atlas/core/geography";
import type { IDBPTransaction } from "idb";
import { isPersistentNPC } from "../components/NPC/persistence/normalize";
import type { AtlasRelatedEntities, AtlasMapSave } from "../definitions/Atlas";
import {
  aggregateEconomyTrade,
  normalizeTradeEntries,
} from "../components/Util/economy";
import {
  cityEconomyField,
  countryEconomyField,
  sharedEconomyField,
  validateEconomyValue,
} from "../components/atlas/core/economyFields";
import {
  initMapsDatabase,
  type MapDatabaseStore,
  type MapScopedStore,
  mapDatabaseStores,
  mapScopedStores,
} from "./connections/mapsDatabase";
import { clearMapCache } from "./mapCache";
import type {
  MapInf,
  TLMapInfo,
  TLCity,
  TLCountry,
  TLNPC,
  TLNote,
  TLPointOfInterest,
  TLMilitaryEntity,
} from "../definitions/TerraLogger";
import { refreshCountryEconomies } from "../components/Util/economy";

// biome-ignore lint/suspicious/noExplicitAny: Store determines the record shape.
export async function addDataToStore(storeName: MapDatabaseStore, data: any) {
  const db = await initMapsDatabase();
  await db.add(storeName, data);
}

export type NPCPopulationSnapshot = {
  mapId: string;
  records: Required<AtlasRelatedEntities> & {
    maps: MapInf[];
    nameBases: TLMapInfo["nameBases"];
  };
};

type NPCPopulationTransaction =
  | IDBPTransaction<unknown, string[], "readonly">
  | IDBPTransaction<unknown, string[], "readwrite">;

async function readNPCPopulationSnapshot(
  tx: NPCPopulationTransaction,
  mapId: string,
): Promise<NPCPopulationSnapshot> {
  const records = {} as NPCPopulationSnapshot["records"];
  for (const name of mapDatabaseStores) {
    const rows = await tx.objectStore(name).index("mapIdIndex").getAll(mapId);
    Reflect.set(records, name, rows);
  }
  if (records.maps.length !== 1 || records.maps[0].mapId !== mapId) {
    throw new Error("NPC generation requires a unique, fully imported map.");
  }
  return { mapId, records };
}

export async function getNPCPopulationSnapshot(
  mapId: string,
): Promise<NPCPopulationSnapshot> {
  if (!mapId) throw new Error("NPC generation requires a map identity.");
  const db = await initMapsDatabase();
  const tx = db.transaction(mapDatabaseStores, "readonly");
  const done = tx.done;
  void done.catch(() => {});
  try {
    const snapshot = await readNPCPopulationSnapshot(tx, mapId);
    await done;
    return snapshot;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* The read transaction may already have completed. */
    }
    await done.catch(() => {});
    throw error;
  }
}

function populationRowsEqual(
  left: readonly unknown[],
  right: readonly unknown[],
): boolean {
  function identity(value: unknown): string {
    if (!value || typeof value !== "object") return "";
    return String(Reflect.get(value, "_id") ?? Reflect.get(value, "id") ?? "");
  }
  const ordered = (rows: readonly unknown[]) =>
    [...rows].sort((a, b) => identity(a).localeCompare(identity(b)));
  return JSON.stringify(ordered(left)) === JSON.stringify(ordered(right));
}

/** Generation runs outside IndexedDB; only validation and writes run in this transaction. */
export async function saveNPCPopulation(
  snapshot: NPCPopulationSnapshot,
  population: readonly TLNPC[],
): Promise<number> {
  const db = await initMapsDatabase();
  const tx = db.transaction(mapDatabaseStores, "readwrite");
  const done = tx.done;
  void done.catch(() => {});
  try {
    const current = await readNPCPopulationSnapshot(tx, snapshot.mapId);
    for (const name of mapDatabaseStores) {
      if (!populationRowsEqual(current.records[name], snapshot.records[name])) {
        throw new Error(
          `Map data changed during NPC generation (${name}). The map is saved, but this NPC batch was not saved. Run generation again from the updated map.`,
        );
      }
    }
    const before = new Map(snapshot.records.npcs.map((npc) => [npc._id, npc]));
    const ids = new Set<string>();
    for (const npc of population) {
      if (
        !isPersistentNPC(npc) ||
        !npc._id ||
        npc.mapId !== snapshot.mapId ||
        ids.has(npc._id)
      ) {
        throw new Error(
          "Generated NPCs require unique identities and must belong to this map.",
        );
      }
      ids.add(npc._id);
    }
    if ([...before.keys()].some((id) => !ids.has(id))) {
      throw new Error("NPC generation cannot remove existing NPCs.");
    }
    const targets = new Map<string, Set<string>>([
      ["country", new Set(snapshot.records.countries.map((row) => row._id))],
      ["city", new Set(snapshot.records.cities.map((row) => row._id))],
      ["culture", new Set(snapshot.records.cultures.map((row) => row._id))],
      ["religion", new Set(snapshot.records.religions.map((row) => row._id))],
      ["military", new Set(snapshot.records.military.map((row) => row._id))],
      ["poi", new Set(snapshot.records.pointsOfInterest.map((row) => row._id))],
      ["npc", ids],
    ]);
    const refreshed = refreshNPCEraReferences(
      [...population],
      snapshot.records.eras,
    );
    let written = 0;
    for (const npc of refreshed) {
      const previous = before.get(npc._id);
      if (previous && populationRowsEqual([previous], [npc])) continue;
      const oldRelationships = new Map(
        (previous?.relationships ?? []).map((item) => [item.id, item]),
      );
      for (const item of npc.relationships) {
        if (
          JSON.stringify(oldRelationships.get(item.id)) === JSON.stringify(item)
        )
          continue;
        if (!targets.get(item.relatedEntityType)?.has(item.relatedEntityId)) {
          throw new Error(
            `NPC ${npc._id} references an unavailable ${item.relatedEntityType}: ${item.relatedEntityId}.`,
          );
        }
      }
      // add rejects collisions with NPCs belonging to another map.
      if (previous) await tx.objectStore("npcs").put(npc);
      else await tx.objectStore("npcs").add(npc);
      written += 1;
    }
    await done;
    clearMapCache(snapshot.mapId);
    return written;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* A failed request may already have aborted the transaction. */
    }
    await done.catch(() => {});
    throw Object.assign(
      new Error(
        "NPC population was not saved. The completed base map remains available.",
      ),
      { cause: error },
    );
  }
}

export async function savePOIOrMilitary(
  store: "pointsOfInterest" | "military",
  key: string,
  input: TLPointOfInterest | TLMilitaryEntity,
  create = false,
): Promise<TLPointOfInterest | TLMilitaryEntity> {
  const db = await initMapsDatabase();
  const tx = db.transaction([store, "maps", "countries"], "readwrite");
  const done = tx.done;
  void done.catch(() => {});
  try {
    const previous = (await tx.objectStore(store).get(key)) as
      | TLPointOfInterest
      | TLMilitaryEntity
      | undefined;
    if (create ? previous !== undefined : previous === undefined) {
      throw new Error(
        create
          ? "This entity identity is already in use."
          : "This entity no longer exists. Reload the page.",
      );
    }
    const maps = (await tx
      .objectStore("maps")
      .index("mapIdIndex")
      .getAll(input.mapId)) as MapInf[];
    if (maps.length !== 1)
      throw new Error("Saving this entity requires a unique map record.");
    const countries = (await tx
      .objectStore("countries")
      .index("mapIdIndex")
      .getAll(input.mapId)) as TLCountry[];
    const next = preparePOIOrMilitarySave(
      store,
      key,
      input,
      previous,
      maps[0],
      countries,
    );
    await tx.objectStore(store).put(next);
    await done;
    return next;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* The request may already have aborted the transaction. */
    }
    await done.catch(() => {});
    throw error;
  }
}

export async function getFullStore<T = unknown>(
  storeName: MapDatabaseStore,
): Promise<T[]> {
  const db = await initMapsDatabase();
  return db.getAll(storeName) as Promise<T[]>;
}

export async function updateDataInStore(
  storeName: MapDatabaseStore,
  key: IDBValidKey,
  // biome-ignore lint/suspicious/noExplicitAny: Store determines the record shape.
  updatedData: any,
) {
  const db = await initMapsDatabase();
  const tx = db.transaction(storeName, "readwrite");
  const store = tx.objectStore(storeName);

  if (store.keyPath) {
    await store.put(updatedData);
  } else {
    await store.put(updatedData, key);
  }

  await tx.done;
}

export async function deletePOIOrMilitary(
  store: "pointsOfInterest" | "military",
  key: string,
  mapId: string,
): Promise<void> {
  const db = await initMapsDatabase();
  const tx = db.transaction(["maps", "npcs", store], "readwrite");
  const done = tx.done;
  void done.catch(() => {});
  try {
    const entity = (await tx.objectStore(store).get(key)) as
      | TLPointOfInterest
      | TLMilitaryEntity
      | undefined;
    if (!entity || entity.mapId !== mapId)
      throw new Error("This entity is unavailable in the active map.");
    const maps = (await tx
      .objectStore("maps")
      .index("mapIdIndex")
      .getAll(mapId)) as MapInf[];
    if (maps.length !== 1)
      throw new Error("Entity deletion requires a unique saved map.");
    const map = maps[0];
    const type = store === "pointsOfInterest" ? "poi" : "military";
    const receipts = (map.entityNoteReceipts ?? []).filter(
      (receipt) =>
        receipt.mapId === mapId &&
        receipt.owner.type === type &&
        receipt.owner.entityId === key,
    );
    const point =
      store === "pointsOfInterest" ? (entity as TLPointOfInterest) : undefined;
    const formation =
      store === "military" ? (entity as TLMilitaryEntity) : undefined;
    const noteSourceIds = [
      ...new Set([
        ...(point?.source?.markerId === undefined
          ? []
          : [`marker${point.source.markerId}`]),
        ...(point?.source?.labelId === undefined
          ? []
          : [`addedLabel${point.source.labelId}`]),
        ...(formation?.source?.stateId === undefined ||
        formation.source.formationId === undefined
          ? []
          : [
              `regiment${formation.source.stateId}-${formation.source.formationId}`,
            ]),
        ...(entity.source?.notes ?? []).map((note) =>
          getImportedNoteKey(note.id),
        ),
        ...receipts.map((receipt) => receipt.sourceId),
      ]),
    ];
    const deletion = {
      type,
      entityId: key,
      name: entity.name,
      sourceKey: entity.source?.key,
      noteSourceIds,
      deletedAt: new Date().toISOString(),
    } as const;
    await tx
      .objectStore("maps")
      .put({
        ...map,
        entityDeletions: [
          ...(map.entityDeletions ?? []).filter(
            (entry) => entry.type !== type || entry.entityId !== key,
          ),
          deletion,
        ],
      });
    const npcs = (await tx
      .objectStore("npcs")
      .index("mapIdIndex")
      .getAll(mapId)) as TLNPC[];
    for (const npc of npcs) {
      const relationships = npc.relationships.filter(
        (relationship) =>
          relationship.relatedEntityType !== type ||
          relationship.relatedEntityId !== key,
      );
      if (relationships.length !== npc.relationships.length)
        await tx.objectStore("npcs").put({ ...npc, relationships });
    }
    // History, Chronicle references and import snapshots retain their historical identities.
    await tx.objectStore(store).delete(key);
    await done;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* A failed request may already have aborted the transaction. */
    }
    await done.catch(() => {});
    throw error;
  }
  clearMapCache(mapId);
}

export async function deleteDataFromStore(
  storeName: MapDatabaseStore,
  key: IDBValidKey,
) {
  const db = await initMapsDatabase();
  await db.delete(storeName, key);
}

export async function queryDataFromStore<T = unknown>(
  storeName: MapScopedStore,
  indexName: "mapIdIndex",
  query: IDBValidKey | IDBKeyRange,
): Promise<T[]> {
  const db = await initMapsDatabase();
  return db.getAllFromIndex(storeName, indexName, query) as Promise<T[]>;
}

async function deleteIndexedMapRecords(
  // biome-ignore lint/suspicious/noExplicitAny: Transaction spans all map stores.
  tx: any,
  storeName: MapScopedStore,
  mapId: string,
): Promise<void> {
  const store = tx.objectStore(storeName);
  const keys = await store.index("mapIdIndex").getAllKeys(mapId);
  await Promise.all(keys.map((key: IDBValidKey) => store.delete(key)));
}

export async function deleteEntireMapData(mapId: string): Promise<void> {
  const db = await initMapsDatabase();
  const tx = db.transaction(mapDatabaseStores, "readwrite");

  await Promise.all(
    mapScopedStores.map((storeName) =>
      deleteIndexedMapRecords(tx, storeName, mapId),
    ),
  );

  const mapsStore = tx.objectStore("maps");
  const mapKeys = await mapsStore.index("mapIdIndex").getAllKeys(mapId);
  await Promise.all(mapKeys.map((key) => mapsStore.delete(key)));

  // Support legacy map rows whose primary key is the map ID.
  await mapsStore.delete(mapId);

  await tx.done;
  clearMapCache(mapId);
}

export async function saveImportedMapRecords(
  mapId: string,
  replace: boolean,
  records: readonly { storeName: MapDatabaseStore; value: unknown }[],
  onWritten: (index: number) => void,
): Promise<{
  erasCreated: number;
  erasPreserved: number;
  chronicleEvents: number;
  chronicleSourceEvents: number;
  chronicleIssues: string[];
  pointsOfInterest: number;
  military: number;
  entityIssues: string[];
  entityNotesRetired: number;
  remainingNotes: number;
}> {
  for (const record of records) {
    const value = record.value;
    if (
      !value ||
      typeof value !== "object" ||
      !("mapId" in value) ||
      value.mapId !== mapId
    ) {
      throw new Error("Imported records must belong to the selected map.");
    }
    if (
      record.storeName === "pointsOfInterest" ||
      record.storeName === "military" ||
      record.storeName === "chronicleEvents" ||
      record.storeName === "tags" ||
      record.storeName === "eras" ||
      record.storeName === "developmentalEras"
    ) {
      throw new Error(
        "Map import does not directly replace tags, eras, Chronicle events, POI records or Military records.",
      );
    }
  }

  const db = await initMapsDatabase();
  const tx = db.transaction(mapDatabaseStores, "readwrite");

  // Observe transaction failure immediately, including synchronous clone errors.
  const done = tx.done;
  void done.catch(() => {});

  let entities = { pointsOfInterest: 0, military: 0, issues: [] as string[] };
  let entityNotesRetired = 0;
  let remainingNotes = 0;
  let chronicleEvents = 0;
  let chronicleSourceEvents = 0;
  let chronicleIssues: string[] = [];
  let erasCreated = 0;
  let erasPreserved = 0;
  let context = "Replacing existing map records";
  try {
    const previousMaps = (await tx
      .objectStore("maps")
      .index("mapIdIndex")
      .getAll(mapId)) as MapInf[];
    if (previousMaps.length > 1)
      throw new Error("Entity Note transfers require a unique saved map.");
    const receipts = previousMaps[0]?.entityNoteReceipts ?? [];
    const deletions = previousMaps[0]?.entityDeletions ?? [];
    const deletedNoteSources = new Set(
      deletions.flatMap((entry) => entry.noteSourceIds),
    );
    const previousNotes = (await tx
      .objectStore("notes")
      .index("mapIdIndex")
      .getAll(mapId)) as TLNote[];
    const retainedNoteSources = new Set(
      previousNotes.map((note) => getImportedNoteKey(note.id)),
    );
    if (replace) {
      for (const storeName of mapScopedStores) {
        if (
          storeName === "pointsOfInterest" ||
          storeName === "military" ||
          storeName === "chronicleEvents" ||
          storeName === "tags" ||
          storeName === "eras" ||
          storeName === "developmentalEras"
        )
          continue;
        await deleteIndexedMapRecords(tx, storeName, mapId);
      }

      const maps = tx.objectStore("maps");
      const keys = await maps.index("mapIdIndex").getAllKeys(mapId);
      for (const key of keys) await maps.delete(key);
      // Support legacy map rows whose primary key is the map ID.
      await maps.delete(mapId);
    }

    for (let index = 0; index < records.length; index += 1) {
      const record = records[index];
      // Existing conflict Notes remain recoverable; fresh source copies of deleted entities stay retired.
      if (record.storeName === "notes") {
        const sourceId = getImportedNoteKey((record.value as TLNote).id);
        if (
          deletedNoteSources.has(sourceId) &&
          !retainedNoteSources.has(sourceId)
        ) {
          onWritten(index);
          continue;
        }
      }
      // add rejects ID collisions instead of overwriting another map's record.
      context = `Writing ${record.storeName} record ${index + 1} of ${records.length}`;
      await tx
        .objectStore(record.storeName)
        .add(
          record.storeName === "maps"
            ? {
                ...(record.value as MapInf),
                entityNoteReceipts: structuredClone(receipts),
                entityDeletions: structuredClone(deletions),
              }
            : record.value,
        );
      onWritten(index);
    }

    context = "Saving eras and refreshing NPC era references";
    const maps = (await tx
      .objectStore("maps")
      .index("mapIdIndex")
      .getAll(mapId)) as MapInf[];
    if (maps.length !== 1)
      throw new Error("Imported eras require a unique map record.");
    const existingEras = (await tx
      .objectStore("eras")
      .index("mapIdIndex")
      .getAll(mapId)) as TLMapEra[];
    const initialEras = existingEras.length
      ? existingEras
      : createMapEraRecords(maps[0]).eras;
    const projected = mapWithEraRecords(maps[0], initialEras);
    const eras = getMapEras(projected);
    validateMapEras(eras, mapId);
    erasCreated = existingEras.length ? 0 : eras.length;
    erasPreserved = existingEras.length;
    for (const era of eras) await tx.objectStore("eras").put(era);
    await tx.objectStore("maps").put(mapWithoutEraRecords(projected));
    const npcs = (await tx
      .objectStore("npcs")
      .index("mapIdIndex")
      .getAll(mapId)) as TLNPC[];
    for (const npc of refreshNPCEraReferences(npcs, eras))
      await tx.objectStore("npcs").put(npc);
    context = "Synchronizing POI and Military entities";
    entities = await synchronizeAtlasEntities(tx, maps[0]);
    context = "Synchronizing Era Chronicle records";
    const chronicle = await importChronicleEvents(tx, maps[0], eras);
    chronicleEvents = chronicle.events.length;
    chronicleSourceEvents = chronicle.events.filter(
      (event) => event.source?.present && !event.source.deleted,
    ).length;
    chronicleIssues = chronicle.issues;
    context = "Transferring entity-backed Notes and references";
    const savedMap = (await tx.objectStore("maps").get(maps[0].id)) as
      | MapInf
      | undefined;
    if (!savedMap)
      throw new Error("Entity Note transfer requires the current map record.");
    const transferred = await transferEntityNotes(tx, savedMap);
    entities.issues.push(...transferred.issues);
    entityNotesRetired = transferred.transferred;
    remainingNotes = await tx
      .objectStore("notes")
      .index("mapIdIndex")
      .count(mapId);
    context = "Committing map transaction";
    await done;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // A failed IndexedDB request may already have aborted the transaction.
    }
    await done.catch(() => {});
    throw Object.assign(
      new Error(
        `${context} for map ${mapId}; main import transaction rolled back.`,
      ),
      { cause: error },
    );
  }

  clearMapCache(mapId);
  return {
    erasCreated,
    erasPreserved,
    chronicleEvents,
    chronicleSourceEvents,
    chronicleIssues,
    pointsOfInterest: entities.pointsOfInterest,
    military: entities.military,
    entityIssues: entities.issues,
    entityNotesRetired,
    remainingNotes,
  };
}

export async function updateEntityAndEconomies(
  storeName: "cities" | "countries",
  key: string,
  updated: TLCity | TLCountry,
  changes?: AtlasMapSave,
): Promise<{ cities: TLCity[]; countries: TLCountry[]; map: MapInf }> {
  const mapId = updated.mapId;
  if (!mapId || updated._id !== key) {
    throw new Error("Economy updates require a matching entity ID and map ID.");
  }
  const db = await initMapsDatabase();
  const tx = db.transaction(
    ["maps", "cities", "countries", "developmentalEras"],
    "readwrite",
  );
  const done = tx.done;
  void done.catch(() => {});

  try {
    const store = tx.objectStore(storeName);
    const previous = await store.get(key);
    if (previous && previous.mapId !== mapId) {
      throw new Error("The saved entity belongs to another map.");
    }
    if (
      storeName === "countries" &&
      previous &&
      JSON.stringify((updated as TLCountry).political.military) !==
        JSON.stringify((previous as TLCountry).political.military)
    ) {
      throw new Error(
        "Edit Military formations on their own Atlas pages. The embedded Country snapshot is retained for import compatibility only.",
      );
    }
    if (updated.economy) {
      validateEconomyValue(
        updated.economy,
        storeName === "cities" ? cityEconomyField : countryEconomyField,
        "Economy",
      );
      normalizeTradeEntries(updated.economy.imports);
      normalizeTradeEntries(updated.economy.exports);
    }
    await store.put(updated);
    for (const city of changes?.cities ?? []) {
      const previousCity = (await tx.objectStore("cities").get(city._id)) as
        | TLCity
        | undefined;
      if (
        !previousCity ||
        previousCity.mapId !== mapId ||
        city.mapId !== mapId
      ) {
        throw new Error("Related City economy edits must belong to this map.");
      }
      if (city.economy) {
        validateEconomyValue(
          city.economy,
          cityEconomyField,
          `City ${city.name}`,
        );
        normalizeTradeEntries(city.economy.imports);
        normalizeTradeEntries(city.economy.exports);
      }
      await tx.objectStore("cities").put(city);
    }

    const [cities, countries, rows] = await Promise.all([
      tx.objectStore("cities").index("mapIdIndex").getAll(mapId) as Promise<
        TLCity[]
      >,
      tx.objectStore("countries").index("mapIdIndex").getAll(mapId) as Promise<
        TLCountry[]
      >,
      tx.objectStore("maps").index("mapIdIndex").getAll(mapId) as Promise<
        MapInf[]
      >,
    ]);
    if (rows.length === 0) {
      const legacy = (await tx.objectStore("maps").get(mapId)) as
        | MapInf
        | undefined;
      if (legacy) rows.push(legacy);
    }
    if (rows.length !== 1) {
      throw new Error(
        "Cannot resolve a unique map record for economy summaries.",
      );
    }

    const sourceMap =
      changes?.geography === undefined
        ? rows[0]
        : applyGeographyChanges(rows[0], changes.geography);
    const currentMap: MapInf =
      changes?.shared === undefined
        ? sourceMap
        : { ...sourceMap, economy: changes.shared };
    if (changes?.shared !== undefined) {
      validateEconomyValue(
        changes.shared,
        sharedEconomyField,
        "Shared economy",
      );
      function checkIds(records: readonly { id: number }[], label: string) {
        if (new Set(records.map((item) => item.id)).size !== records.length)
          throw new Error(`Duplicate ${label} IDs.`);
      }
      const cells = changes.shared.cells;
      const previousCount = rows[0].economy?.cells.country.length;
      if (
        (previousCount !== undefined &&
          cells.country.length !== previousCount) ||
        (cells.good !== undefined &&
          cells.good.length !== cells.country.length) ||
        (cells.market !== undefined &&
          cells.market.length !== cells.country.length) ||
        (cells.population !== undefined &&
          cells.population.length !== cells.country.length) ||
        (cells.prosperity !== undefined &&
          cells.prosperity.length !== cells.country.length) ||
        (cells.development !== undefined &&
          cells.development.length !== cells.country.length)
      ) {
        throw new Error(
          "Cell assignment lists must retain the map's cell count.",
        );
      }
      for (const good of changes.shared.goods ?? []) {
        if (good.deposits && good.deposits[0] > good.deposits[1])
          throw new Error("Minimum deposits exceed maximum deposits.");
      }
      checkIds(changes.shared.goods ?? [], "good");
      checkIds(changes.shared.markets ?? [], "market");
      checkIds(changes.shared.deals ?? [], "deal");
      for (const deal of changes.shared.deals ?? []) {
        if (deal.kind === undefined) continue;
        const citySells = deal.kind === "sale" || deal.kind === "kept";
        if (
          deal.seller.type !== (citySells ? "city" : "market") ||
          deal.buyer.type !== (citySells ? "market" : "city")
        ) {
          throw new Error(`Deal ${deal.id} parties do not match its kind.`);
        }
      }
      for (const market of changes.shared.markets ?? []) {
        checkIds(
          market.goods.map((good) => ({ id: good.goodId })),
          "market good",
        );
      }
    }
    const retainedDealIds = new Set(
      (currentMap.economy?.deals ?? []).map((deal) => deal.id),
    );
    const deletedDealIds = new Set(
      changes?.shared === undefined
        ? []
        : (rows[0].economy?.deals ?? [])
            .filter((deal) => !retainedDealIds.has(deal.id))
            .map((deal) => deal.id),
    );
    const trade = currentMap.economy
      ? aggregateEconomyTrade(cities, countries, currentMap.economy)
      : undefined;
    const refreshedCities =
      trade || deletedDealIds.size > 0
        ? cities.map((city) => {
            const totals = trade?.cities.get(city.id);
            return {
              ...city,
              economy: {
                ...city.economy,
                description: city.economy?.description ?? "",
                production: city.economy?.production?.filter(
                  (entry) =>
                    entry.type !== "deal" || !deletedDealIds.has(entry.dealId),
                ),
                imports: [
                  ...normalizeTradeEntries(city.economy?.imports).filter(
                    (item) => item.source !== "afmg",
                  ),
                  ...(totals?.imports ?? []),
                ],
                exports: [
                  ...normalizeTradeEntries(city.economy?.exports).filter(
                    (item) => item.source !== "afmg",
                  ),
                  ...(totals?.exports ?? []),
                ],
              },
            };
          })
        : cities;
    const refreshed = refreshCountryEconomies(
      refreshedCities,
      countries,
      currentMap.economy,
    );
    const map: MapInf = currentMap.economy
      ? {
          ...currentMap,
          economy: {
            ...currentMap.economy,
            unresolvedDealIds: refreshed.unresolvedDealIds,
            unresolvedDealIssues: refreshed.unresolvedDealIssues,
            tradeAttribution: refreshed.tradeAttribution,
          },
        }
      : currentMap;

    const developmentalEras = (await tx
      .objectStore("developmentalEras")
      .index("mapIdIndex")
      .getAll(mapId)) as TLDevelopmentalEra[];
    const development = refreshDevelopmentSummaries(
      refreshedCities,
      refreshed.countries,
      map.economy,
      developmentalEras,
    );
    for (const city of development.cities)
      await tx.objectStore("cities").put(city);
    for (const country of development.countries) {
      await tx.objectStore("countries").put(country);
    }
    if (currentMap.economy || changes?.geography !== undefined)
      await tx.objectStore("maps").put(map);
    await done;
    return {
      cities: development.cities,
      countries: development.countries,
      map,
    };
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // A failed IndexedDB request may already have aborted the transaction.
    }
    await done.catch(() => {});
    throw error;
  }
}
