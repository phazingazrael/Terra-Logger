import {
  descriptionBlock,
  entitySection,
} from "../components/atlas/core/presets";
import { getAtlasEntityTags } from "../components/Tags/Tags";
import type {
  TLChronicleEntityReference,
  TLChronicleEvent,
} from "../definitions/History";
import type {
  AtlasRelatedEntities,
  AtlasEntityBySource,
} from "../definitions/Atlas";
import { getAtlasAdapter } from "../components/atlas/adapters/registry";
import { isAtlasContent } from "../components/atlas/core/validators";
import { richTextJsonToHtml } from "../components/atlas/core/richText";
import type { IDBPTransaction } from "idb";
import { v7 as uuidv7 } from "uuid";
import type { Tag } from "../definitions/Common";
import type {
  MapInf,
  TLCountry,
  TLNPC,
  TLEntityNoteReceipt,
  TLEntityImportSource,
  TLMilitaryEntity,
  TLNote,
  TLPointOfInterest,
} from "../definitions/TerraLogger";
import {
  getImportedNoteKey,
  planAtlasEntityMigration,
  planEntityNoteOwnership,
  type EntityNoteOwner,
} from "../components/UploadMap/utils/mergeMapEntities";

type EntityTransaction =
  | IDBPTransaction<unknown, string[], "readwrite">
  | IDBPTransaction<unknown, string[], "versionchange">;
type ImportedEntity = TLPointOfInterest | TLMilitaryEntity;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readMarkers(
  map: MapInf,
): Array<Record<string, unknown> & { i: number; removed?: boolean }> {
  const text = map.renderingSource?.sections[35];
  if (!text?.trim()) return [];
  const value: unknown = JSON.parse(text);
  if (!Array.isArray(value))
    throw new Error(
      "POI migration requires a marker list in source section 35.",
    );
  return value.map((entry) => {
    if (
      !isRecord(entry) ||
      !Number.isSafeInteger(entry.i) ||
      Number(entry.i) < 0 ||
      (entry.removed !== undefined && typeof entry.removed !== "boolean")
    ) {
      throw new Error(
        "POI migration encountered an invalid marker identity or removal flag.",
      );
    }
    return {
      ...entry,
      i: Number(entry.i),
      removed: entry.removed as boolean | undefined,
    };
  });
}

function markerDetails(
  marker: Record<string, unknown>,
): Pick<TLPointOfInterest, "icon" | "marker" | "location"> {
  const style: NonNullable<TLPointOfInterest["marker"]> = {};
  for (const key of ["type", "pin", "fill", "stroke"] as const) {
    const value = marker[key];
    if (value !== undefined) {
      if (typeof value !== "string")
        throw new Error("Invalid marker style text.");
      style[key] = value;
    }
  }
  for (const key of ["size", "dx", "dy", "px"] as const) {
    const value = marker[key];
    if (value !== undefined) {
      if (typeof value !== "number" || !Number.isFinite(value))
        throw new Error("Invalid marker style number.");
      style[key] = value;
    }
  }
  for (const key of ["lock", "pinned"] as const) {
    const value = marker[key];
    if (value !== undefined) {
      if (typeof value !== "boolean")
        throw new Error("Invalid marker style flag.");
      style[key] = value;
    }
  }
  const location: NonNullable<TLPointOfInterest["location"]> = {};
  for (const key of ["cell", "x", "y"] as const) {
    const value = marker[key];
    if (value !== undefined) {
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        (key === "cell" && (!Number.isSafeInteger(value) || value < 0))
      ) {
        throw new Error("Invalid marker location.");
      }
      location[key] = value;
    }
  }
  if (marker.icon !== undefined && typeof marker.icon !== "string")
    throw new Error("Invalid marker icon.");
  return {
    marker: style,
    location,
    icon: typeof marker.icon === "string" ? marker.icon : undefined,
  };
}

// Refresh only fields still equal to their prior source baseline.
function mergeEntity(
  incoming: ImportedEntity,
  previous: ImportedEntity | undefined,
  preserveFields: readonly string[] = [],
): ImportedEntity {
  if (!previous) return incoming;
  const result = { ...incoming, ...previous };
  const baseline = previous.source?.baseline;
  for (const key of Object.keys(incoming.source?.baseline ?? {})) {
    if (
      !preserveFields.includes(key) &&
      baseline &&
      Object.keys(baseline).includes(key) &&
      JSON.stringify(Reflect.get(previous, key)) ===
        JSON.stringify(baseline[key])
    ) {
      Reflect.set(result, key, Reflect.get(incoming, key));
    }
  }
  result.source = incoming.source;
  result.createdAt = previous.createdAt;
  result.updatedAt = previous.updatedAt;
  if (JSON.stringify(result) !== JSON.stringify(previous))
    result.updatedAt = incoming.updatedAt;
  return result;
}

