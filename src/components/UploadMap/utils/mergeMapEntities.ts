import type { AtlasRelatedEntities } from "../../../definitions/Atlas";
import type {
  TLCountry,
  TLEntityImportMatch,
  TLMapInfo,
  TLMilitary,
  TLNote,
} from "../../../definitions/TerraLogger";

export type ReimportEntities = Pick<
  TLMapInfo,
  "cities" | "countries" | "cultures" | "religions" | "notes" | "nameBases"
>;

function mergeEntities<T extends { _id: string }>(
  label: string,
  incoming: readonly T[],
  previous: readonly T[],
  getId: (entity: T) => string | number,
  refreshedFields: readonly (keyof T)[],
): T[] {
  const previousById = new Map<string | number, T>();
  for (const entity of previous) {
    const id = getId(entity);
    if (previousById.has(id)) {
      throw new Error(`Duplicate saved ${label} ID: ${id}.`);
    }
    previousById.set(id, entity);
  }

  const incomingIds = new Set<string | number>();
  const merged = incoming.map((entity) => {
    const id = getId(entity);
    if (incomingIds.has(id)) {
      throw new Error(`Duplicate imported ${label} ID: ${id}.`);
    }
    incomingIds.add(id);
    const saved = previousById.get(id);
    if (!saved) return entity;

    const result = { ...entity, ...saved };
    for (const field of refreshedFields) result[field] = entity[field];
    return result;
  });

  for (const id of previousById.keys()) {
    if (!incomingIds.has(id)) {
      throw new Error(
        "Reimport would remove saved " +
          label +
          " " +
          id +
          ". Review the missing entity before updating this map.",
      );
    }
  }
  return merged;
}

export function mergeMapEntities(
  map: TLMapInfo,
  previous: ReimportEntities,
): void {
  const incomingCountries = new Map(
    map.countries.map((country) => [country.id, country]),
  );

  map.cities = mergeEntities(
    "city",
    map.cities,
    previous.cities,
    (city) => city.id,
    [
      "id",
      "capital",
      "coa",
      "coaSVG",
      "country",
      "culture",
      "mapLink",
      "mapSeed",
      "name",
      "nameMeaning",
      "population",
      "size",
      "type",
    ],
  );
  map.countries = mergeEntities(
    "country",
    map.countries,
    previous.countries,
    (country) => country.id,
    [
      "id",
      "coa",
      "coaSVG",
      "color",
      "culture",
      "name",
      "nameMeaning",
      "nameFull",
      "population",
      "type",
    ],
  );
  map.cultures = mergeEntities(
    "culture",
    map.cultures,
    previous.cultures,
    (culture) => culture.id,
    [
      "id",
      "base",
      "code",
      "color",
      "expansionism",
      "name",
      "origins",
      "ruralPop",
      "shield",
      "type",
      "urbanPop",
    ],
  );
  map.religions = mergeEntities(
    "religion",
    map.religions,
    previous.religions,
    (religion) => religion.i,
    [
      "i",
      "center",
      "code",
      "culture",
      "deity",
      "form",
      "members",
      "name",
      "origins",
      "type",
    ],
  );
  const incomingNotes = new Map(
    map.notes.map((note) => [getImportedNoteKey(note.id), note]),
  );
  map.notes = mergeEntities(
    "note",
    map.notes,
    previous.notes,
    (note) => getImportedNoteKey(note.id),
    ["type"],
  );
  for (const note of map.notes) {
    const incoming = incomingNotes.get(getImportedNoteKey(note.id));
    if (!incoming?.importedTravel && !incoming?.importedNote) continue;
    // Refresh only text still matching the last import; older untracked edits survive.
    const baseline = note.importedTravel ?? note.importedNote;
    if (baseline) {
      if (note.name === baseline.name) note.name = incoming.name;
      if (note.legend === baseline.legend) note.legend = incoming.legend;
    }
    note.importedTravel = incoming.importedTravel;
    note.importedNote = incoming.importedNote;
  }

  // Cultures refer to imported name bases by position; name matching cannot repair a reorder.
  if (map.nameBases.length > 0) {
    for (let index = 0; index < previous.nameBases.length; index += 1) {
      if (map.nameBases[index]?.name !== previous.nameBases[index].name) {
        throw new Error(
          "Name-base names or ordering changed. Review them before updating this map.",
        );
      }
    }
    map.nameBases = map.nameBases.map(
      (base, index) => previous.nameBases[index] ?? base,
    );
  }

  const cities = new Map(map.cities.map((city) => [city.id, city]));
  const countries = new Map(
    map.countries.map((country) => [country.id, country]),
  );
  const cultures = new Map(
    map.cultures.map((culture) => [String(culture.id), culture]),
  );

  // Fresh import references still contain the temporary IDs assigned during mutation.
  for (const city of map.cities) {
    city.country = {
      ...city.country,
      _id: countries.get(city.country.id)?._id ?? "",
    };
    city.culture = {
      ...city.culture,
      _id: cultures.get(String(city.culture.id))?._id ?? "",
    };
  }
  for (const country of map.countries) {
    const incoming = incomingCountries.get(country.id);
    if (!incoming) throw new Error(`Missing imported country ${country.id}.`);
    const savedPolitical = country.political;
    const militaryIds = new Map(
      savedPolitical.military.map((unit) => [unit.id, unit._id]),
    );
    country.political = {
      ...incoming.political,
      leaders: savedPolitical.leaders,
      ruler: savedPolitical.ruler,
      military: incoming.political.military.map((unit) => ({
        ...unit,
        _id: militaryIds.get(unit.id) ?? unit._id,
      })),
      neighbors: incoming.political.neighbors.map((neighbor) => ({
        ...neighbor,
        _id: countries.get(neighbor.id)?._id ?? "",
      })),
    };
    country.culture = {
      ...country.culture,
      _id: cultures.get(String(country.culture.id))?._id ?? "",
    };
    country.cities = map.cities.filter(
      (city) => city.country.id === country.id,
    );
  }
  for (const religion of map.religions) {
    religion.culture = {
      ...religion.culture,
      _id: cultures.get(String(religion.culture.id))?._id ?? "",
    };
    const center =
      religion.type === "Folk"
        ? cultures.get(String(religion.center.i))
        : cities.get(religion.center.i);
    religion.center = { ...religion.center, _id: center?._id ?? "" };
  }
}

