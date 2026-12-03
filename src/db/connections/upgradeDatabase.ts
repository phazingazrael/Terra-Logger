import {
  openDB,
  type IDBPDatabase,
  type IDBPTransaction,
  type StoreNames,
} from "idb";

type UpgradeTransaction<Schema> = IDBPTransaction<
  Schema,
  StoreNames<Schema>[],
  "versionchange"
>;
export type DatabaseUpgradeStep = {
  version: number;
  name: string;
  run: () => unknown | Promise<unknown>;
};

/** Run pending steps in the single IndexedDB upgrade transaction and report only committed results. */
export async function openDatabaseWithUpgrades<Schema = unknown>(
  name: string,
  version: number,
  options: {
    prepare?: (
      db: IDBPDatabase<Schema>,
      tx: UpgradeTransaction<Schema>,
    ) => unknown;
    steps: (
      db: IDBPDatabase<Schema>,
      tx: UpgradeTransaction<Schema>,
    ) => readonly DatabaseUpgradeStep[];
  },
): Promise<IDBPDatabase<Schema>> {
  let migration: Promise<void> | undefined;
  const opening = openDB<Schema>(name, version, {
    upgrade(db, oldVersion, _newVersion, tx) {
      const done = tx.done;
      void done.catch(() => {});
      migration = (async () => {
        let activeStep = "schema preparation";
        try {
          const steps = options.steps(db, tx);
          if (
            steps.length !== version ||
            steps.some((step, index) => step.version !== index + 1)
          ) {
            throw new Error(
              "Database upgrade steps must cover each version exactly once in ascending order.",
            );
          }
          console.log(
            `[${name}] db v${oldVersion} found, initiating db upgrade`,
            { targetVersion: version },
          );
          // Schema preparation stays synchronous so stores/indexes exist before data migrations run.
          const schema = options.prepare?.(db, tx);
          const reports: {
            version: number;
            name: string;
            details: unknown;
            records: Record<string, number>;
          }[] = [];
          for (const step of steps.filter(
            (entry) => entry.version > oldVersion,
          )) {
            activeStep = `v${step.version}: ${step.name}`;
            const details = await step.run();
            const records: Record<string, number> = {};
            for (const store of Array.from(db.objectStoreNames)) {
              records[String(store)] = await tx.objectStore(store).count();
            }
            reports.push({
              version: step.version,
              name: step.name,
              details,
              records,
            });
          }
          await done;
          // All steps share one atomic transaction; no step is durable before this point.
          for (const report of reports) {
            console.log(`[${name}] db v${report.version} upgrade complete`, {
              step: report.name,
              details: report.details,
              records: report.records,
              ...(report.version === version ? { schema } : {}),
            });
          }
        } catch (error) {
          try {
            tx.abort();
          } catch {
            /* IndexedDB may already have aborted the transaction. */
          }
          await done.catch(() => {});
          const failure = Object.assign(
            new Error(
              `[${name}] db upgrade failed during ${activeStep}; upgrade transaction did not commit (starting version ${oldVersion}).`,
            ),
            { cause: error },
          );
          console.error(failure.message, failure);
          throw failure;
        }
      })();
      // idb does not await upgrade callbacks. Observe errors now and forward them to the opener below.
      void migration.catch(() => {});
    },
  });
  try {
    const db = await opening;
    await migration;
    return db;
  } catch (error) {
    // Prefer the contextual migration failure to the open request's generic AbortError.
    if (migration) await migration;
    throw error;
  }
}