// The caller owns commit/abort and cache publication. Note transfer follows
// source synchronization inside that same transaction.
export async function synchronizeAtlasEntities(
  tx: EntityTransaction,
  map: MapInf,
): Promise<{ pointsOfInterest: number; military: number; issues: string[] }> {
  const mapId = map.mapId;
  const countries = (await tx
    .objectStore("countries")
    .index("mapIdIndex")
    .getAll(mapId)) as TLCountry[];
  const notes = (await tx
    .objectStore("notes")
    .index("mapIdIndex")
    .getAll(mapId)) as TLNote[];
  const availableTags = (await tx
    .objectStore("tags")
    .index("mapIdIndex")
    .getAll(mapId)) as Tag[];
  const savedTagIds = new Set(availableTags.map((tag) => tag._id));
  const markers = readMarkers(map);
  const plan = planAtlasEntityMigration(mapId, countries, notes, markers);
  const issues = plan.issues.map((issue) =>
    [issue.status, issue.key, issue.message].join(": "),
  );
  const noteById = new Map(notes.map((note) => [note._id, note]));
  const now = new Date().toISOString();
  const counts = { pointsOfInterest: 0, military: 0 };
  for (const [kind, storeName] of [
    ["poi", "pointsOfInterest"],
    ["military", "military"],
  ] as const) {
    const store = tx.objectStore(storeName);
    const previous = (await store
      .index("mapIdIndex")
      .getAll(mapId)) as ImportedEntity[];
    const bySource = new Map<string, ImportedEntity>();
    for (const entity of previous) {
      if (!entity.source) continue;
      if (bySource.has(entity.source.key))
        throw new Error("Duplicate saved entity source identity.");
      bySource.set(entity.source.key, entity);
    }
    const seen = new Set<string>();
    for (const match of plan.entities.filter((entry) => entry.kind === kind)) {
      const note = match.noteIds[0]
        ? noteById.get(match.noteIds[0])
        : undefined;
      const receipts = note
        ? (map.entityNoteReceipts ?? []).filter(
            (receipt) =>
              receipt.mapId === mapId &&
              receipt.owner.type === kind &&
              receipt.sourceId === getImportedNoteKey(note.id),
          )
        : [];
      if (receipts.length > 1)
        throw new Error("Ambiguous entity Note receipts during reimport.");
      const saved =
        bySource.get(match.key) ??
        previous.find((entry) => entry._id === receipts[0]?.owner.entityId);
      const sourceKey = saved?.source?.key ?? match.key;
      const deleted = map.entityDeletions?.some(
        (entry) =>
          entry.type === kind &&
          (entry.sourceKey === sourceKey ||
            (note &&
              entry.noteSourceIds.includes(getImportedNoteKey(note.id)))),
      );
      if (deleted) {
        if (note)
          issues.push(
            `Retained Note ${note._id} associated with an intentionally deleted ${kind}.`,
          );
        continue;
      }
      const country = countries.find((entry) => entry._id === match.countryId);
      const unit = country?.political.military.find(
        (entry) => entry._id === match.unitId,
      );
      const marker =
        match.markerId === undefined
          ? undefined
          : markers.find((entry) => entry.i === match.markerId);
      const _id =
        saved?._id ??
        (kind === "military" ? unit?._id : undefined) ??
        note?._id ??
        uuidv7();
      const collision = (await store.get(_id)) as ImportedEntity | undefined;
      if (
        collision &&
        (collision.mapId !== mapId || collision.source?.key !== sourceKey)
      ) {
        throw new Error(`Destination entity identity collision: ${_id}`);
      }
      const source: TLEntityImportSource = {
        key: sourceKey,
        notes: [
          ...new Map(
            [
              ...(saved?.source?.notes ?? []),
              ...(note ? [{ _id: note._id, id: note.id }] : []),
            ].map((entry) => [entry._id, entry]),
          ).values(),
        ],
        match: match.match,
        present: true,
      };
      const common = {
        _id,
        mapId,
        name:
          note?.name ||
          unit?.name ||
          (typeof marker?.name === "string" ? marker.name : "") ||
          (typeof marker?.type === "string" && marker.type
            ? marker.type
            : `Point of Interest #${match.markerId ?? match.labelId ?? note?.id ?? _id}`),
        aliases: note?.name ? [note.name] : [],
        description: note?.legend ?? "",
        tags: structuredClone(note?.tags ?? []),
        content: note?.content ? structuredClone(note.content) : undefined,
        createdAt: now,
        updatedAt: now,
      };
      let incoming: ImportedEntity;
      if (kind === "poi") {
        incoming = {
          ...common,
          ...(marker ? markerDetails(marker) : {}),
          id: match.markerId ?? match.labelId ?? note?.id,
          source: {
            ...source,
            markerId: match.markerId,
            labelId: match.labelId,
          },
        };
      } else {
        incoming = {
          ...unit,
          ...common,
          countryId: match.countryId,
          kind: unit?.n === 1 ? "naval" : unit?.n === 0 ? "land" : undefined,
          source: {
            ...source,
            stateId: match.stateId,
            formationId: match.formationId,
          },
        };
      }
      incoming.tags = getAtlasEntityTags(
        kind,
        kind === "poi"
          ? (incoming as TLPointOfInterest).marker?.type
          : (incoming as TLMilitaryEntity).kind,
        incoming.tags,
        availableTags,
      );
      const transferred = map.entityNoteReceipts?.some(
        (receipt) =>
          receipt.owner.type === kind && receipt.owner.entityId === _id,
      );
      const protectedFields = transferred
        ? ["description", "tags", "content"]
        : [];
      const baseline = Object.fromEntries(
        Object.entries(incoming).filter(
          ([key]) =>
            ![
              "_id",
              "mapId",
              "source",
              "createdAt",
              "updatedAt",
              ...protectedFields,
            ].includes(key),
        ),
      );
      incoming.source = { ...incoming.source, baseline } as NonNullable<
        ImportedEntity["source"]
      >;
      // Keep an edited composition’s strength when the source total changes.
      const compositionEdited =
        kind === "military" &&
        saved &&
        JSON.stringify((saved as TLMilitaryEntity).u) !==
          JSON.stringify(saved.source?.baseline?.u);
      const next = mergeEntity(incoming, saved, compositionEdited ? ["a"] : []);
      next.tags = getAtlasEntityTags(
        kind,
        kind === "poi"
          ? (next as TLPointOfInterest).marker?.type
          : (next as TLMilitaryEntity).kind,
        next.tags,
        availableTags,
      );
      for (const tag of next.tags) {
        if (!tag.Default && !savedTagIds.has(tag._id)) {
          await tx.objectStore("tags").put({ ...tag, mapId });
          savedTagIds.add(tag._id);
          availableTags.push(tag);
        }
      }
      if (!saved || JSON.stringify(next) !== JSON.stringify(saved))
        await store.put(next);
      seen.add(sourceKey);
      counts[storeName] += 1;
    }
    for (const entity of previous) {
      if (entity.source?.present && !seen.has(entity.source.key)) {
        await store.put({
          ...entity,
          source: { ...entity.source, present: false },
          updatedAt: now,
        });
        issues.push(
          `Missing or unresolved source retained for ${kind} ${entity._id}.`,
        );
      }
    }
  }
  return { ...counts, issues };
}

