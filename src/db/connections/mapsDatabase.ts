import type { IDBPDatabase } from "idb";
import { openDatabaseWithUpgrades } from "./upgradeDatabase";
import type { MapInf } from "../../definitions/TerraLogger";
import {
  synchronizeAtlasEntities,
  transferEntityNotes,
} from "../atlasEntities";
import type { TLMapEra } from "../../definitions/History";
import { synchronizeLegacyChronicleEvents } from "../chronicle";
import { migrateNPCsToPersistentEntity } from "../migrations/persistentNPC";
import { migrateNPCIdentityAndPortrait } from "../migrations/npcIdentityAndPortrait";
import { migrateNPCAgeAndHistory } from "../migrations/npcAgeAndHistory";
import {
  migrateChronicleEvents,
  migrateDevelopmentalEras,
  migrateEras,
} from "../migrations/eras";
import { migrateEconomy } from "../migrations/economy";
import {
  migrateAtlasContentToV3,
  migrateAtlasContentToV4,
} from "../migrations/atlasContent";
import { TERRA_LOGGER_MAPS_DB_NAME } from "./databaseNames";

const TERRA_LOGGER_MAPS_DB_VERSION = 9;

export const mapScopedStores = [
  "pointsOfInterest",
  "military",
  "chronicleEvents",
  "eras",
  "developmentalEras",
  "cities",
  "countries",
  "cultures",
  "notes",
  "npcs",
  "religions",
  "nameBases",
  "tags",
] as const;

export type MapScopedStore = (typeof mapScopedStores)[number];

export const mapDatabaseStores = ["maps", ...mapScopedStores] as const;

export type MapDatabaseStore = (typeof mapDatabaseStores)[number];

// biome-ignore lint/suspicious/noExplicitAny: IDB generic for multiple stores
let mapsDatabasePromise: Promise<IDBPDatabase<any>> | null = null;

/**
 * Opens the map database and applies pending migrations.
 */
export function initMapsDatabase() {
  mapsDatabasePromise ??= (async () => {
    const db = await openDatabaseWithUpgrades(
      TERRA_LOGGER_MAPS_DB_NAME,
      TERRA_LOGGER_MAPS_DB_VERSION,
      {
        prepare(db, tx) {
          if (!db.objectStoreNames.contains("maps")) {
            const mapStore = db.createObjectStore("maps", { keyPath: "id" });
            mapStore.createIndex("mapIdIndex", "mapId");
          } else {
            const maps = tx.objectStore("maps");
            const hasMapIdIndex = Array.from(maps.indexNames).includes(
              "mapIdIndex",
            );
            if (!hasMapIdIndex) maps.createIndex("mapIdIndex", "mapId");
          }

          for (const storeName of mapScopedStores) {
            if (!db.objectStoreNames.contains(storeName)) {
              const store = db.createObjectStore(storeName, { keyPath: "_id" });
              store.createIndex("mapIdIndex", "mapId");
            } else {
              const store = tx.objectStore(storeName);
              const hasMapIdIndex = Array.from(store.indexNames).includes(
                "mapIdIndex",
              );
              if (!hasMapIdIndex) store.createIndex("mapIdIndex", "mapId");
            }
          }
          return {
            stores: Array.from(db.objectStoreNames),
            mapIdIndexesEnsured: true,
          };
        },
        steps: (db, tx) => [
          {
            version: 1,
            name: "Map schema initialization",
            run: () => ({ schemaPrepared: true }),
          },
          {
            version: 2,
            name: "Existing map schema",
            run: () => ({ separateDataMigration: false }),
          },
          {
            version: 3,
            name: "Atlas content conversion",
            run: () => migrateAtlasContentToV3(db, tx),
          },
          {
            version: 4,
            name: "Atlas content enrichment",
            run: () => migrateAtlasContentToV4(db, tx),
          },
          {
            version: 5,
            name: "Persistent NPCs, identity, portraits, age and history",
            run: async () => {
              // All unreleased NPC changes belong to the original public v5 upgrade.
              await migrateNPCsToPersistentEntity(db, tx);
              await migrateNPCIdentityAndPortrait(db, tx);
              await migrateNPCAgeAndHistory(db, tx);
            },
          },
          {
            version: 6,
            name: "Structured economy",
            run: () => migrateEconomy(db, tx),
          },
          {
            version: 7,
            name: "Historical Era entities",
            run: () => migrateEras(db, tx),
          },
          {
            version: 8,
            name: "Developmental Era entities",
            run: () => migrateDevelopmentalEras(db, tx),
          },
          {
            version: 9,
            name: "Chronicle, POI and Military entities",
            run: async () => {
              // Chronicle and POI/Military share the unreleased v9 schema.
              const maps = (await tx.objectStore("maps").getAll()) as MapInf[];
              const entities = [];
              for (const map of maps) {
                const result = await synchronizeAtlasEntities(tx, map);
                entities.push({ mapId: map.mapId, ...result });
              }
              const chronicle = await migrateChronicleEvents(db, tx);
              return { chronicle, entities };
            },
          },
        ],
      },
    );

    const missingStores = mapDatabaseStores.filter(
      (name) => !db.objectStoreNames.contains(name),
    );
    if (missingStores.length) {
      db.close();
      throw new Error(
        `This development v9 database predates the complete schema (missing: ${missingStores.join(", ")}). Back up its local data before recreating the development database. No data has been deleted.`,
      );
    }

    // Finish development-era recoveries before any map cache loads. Note
    // destinations, references, receipts and source removal commit together.
    const cleanup = db.transaction(mapDatabaseStores, "readwrite");
    const cleanupDone = cleanup.done;
    void cleanupDone.catch(() => {});
    try {
      const eras = (await cleanup.objectStore("eras").getAll()) as TLMapEra[];
      const mapIds = new Set(
        eras.filter((era) => "events" in era).map((era) => era.mapId),
      );
      for (const mapId of mapIds) {
        await synchronizeLegacyChronicleEvents(
          cleanup,
          mapId,
          eras.filter((era) => era.mapId === mapId),
        );
      }
      const maps = (await cleanup.objectStore("maps").getAll()) as MapInf[];
      for (const map of maps) {
        const result = await transferEntityNotes(cleanup, map);
        if (result.issues.length)
          console.warn("Entity Note recovery", map.mapId, result.issues);
      }
      await cleanupDone;
    } catch (error) {
      try {
        cleanup.abort();
      } catch {
        /* The transaction may already have aborted. */
      }
      await cleanupDone.catch(() => {});
      db.close();
      throw Object.assign(new Error("Map entity recovery failed."), {
        cause: error,
      });
    }
    return db;
  })();

  return mapsDatabasePromise;
}
