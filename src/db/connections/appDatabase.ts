import type { IDBPDatabase } from "idb";
import { openDatabaseWithUpgrades } from "./upgradeDatabase";
import { TERRA_LOGGER_APP_DB_NAME } from "./databaseNames";

const TERRA_LOGGER_APP_DB_VERSION = 1;

export const appDatabaseStores = {
  appSettings: "appSettings",
  databaseMigrations: "databaseMigrations",
} as const;

export type AppDatabaseStore =
  (typeof appDatabaseStores)[keyof typeof appDatabaseStores];

// biome-ignore lint/suspicious/noExplicitAny: IDB generic for multiple stores.
let appDatabasePromise: Promise<IDBPDatabase<any>> | null = null;

export function initAppDatabase() {
  appDatabasePromise ??= openDatabaseWithUpgrades(
    TERRA_LOGGER_APP_DB_NAME,
    TERRA_LOGGER_APP_DB_VERSION,
    {
      steps: (db) => [
        {
          version: 1,
          name: "App settings and migration metadata",
          run: () => {
            if (!db.objectStoreNames.contains(appDatabaseStores.appSettings)) {
              db.createObjectStore(appDatabaseStores.appSettings, {
                keyPath: "id",
              });
            }

            if (
              !db.objectStoreNames.contains(
                appDatabaseStores.databaseMigrations,
              )
            ) {
              db.createObjectStore(appDatabaseStores.databaseMigrations, {
                keyPath: "id",
              });
            }
            return { stores: Array.from(db.objectStoreNames) };
          },
        },
      ],
    },
  );

  return appDatabasePromise;
}