export function preparePOIOrMilitarySave(
  store: "pointsOfInterest" | "military",
  key: string,
  input: TLPointOfInterest | TLMilitaryEntity,
  previous: TLPointOfInterest | TLMilitaryEntity | undefined,
  map: MapInf,
  countries: readonly TLCountry[],
): TLPointOfInterest | TLMilitaryEntity {
  if (
    !key ||
    input._id !== key ||
    input.mapId !== map.mapId ||
    (previous && (previous._id !== key || previous.mapId !== map.mapId))
  ) {
    throw new Error("The entity identity and map must match the saved record.");
  }
  if (previous && input.updatedAt !== previous.updatedAt) {
    throw new Error("This entity has changed. Reload it before saving.");
  }
  const now = new Date().toISOString();
  const next = structuredClone({
    ...input,
    id: previous?.id,
    source: previous?.source,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
  });
  if (
    typeof next.name !== "string" ||
    !next.name.trim() ||
    typeof next.description !== "string" ||
    !Array.isArray(next.aliases) ||
    next.aliases.some((alias) => typeof alias !== "string") ||
    !Array.isArray(next.tags)
  ) {
    throw new Error("Entities require a name, description, aliases and tags.");
  }
  next.name = next.name.trim();
  next.aliases = [
    ...new Set(next.aliases.map((alias) => alias.trim()).filter(Boolean)),
  ];
  const tagIds = new Set<string>();
  for (const tag of next.tags) {
    if (
      !isRecord(tag) ||
      typeof tag._id !== "string" ||
      !tag._id ||
      typeof tag.Name !== "string" ||
      !tag.Name.trim() ||
      tagIds.has(tag._id) ||
      ("mapId" in tag && tag.mapId !== undefined && tag.mapId !== map.mapId)
    ) {
      throw new Error(
        "Entity tags require unique identities and must belong to this map.",
      );
    }
    tagIds.add(tag._id);
  }
  const type = store === "pointsOfInterest" ? "poi" : "military";
  if (next.content !== undefined) {
    if (
      !isAtlasContent(next.content) ||
      next.content.source.type !== type ||
      next.content.source.entityId !== key ||
      (next.content.source.mapId !== undefined &&
        next.content.source.mapId !== map.mapId)
    ) {
      throw new Error("Atlas content must belong to this entity and map.");
    }
    const ids = next.content.sections.flatMap((section) => [
      section.id,
      ...section.blocks.map((block) => block.id),
    ]);
    if (ids.some((id) => !id.trim()) || new Set(ids).size !== ids.length) {
      throw new Error(
        "Atlas section and block identities must be unique and nonempty.",
      );
    }
    next.content.source.mapId = map.mapId;
    next.content.meta = {
      ...next.content.meta,
      title: next.name,
      updatedAt: now,
    };
  }
  function text(value: unknown, label: string) {
    if (value !== undefined && typeof value !== "string")
      throw new Error(`${label} must be text.`);
  }
  function number(value: unknown, label: string, nonnegative = false) {
    if (
      value !== undefined &&
      (typeof value !== "number" ||
        !Number.isFinite(value) ||
        (nonnegative && value < 0))
    )
      throw new Error(
        `${label} must be a finite${nonnegative ? " nonnegative" : ""} number.`,
      );
  }
  function cell(value: unknown) {
    number(value, "Cell", true);
    const count = map.geography?.cells.biome.length;
    if (
      value !== undefined &&
      (!Number.isSafeInteger(value) ||
        (count !== undefined && Number(value) >= count))
    ) {
      throw new Error("Cell must be an integer inside this map's cell range.");
    }
  }
  text(next.icon, "Icon");
  if (store === "pointsOfInterest") {
    const poi = next as TLPointOfInterest;
    if (poi.location !== undefined) {
      if (!isRecord(poi.location))
        throw new Error("POI location must be an object.");
      cell(poi.location.cell);
      number(poi.location.x, "X");
      number(poi.location.y, "Y");
    }
    if (poi.marker !== undefined) {
      if (!isRecord(poi.marker))
        throw new Error("POI appearance must be an object.");
      for (const field of ["type", "pin", "fill", "stroke"] as const)
        text(poi.marker[field], field);
      for (const field of ["size", "px"] as const)
        number(poi.marker[field], field, true);
      for (const field of ["dx", "dy"] as const)
        number(poi.marker[field], field);
      for (const field of ["lock", "pinned"] as const) {
        if (
          poi.marker[field] !== undefined &&
          typeof poi.marker[field] !== "boolean"
        ) {
          throw new Error(`${field} must be a boolean.`);
        }
      }
    }
  } else {
    const unit = next as TLMilitaryEntity;
    if (unit.countryId === "") delete unit.countryId;
    text(unit.countryId, "Country");
    const country =
      unit.countryId === undefined
        ? undefined
        : countries.find((entry) => entry._id === unit.countryId);
    if (
      unit.countryId !== undefined &&
      (!country || (country.mapId !== undefined && country.mapId !== map.mapId))
    ) {
      throw new Error("Select a Country belonging to this map.");
    }
    unit.state = country?.id;
    const kind: unknown = unit.kind;
    if (kind === "") delete unit.kind;
    if (
      unit.kind !== undefined &&
      unit.kind !== "land" &&
      unit.kind !== "naval"
    ) {
      throw new Error("Military kind must be Land or Naval.");
    }
    unit.n =
      unit.kind === undefined ? undefined : unit.kind === "naval" ? 1 : 0;
    cell(unit.cell);
    for (const field of ["x", "y", "bx", "by"] as const)
      number(unit[field], field);
    if (unit.u !== undefined) {
      if (!isRecord(unit.u))
        throw new Error("Composition must be a unit-name/count record.");
      let total = 0;
      for (const [name, count] of Object.entries(unit.u)) {
        if (!name.trim())
          throw new Error("Composition unit names cannot be empty.");
        number(count, `Composition: ${name}`, true);
        if (typeof count !== "number")
          throw new Error("Composition counts must be numbers.");
        total += count;
      }
      number(total, "Composition total", true);
      if (
        JSON.stringify(unit.u) !==
        JSON.stringify((previous as TLMilitaryEntity | undefined)?.u)
      )
        unit.a = total;
    }
    number(unit.a, "Strength", true);
  }
  return next;
}