// AFMG 1.152 attaches Notes to entities, replacing legacy SVG element aliases.
export function getImportedNoteKey(id: string): string {
  return id
    .replace(/^(burg|state|province|river|route)Label(\d+)$/, "$1$2")
    .replace(/^road(\d+)$/, "route$1")
    .replace(/^(?:lake_|feature_)(\d+)$/, "feature$1");
}

export type AtlasEntityMigrationMatch = {
  kind: "poi" | "military";
  key: string;
  noteIds: string[];
  match: TLEntityImportMatch;
  markerId?: number;
  labelId?: number;
  countryId?: string;
  unitId?: string;
  stateId?: number;
  formationId?: number;
};

// https://github.com/Azgaar/Fantasy-Map-Generator/blob/27f484f36a7570ca3698c0758f9a751acc0db92d/src/model/map-entities.ts
export function planAtlasEntityMigration(
  mapId: string,
  countries: readonly TLCountry[],
  notes: readonly TLNote[],
  markers: readonly { i: number; removed?: boolean }[],
): {
  entities: AtlasEntityMigrationMatch[];
  retainedNoteIds: string[];
  issues: Array<{
    status: "ambiguous" | "conflict";
    key: string;
    message: string;
  }>;
} {
  const entities: AtlasEntityMigrationMatch[] = [];
  const issues: Array<{
    status: "ambiguous" | "conflict";
    key: string;
    message: string;
  }> = [];
  const activeNotes = notes.filter(
    (note) => note.mapId === undefined || note.mapId === mapId,
  );
  const activeCountries = countries.filter(
    (country) => country.mapId === mapId,
  );
  const used = new Set<string>();
  const handled = new Set<string>();
  const validId = (id: number) => Number.isSafeInteger(id) && id >= 0;
  const groupedNotes = new Map<
    string,
    {
      identity: Omit<AtlasEntityMigrationMatch, "noteIds" | "match">;
      notes: TLNote[];
    }
  >();
  const noteIds = new Set<string>();
  for (const note of activeNotes) {
    if (!note._id || noteIds.has(note._id))
      throw new Error("Migration Notes require unique record identities.");
    noteIds.add(note._id);
    const regiment = /^regiment(\d+)-(\d+)$/.exec(note.id);
    const point = /^(marker|addedLabel)(\d+)$/.exec(note.id);
    const category = note.type.trim().toLowerCase();
    let identity:
      | Omit<AtlasEntityMigrationMatch, "noteIds" | "match">
      | undefined;
    if (regiment) {
      const stateId = Number(regiment[1]);
      const formationId = Number(regiment[2]);
      if (!validId(stateId) || !validId(formationId)) {
        issues.push({
          status: "conflict",
          key: note._id,
          message: "Invalid military Note source identity; Note retained.",
        });
        continue;
      }
      identity = {
        kind: "military",
        key: JSON.stringify(["regiment", stateId, formationId]),
        stateId,
        formationId,
      };
    } else if (point) {
      const id = Number(point[2]);
      if (!validId(id)) {
        issues.push({
          status: "conflict",
          key: note._id,
          message: "Invalid POI Note source identity; Note retained.",
        });
        continue;
      }
      identity = {
        kind: "poi",
        key: JSON.stringify([point[1], id]),
        ...(point[1] === "marker" ? { markerId: id } : { labelId: id }),
      };
    } else if (
      ["regiment", "reg", "military", "mil", "fleet"].includes(category)
    ) {
      identity = { kind: "military", key: JSON.stringify(["note", note._id]) };
    } else if (["poi", "marker", "pin", "addedlabel"].includes(category)) {
      identity = { kind: "poi", key: JSON.stringify(["note", note._id]) };
    }
    if (!identity) continue;
    const group = groupedNotes.get(identity.key) ?? { identity, notes: [] };
    group.notes.push(note);
    groupedNotes.set(identity.key, group);
  }
  function addSource(
    identity: Omit<AtlasEntityMigrationMatch, "noteIds" | "match">,
  ) {
    handled.add(identity.key);
    const matches = groupedNotes.get(identity.key)?.notes ?? [];
    const noteIds = matches.length === 1 ? [matches[0]._id] : [];
    if (matches.length > 1)
      issues.push({
        status: "ambiguous",
        key: identity.key,
        message:
          "Multiple Notes identify the same source; source entity stays separate and Notes are retained.",
      });
    for (const id of noteIds) used.add(id);
    entities.push({
      ...identity,
      noteIds,
      match: noteIds.length ? "exact" : "source-only",
    });
  }
  const formations = new Map<
    string,
    Array<{ country: TLCountry; unit: TLMilitary }>
  >();
  const unitIds = new Map<string, number>();
  const countryIds = new Set<string>();
  for (const country of activeCountries) {
    if (!country._id || countryIds.has(country._id))
      throw new Error("Migration Countries require unique record identities.");
    countryIds.add(country._id);
  }
  for (const country of activeCountries)
    for (const unit of country.political.military) {
      unitIds.set(unit._id, (unitIds.get(unit._id) ?? 0) + 1);
      const key = JSON.stringify(["regiment", country.id, unit.id]);
      const group = formations.get(key) ?? [];
      group.push({ country, unit });
      formations.set(key, group);
    }
  for (const [key, group] of formations) {
    const { country, unit } = group[0];
    if (
      group.length !== 1 ||
      !validId(country.id) ||
      !validId(unit.id) ||
      unit.state !== country.id ||
      !unit._id ||
      unitIds.get(unit._id) !== 1
    ) {
      handled.add(key);
      issues.push({
        status: "conflict",
        key,
        message:
          "Ambiguous or inconsistent formation identity; source records and Notes retained.",
      });
      continue;
    }
    addSource({
      kind: "military",
      key,
      countryId: country._id,
      unitId: unit._id,
      stateId: country.id,
      formationId: unit.id,
    });
  }
  const groupedMarkers = new Map<
    string,
    Array<{ i: number; removed?: boolean }>
  >();
  for (const marker of markers) {
    const key = JSON.stringify(["marker", marker.i]);
    const group = groupedMarkers.get(key) ?? [];
    group.push(marker);
    groupedMarkers.set(key, group);
  }
  for (const [key, group] of groupedMarkers) {
    const marker = group[0];
    if (group.length !== 1 || !validId(marker.i)) {
      handled.add(key);
      issues.push({
        status: "conflict",
        key,
        message:
          "Duplicate or invalid marker identity; source records and Notes retained.",
      });
    } else if (marker.removed) {
      handled.add(key);
      if (groupedNotes.has(key))
        issues.push({
          status: "conflict",
          key,
          message: "Note belongs to a removed marker; Note retained.",
        });
    } else addSource({ kind: "poi", key, markerId: marker.i });
  }
  for (const [key, group] of groupedNotes) {
    if (handled.has(key)) continue;
    if (group.notes.length !== 1) {
      issues.push({
        status: "ambiguous",
        key,
        message: "Multiple Notes share a source identity; Notes retained.",
      });
      continue;
    }
    const owners =
      group.identity.stateId === undefined
        ? []
        : activeCountries.filter(
            (country) => country.id === group.identity.stateId,
          );
    const note = group.notes[0];
    entities.push({
      ...group.identity,
      noteIds: [note._id],
      match: "note-only",
      ...(owners.length === 1 ? { countryId: owners[0]._id } : {}),
    });
    used.add(note._id);
  }
  return {
    entities,
    retainedNoteIds: activeNotes
      .filter((note) => !used.has(note._id))
      .map((note) => note._id),
    issues,
  };
}