type EntityNoteDestination = AtlasEntityBySource[EntityNoteOwner["type"]];

function combineNoteDescription(base: string, legend: string): string {
  if (!base.trim()) return legend;
  if (!legend.trim() || base.trim() === legend.trim()) return base;
  const html = (value: string) =>
    /<\/?[a-z][\s\S]*>/i.test(value) ? value : richTextJsonToHtml(value);
  return [html(base), "<hr>", html(legend)].join("\n");
}

// Pure preparation only. The transaction must save the result, remap references,
// persist the receipt and delete the source Note together.
export function prepareEntityNoteTransfer(
  mapId: string,
  owner: EntityNoteOwner,
  entity: EntityNoteDestination,
  note: TLNote,
  previous?: TLEntityNoteReceipt,
): { entity: EntityNoteDestination; receipt: TLEntityNoteReceipt } {
  const sourceId = getImportedNoteKey(note.id);
  if (
    entity._id !== owner.entityId ||
    !note._id ||
    ("mapId" in entity &&
      entity.mapId !== undefined &&
      entity.mapId !== mapId) ||
    (note.mapId !== undefined && note.mapId !== mapId) ||
    (previous &&
      (previous.mapId !== mapId ||
        previous.sourceId !== sourceId ||
        previous.owner.type !== owner.type ||
        previous.owner.entityId !== owner.entityId))
  ) {
    throw new Error(
      "Entity Note transfer identities do not match this map and destination.",
    );
  }
  if (
    (entity.content && !isAtlasContent(entity.content)) ||
    (note.content && !isAtlasContent(note.content))
  ) {
    throw new Error(
      "Entity Note transfer requires valid Atlas content before deleting its source.",
    );
  }
  if (isAtlasContent(note.content) && note.content.source.type !== "note") {
    throw new Error("Source Note content belongs to a different entity type.");
  }
  const currentDescription =
    typeof entity.description === "string" ? entity.description : "";
  const baseDescription =
    previous?.baseDescription ??
    (currentDescription.trim() === note.legend.trim()
      ? ""
      : currentDescription);
  const descriptionEdited =
    previous !== undefined &&
    currentDescription !== previous.writtenDescription;
  const noteDescriptionEdited =
    previous !== undefined && note.legend !== previous.baseline.legend;
  if (
    descriptionEdited &&
    noteDescriptionEdited &&
    currentDescription !== note.legend
  ) {
    throw new Error(
      "Both the entity and source Note descriptions changed; reconcile them before retiring this Note.",
    );
  }
  const description = descriptionEdited
    ? currentDescription
    : combineNoteDescription(baseDescription, note.legend);
  const baseTags = structuredClone(previous?.baseTags ?? entity.tags);
  const importedTags = new Map(baseTags.map((tag) => [tag._id, tag]));
  for (const tag of note.tags)
    if (!importedTags.has(tag._id))
      importedTags.set(tag._id, structuredClone(tag));
  const tagsEdited =
    previous !== undefined &&
    JSON.stringify(entity.tags) !== JSON.stringify(previous.writtenTags);
  if (
    tagsEdited &&
    previous &&
    JSON.stringify(note.tags) !== JSON.stringify(previous.baseline.tags) &&
    note.tags.some(
      (tag) =>
        !entity.tags.some(
          (current) => JSON.stringify(current) === JSON.stringify(tag),
        ),
    )
  ) {
    throw new Error(
      "Both the entity and source Note tags changed; reconcile them before retiring this Note.",
    );
  }
  const combinedTags = tagsEdited
    ? structuredClone(entity.tags)
    : [...importedTags.values()];
  const tags =
    owner.type === "poi" || owner.type === "military"
      ? getAtlasEntityTags(
          owner.type,
          owner.type === "poi"
            ? (entity as TLPointOfInterest).marker?.type
            : (entity as TLMilitaryEntity).kind,
          combinedTags,
        )
      : combinedTags;
  const adapter = getAtlasAdapter(owner.type);
  const existingContent = isAtlasContent(entity.content)
    ? entity.content
    : undefined;
  if (
    existingContent &&
    existingContent.source.type !== owner.type &&
    existingContent.source.type !== "note"
  ) {
    throw new Error(
      "Entity Note transfer encountered content owned by a different entity type.",
    );
  }
  if (previous && existingContent?.source.type === "note") {
    throw new Error(
      "A completed transfer cannot still use Note-owned Atlas content.",
    );
  }
  const content =
    existingContent?.source.type === owner.type
      ? structuredClone(existingContent)
      : adapter.createDefaultContent(entity);
  content.source = { type: owner.type, entityId: entity._id, mapId };
  content.meta = { ...content.meta, title: entity.name };
  if (
    !previous &&
    note.legend.trim() &&
    !content.sections.some((section) =>
      section.blocks.some((block) => block.type === "description"),
    )
  ) {
    content.sections.splice(
      Math.min(1, content.sections.length),
      0,
      entitySection("Description", "section description", [descriptionBlock()]),
    );
  }
  const currentIds = content.sections.flatMap((section) => [
    section.id,
    ...section.blocks.map((block) => block.id),
  ]);
  const usedIds = new Set(currentIds);
  if (usedIds.size !== currentIds.length || currentIds.some((id) => !id)) {
    throw new Error(
      "Destination Atlas content requires unique nonempty section/block identities.",
    );
  }
  const contentIdMap = new Map(Object.entries(previous?.contentIdMap ?? {}));
  const snapshots: NonNullable<TLEntityNoteReceipt["contentSnapshots"]> =
    Object.assign(
      Object.create(null),
      structuredClone(previous?.contentSnapshots ?? {}),
    );
  const sourceSections = new Set<string>();
  const sectionValue = (section: (typeof content.sections)[number]) =>
    JSON.stringify({
      ...section,
      id: "",
      blocks: section.blocks.map((block) => ({ ...block, id: "" })),
    });
  const defaults = getAtlasAdapter("note").createDefaultContent(note).sections;
  const sourceContents = [
    ...(existingContent?.source.type === "note" ? [existingContent] : []),
    ...(isAtlasContent(note.content) ? [note.content] : []),
  ];
  for (const sourceContent of sourceContents) {
    const sourceIds = sourceContent.sections.flatMap((section) => [
      section.id,
      ...section.blocks.map((block) => block.id),
    ]);
    if (
      new Set(sourceIds).size !== sourceIds.length ||
      sourceIds.some((id) => !id)
    ) {
      throw new Error(
        "Source Note Atlas content requires unique nonempty section/block identities.",
      );
    }
    for (const section of sourceContent.sections) {
      // The body is in description; tags are merged above. Header identity is in
      // the destination and the receipt, rather than a second Note header.
      const blocks = section.blocks.filter(
        (block) =>
          ![
            "noteHeader",
            "noteLegend",
            "noteBody",
            "description",
            "largeTags",
          ].includes(block.type),
      );
      for (const block of section.blocks.filter(
        (entry) => !blocks.includes(entry),
      )) {
        const type =
          block.type === "largeTags"
            ? "largeTags"
            : block.type === "noteHeader"
              ? `${owner.type}Header`
              : "description";
        const targetSection = content.sections.find((entry) =>
          entry.blocks.some((item) => item.type === type),
        );
        const targetBlock = targetSection?.blocks.find(
          (entry) => entry.type === type,
        );
        if (targetBlock) contentIdMap.set(block.id, targetBlock.id);
        if (!blocks.length && targetSection)
          contentIdMap.set(section.id, targetSection.id);
      }
      if (!blocks.length && section.blocks.length) continue;
      for (const block of blocks) {
        if (block.dataMode !== "static") {
          throw new Error(
            "Custom Note blocks bound to Note data need explicit conversion before transfer.",
          );
        }
        const hasEntityBinding = (value: unknown): boolean => {
          if (Array.isArray(value)) return value.some(hasEntityBinding);
          if (!isRecord(value)) return false;
          return (
            typeof value.entityPath === "string" ||
            (value.valueMode !== undefined && value.valueMode !== "static") ||
            Object.values(value).some(hasEntityBinding)
          );
        };
        if (hasEntityBinding(block.props) || hasEntityBinding(block.binding)) {
          throw new Error(
            "Custom Note data bindings need explicit conversion before transfer.",
          );
        }
      }
      const fingerprint = JSON.stringify({ ...section, blocks });
      if (sourceSections.has(fingerprint)) continue;
      sourceSections.add(fingerprint);
      const source = structuredClone({ ...section, blocks });
      // Untouched Note placeholders are not authored content and need no second copy.
      if (
        defaults.some(
          (candidate) => sectionValue(candidate) === sectionValue(source),
        )
      )
        continue;
      const snapshot = snapshots[section.id];
      if (
        snapshot &&
        JSON.stringify(snapshot.source) === JSON.stringify(source)
      )
        continue;
      const mappedId = contentIdMap.get(section.id);
      const targetIndex = content.sections.findIndex(
        (candidate) => candidate.id === mappedId,
      );
      const target =
        targetIndex < 0 ? undefined : content.sections[targetIndex];
      const equivalent =
        target && sectionValue(target) === sectionValue(source);
      if (equivalent) {
        contentIdMap.set(section.id, target.id);
        blocks.forEach((block, index) => {
          contentIdMap.set(block.id, target.blocks[index].id);
        });
        snapshots[section.id] = { source, written: structuredClone(target) };
        continue;
      }
      const replace =
        target &&
        snapshot &&
        JSON.stringify(target) === JSON.stringify(snapshot.written);
      if (replace) {
        content.sections.splice(targetIndex, 1);
        for (const id of [target.id, ...target.blocks.map((block) => block.id)])
          usedIds.delete(id);
      }
      const original = structuredClone(source);
      // Older receipts have no content baseline. Keep both versions if ownership of an edit is uncertain.
      if (target && !replace)
        original.title = `${original.title} (Source Note)`;
      const assignId = (id: string): string => {
        if (!id)
          throw new Error(
            "Transferred Atlas sections and blocks require identities.",
          );
        let next = contentIdMap.get(id) ?? id;
        while (usedIds.has(next)) next = [note._id, next].join(":");
        usedIds.add(next);
        contentIdMap.set(id, next);
        return next;
      };
      original.id = assignId(original.id);
      original.blocks = original.blocks.map((block) => ({
        ...block,
        id: assignId(block.id),
      }));
      if ((original.wrapper.className ?? "").split(/\s+/).includes("header")) {
        original.wrapper = { ...original.wrapper, className: "section notes" };
      }
      const closing = content.sections.findIndex((candidate) =>
        ["Plot Hooks", "Hidden Details", "General Notes", "Tags"].includes(
          candidate.title,
        ),
      );
      content.sections.splice(
        replace ? targetIndex : closing < 0 ? content.sections.length : closing,
        0,
        original,
      );
      snapshots[section.id] = { source, written: structuredClone(original) };
    }
  }
  const aliases = [
    ...new Set([
      ...(entity.aliases ?? []),
      ...(note.name && note.name !== entity.name ? [note.name] : []),
    ]),
  ];
  const result = {
    ...structuredClone(entity),
    aliases,
    description,
    tags,
    content,
  };
  return {
    entity: result,
    receipt: {
      mapId,
      sourceId,
      noteIds: [...new Set([...(previous?.noteIds ?? []), note._id])],
      owner: { ...owner },
      baseDescription,
      writtenDescription:
        descriptionEdited && previous
          ? previous.writtenDescription
          : description,
      baseTags,
      writtenTags: structuredClone(
        tagsEdited && previous ? previous.writtenTags : tags,
      ),
      baseline: {
        name: note.name,
        legend: note.legend,
        tags: structuredClone(note.tags),
      },
      contentIdMap: Object.fromEntries(contentIdMap),
      contentSnapshots: snapshots,
    },
  };
}

const entityNoteStores = {
  city: "cities",
  country: "countries",
  culture: "cultures",
  religion: "religions",
  poi: "pointsOfInterest",
  military: "military",
} as const;

// All destination, reference, receipt and deletion writes use the caller's transaction.
export async function transferEntityNotes(
  tx: EntityTransaction,
  map: MapInf,
): Promise<{ transferred: number; issues: string[] }> {
  const related: AtlasRelatedEntities = {};
  for (const storeName of Object.values(entityNoteStores)) {
    Reflect.set(
      related,
      storeName,
      await tx.objectStore(storeName).index("mapIdIndex").getAll(map.mapId),
    );
  }
  const notes = (await tx
    .objectStore("notes")
    .index("mapIdIndex")
    .getAll(map.mapId)) as TLNote[];
  const plan = planEntityNoteOwnership(map.mapId, related, notes);
  const issues = [...plan.issues];
  const receipts = structuredClone(map.entityNoteReceipts ?? []);
  const ownerKey = (owner: EntityNoteOwner) =>
    JSON.stringify([owner.type, owner.entityId]);
  const destinations = new Map<string, EntityNoteDestination>();
  for (const type of Object.keys(
    entityNoteStores,
  ) as EntityNoteOwner["type"][]) {
    const storeName = entityNoteStores[type];
    for (const entity of related[storeName] ?? []) {
      destinations.set(ownerKey({ type, entityId: entity._id }), entity);
    }
  }
  const bySource = new Map<string, TLEntityNoteReceipt>();
  const byNote = new Map<string, TLEntityNoteReceipt>();
  function indexReceipt(receipt: TLEntityNoteReceipt) {
    if (
      receipt.mapId !== map.mapId ||
      !receipt.owner.entityId ||
      !Object.keys(entityNoteStores).includes(receipt.owner.type) ||
      !receipt.sourceId ||
      getImportedNoteKey(receipt.sourceId) !== receipt.sourceId ||
      !receipt.noteIds.length ||
      new Set(receipt.noteIds).size !== receipt.noteIds.length
    ) {
      throw new Error("Invalid entity Note transfer receipt.");
    }
    if (bySource.has(receipt.sourceId))
      throw new Error("Duplicate entity Note receipt source.");
    bySource.set(receipt.sourceId, receipt);
    for (const id of receipt.noteIds) {
      if (!id || byNote.has(id))
        throw new Error("Conflicting entity Note receipt identity.");
      byNote.set(id, receipt);
    }
  }
  for (const receipt of receipts) indexReceipt(receipt);
  const noteById = new Map(notes.map((note) => [note._id, note]));
  const ownerCounts = new Map<string, number>();
  for (const transfer of plan.transfers) {
    const key = ownerKey(transfer.owner);
    ownerCounts.set(key, (ownerCounts.get(key) ?? 0) + 1);
  }
  const removed = new Set<string>();
  for (const transfer of plan.transfers) {
    const key = ownerKey(transfer.owner);
    const entity = destinations.get(key);
    const note = noteById.get(transfer.noteId);
    const previous = bySource.get(transfer.sourceId);
    if (!entity || !note)
      throw new Error("Entity Note ownership changed during the transaction.");
    if (
      (ownerCounts.get(key) ?? 0) > 1 ||
      (previous && ownerKey(previous.owner) !== key)
    ) {
      issues.push(
        `Conflicting receipts or multiple source bodies; retained Note ${note._id}.`,
      );
      continue;
    }
    let prepared: ReturnType<typeof prepareEntityNoteTransfer>;
    try {
      prepared = prepareEntityNoteTransfer(
        map.mapId,
        transfer.owner,
        entity,
        note,
        previous,
      );
    } catch (error) {
      issues.push(
        `Retained Note ${note._id}: ${error instanceof Error ? error.message : String(error)}`,
      );
      continue;
    }
    if (previous) {
      bySource.delete(previous.sourceId);
      for (const id of previous.noteIds) byNote.delete(id);
      receipts.splice(receipts.indexOf(previous), 1, prepared.receipt);
    } else receipts.push(prepared.receipt);
    indexReceipt(prepared.receipt);
    destinations.set(key, prepared.entity);
    removed.add(note._id);
  }

  // Retained conflicts keep their own references, even if an older receipt
  // mentions the same source identity.
  const retained = notes.filter((note) => !removed.has(note._id));
  const retainedIds = new Set(retained.map((note) => note._id));
  const retainedSources = new Set(
    retained.map((note) => getImportedNoteKey(note.id)),
  );
  function resolve(id: string): TLEntityNoteReceipt | undefined {
    if (retainedIds.has(id) || retainedSources.has(getImportedNoteKey(id)))
      return undefined;
    const receipt = byNote.get(id) ?? bySource.get(getImportedNoteKey(id));
    return receipt && destinations.has(ownerKey(receipt.owner))
      ? receipt
      : undefined;
  }
  function rewriteLinks(value: unknown): unknown {
    if (typeof value === "string") {
      return value.replace(
        /(^|[\s"'(=])\/view_note\/([^\s"'<>()[\]?#]+)(#[^\s"'<>()[\]?]*)?/g,
        (match, prefix: string, id: string, hash: string | undefined) => {
          let decoded: string;
          try {
            decoded = decodeURIComponent(id);
          } catch {
            return match;
          }
          const receipt = resolve(decoded);
          if (!receipt) return match;
          let anchor = hash ?? "";
          if (hash) {
            try {
              const old = decodeURIComponent(hash.slice(1));
              anchor = `#${encodeURIComponent(receipt.contentIdMap[old] ?? old)}`;
            } catch {
              return match;
            }
          }
          return `${prefix}/view_${receipt.owner.type}/${encodeURIComponent(receipt.owner.entityId)}${anchor}`;
        },
      );
    }
    if (Array.isArray(value)) return value.map(rewriteLinks);
    if (!isRecord(value)) return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, rewriteLinks(item)]),
    );
  }
  function rewriteBody<T extends object>(record: T): T {
    const result = { ...record };
    for (const key of [
      "content",
      "description",
      "legend",
      "history",
    ] as const) {
      if (Object.keys(record).includes(key)) {
        Reflect.set(result, key, rewriteLinks(Reflect.get(record, key)));
      }
    }
    return result;
  }
  const cities = new Map<string, EntityNoteDestination>();
  for (const city of related.cities ?? []) {
    cities.set(
      city._id,
      rewriteBody(
        destinations.get(ownerKey({ type: "city", entityId: city._id })) ??
          city,
      ),
    );
  }
  for (const type of Object.keys(
    entityNoteStores,
  ) as EntityNoteOwner["type"][]) {
    const storeName = entityNoteStores[type];
    for (const original of related[storeName] ?? []) {
      let next = rewriteBody(
        destinations.get(ownerKey({ type, entityId: original._id })) ??
          original,
      );
      if (type === "country" && "cities" in next) {
        next = {
          ...next,
          cities: next.cities.map((city) => cities.get(city._id) ?? city),
        } as EntityNoteDestination;
      }
      if (JSON.stringify(next) !== JSON.stringify(original))
        await tx.objectStore(storeName).put(next);
    }
  }
  for (const note of retained) {
    const next = rewriteBody(note);
    if (note.importedNote)
      next.importedNote = {
        ...note.importedNote,
        legend: String(rewriteLinks(note.importedNote.legend)),
      };
    if (note.importedTravel)
      next.importedTravel = {
        ...note.importedTravel,
        legend: String(rewriteLinks(note.importedTravel.legend)),
      };
    if (JSON.stringify(next) !== JSON.stringify(note))
      await tx.objectStore("notes").put(next);
  }
  const now = new Date().toISOString();
  const npcs = (await tx
    .objectStore("npcs")
    .index("mapIdIndex")
    .getAll(map.mapId)) as TLNPC[];
  for (const npc of npcs) {
    const next = rewriteBody(structuredClone(npc));
    next.notes = npc.notes.filter((reference) => {
      const receipt = resolve(reference.id);
      if (!receipt) return true;
      if (
        !next.relationships.some(
          (relationship) =>
            relationship.relatedEntityType === receipt.owner.type &&
            relationship.relatedEntityId === receipt.owner.entityId,
        )
      ) {
        next.relationships.push({
          id: uuidv7(),
          relatedEntityType: receipt.owner.type,
          relatedEntityId: receipt.owner.entityId,
          relationshipType: "associated-with",
          source: "manual",
          createdAt: now,
          updatedAt: now,
        });
      }
      return false;
    });
    if (JSON.stringify(next) !== JSON.stringify(npc))
      await tx.objectStore("npcs").put(next);
  }
  function rewriteReferences(
    references: TLChronicleEntityReference[],
  ): TLChronicleEntityReference[] {
    return references.map((reference) => {
      if (reference.type !== "note") return reference;
      const receipt = reference.target.entityId
        ? resolve(reference.target.entityId)
        : reference.target.source
          ? resolve(String(reference.target.source.id))
          : undefined;
      if (!receipt) return reference;
      return {
        ...reference,
        type: receipt.owner.type,
        target: { entityId: receipt.owner.entityId },
      };
    });
  }
  const events = (await tx
    .objectStore("chronicleEvents")
    .index("mapIdIndex")
    .getAll(map.mapId)) as TLChronicleEvent[];
  for (const event of events) {
    // Source text/replay baselines remain unchanged; legacy URLs still redirect.
    const next = { ...event, references: rewriteReferences(event.references) };
    if (event.source?.linkBaseline)
      next.source = {
        ...event.source,
        linkBaseline: {
          ...event.source.linkBaseline,
          references: rewriteReferences(event.source.linkBaseline.references),
        },
      };
    if (JSON.stringify(next) !== JSON.stringify(event))
      await tx.objectStore("chronicleEvents").put(next);
  }
  for (const storeName of ["eras", "developmentalEras"] as const) {
    const records = (await tx
      .objectStore(storeName)
      .index("mapIdIndex")
      .getAll(map.mapId)) as object[];
    for (const record of records) {
      const next = rewriteBody(record);
      if (JSON.stringify(next) !== JSON.stringify(record))
        await tx.objectStore(storeName).put(next);
    }
  }
  // The written baseline must match the rewritten destination text, or a
  // later reimport would mistake our own link repair for an authored edit.
  for (const receipt of receipts) {
    receipt.baseDescription = String(rewriteLinks(receipt.baseDescription));
    receipt.writtenDescription = String(
      rewriteLinks(receipt.writtenDescription),
    );
    for (const snapshot of Object.values(receipt.contentSnapshots ?? {})) {
      snapshot.written = rewriteLinks(
        snapshot.written,
      ) as typeof snapshot.written;
    }
  }
  if (
    JSON.stringify(receipts) !== JSON.stringify(map.entityNoteReceipts ?? [])
  ) {
    await tx.objectStore("maps").put({ ...map, entityNoteReceipts: receipts });
  }
  for (const id of removed) await tx.objectStore("notes").delete(id);
  return { transferred: removed.size, issues };
}