export type EntityNoteOwner = {
  type: "city" | "country" | "culture" | "religion" | "poi" | "military";
  entityId: string;
};

// This is an ownership plan only: no content changes, ID allocation or deletion.
export function planEntityNoteOwnership(
  mapId: string,
  related: AtlasRelatedEntities,
  notes: readonly TLNote[],
): {
  transfers: Array<{
    noteId: string;
    sourceId: string;
    owner: EntityNoteOwner;
  }>;
  retainedNoteIds: string[];
  issues: string[];
} {
  const bySource = new Map<string, Map<string, EntityNoteOwner>>();
  const byNote = new Map<string, Map<string, EntityNoteOwner>>();
  const owners = new Set<string>();
  const issues: string[] = [];
  const sourceKey = (id: string) => getImportedNoteKey(id);
  function addIndex(
    index: Map<string, Map<string, EntityNoteOwner>>,
    key: string,
    owner: EntityNoteOwner,
  ) {
    const matches = index.get(key) ?? new Map<string, EntityNoteOwner>();
    matches.set(JSON.stringify([owner.type, owner.entityId]), owner);
    index.set(key, matches);
  }
  function add(
    type: EntityNoteOwner["type"],
    row: { _id: string; mapId?: string },
    sourceIds: readonly string[],
    noteIds: readonly string[] = [],
  ) {
    if (row.mapId !== undefined && row.mapId !== mapId) return;
    const key = JSON.stringify([type, row._id]);
    if (!row._id || owners.has(key))
      throw new Error(
        "Entity Note ownership requires unique destination identities.",
      );
    owners.add(key);
    const owner = { type, entityId: row._id };
    for (const id of sourceIds) addIndex(bySource, sourceKey(id), owner);
    for (const id of noteIds) addIndex(byNote, id, owner);
  }
  const validSourceId = (id: number) => Number.isSafeInteger(id) && id >= 0;
  const numericSource = (prefix: string, id: number) =>
    validSourceId(id) ? [`${prefix}${id}`] : [];
  for (const row of related.cities ?? [])
    add("city", row, numericSource("burg", row.id));
  for (const row of related.countries ?? [])
    add("country", row, numericSource("state", row.id));
  for (const row of related.cultures ?? [])
    add("culture", row, numericSource("culture", row.id));
  for (const row of related.religions ?? [])
    add("religion", row, numericSource("religion", row.i));
  for (const row of related.pointsOfInterest ?? []) {
    const source = row.source;
    const ids = [
      ...(source?.markerId === undefined
        ? []
        : numericSource("marker", source.markerId)),
      ...(source?.labelId === undefined
        ? []
        : numericSource("addedLabel", source.labelId)),
      ...(source?.notes.map((note) => note.id) ?? []),
    ];
    add(
      "poi",
      row,
      ids,
      source?.notes.map((note) => note._id),
    );
  }
  for (const row of related.military ?? []) {
    const source = row.source;
    const pair =
      source?.stateId !== undefined &&
      source.formationId !== undefined &&
      validSourceId(source.stateId) &&
      validSourceId(source.formationId)
        ? [`regiment${source.stateId}-${source.formationId}`]
        : [];
    add(
      "military",
      row,
      [...pair, ...(source?.notes.map((note) => note.id) ?? [])],
      source?.notes.map((note) => note._id),
    );
  }
  const scopedNotes = notes.filter(
    (note) => note.mapId === undefined || note.mapId === mapId,
  );
  const noteIds = new Set<string>();
  const sourceCounts = new Map<string, number>();
  for (const note of scopedNotes) {
    if (!note._id || noteIds.has(note._id))
      throw new Error("Entity Note ownership requires unique Note identities.");
    noteIds.add(note._id);
    const key = sourceKey(note.id);
    sourceCounts.set(key, (sourceCounts.get(key) ?? 0) + 1);
  }
  const transfers: Array<{
    noteId: string;
    sourceId: string;
    owner: EntityNoteOwner;
  }> = [];
  const retainedNoteIds: string[] = [];
  for (const note of scopedNotes) {
    const key = sourceKey(note.id);
    const candidates = new Map<string, EntityNoteOwner>(bySource.get(key));
    for (const [id, owner] of byNote.get(note._id) ?? [])
      candidates.set(id, owner);
    if ((sourceCounts.get(key) ?? 0) > 1 || candidates.size > 1) {
      retainedNoteIds.push(note._id);
      issues.push(
        `Conflicting entity Note ownership; retained Note ${note._id} (${key}).`,
      );
      continue;
    }
    const owner = candidates.values().next().value;
    if (owner) {
      transfers.push({ noteId: note._id, sourceId: key, owner });
    } else {
      retainedNoteIds.push(note._id);
      if (
        /^(?:burg|state|culture|religion|marker|addedLabel)\d+$|^regiment\d+-\d+$/.test(
          key,
        )
      ) {
        issues.push(
          `Entity destination unavailable; retained Note ${note._id} (${key}).`,
        );
      }
    }
  }
  return { transfers, retainedNoteIds, issues };
}
