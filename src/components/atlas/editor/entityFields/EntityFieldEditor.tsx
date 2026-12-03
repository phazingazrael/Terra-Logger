import { GoodLabel } from "../../../icons/MapIcon";
import type { Tag } from "../../../../definitions/Common";
import type { TLTradeEntry } from "../../../../definitions/TerraLogger";
import {
  formatTradeEntry,
  editImportedTradeDeals,
  normalizeTradeEntries,
  resolveTradeGood,
} from "../../../Util/economy";
import type { AtlasSourceType } from "../../../../definitions/Atlas";
import {
  coerceValueForField,
  createDefaultObjectFromFields,
  createLocalId,
  getValueAtPath,
  insertArrayItem,
  isRecord,
  removeArrayItem,
  setValueAtPath,
  updateArrayItem,
} from "./entityFieldAccess";
import type {
  AtlasEntityFieldCatalogId,
  AtlasEntityFieldEditorProps,
  AtlasEntityFieldOption,
  AtlasEntityFieldSchema,
} from "./entityFieldTypes";
import {
  getActiveAncestryDefinition,
  listActiveAncestryDefinitions,
} from "../../../NPC/generator/ancestries";
import {
  getActiveGenderDefinition,
  listActiveGenderDefinitions,
} from "../../../NPC/generator/genders";
import { listActiveNamePoolDefinitions } from "../../../NPC/generator/namePools";
import {
  listActiveAncestryAppearanceRecords,
  listActiveAppearanceTableRecords,
} from "../../../NPC/generator/appearance";
import {
  listActiveNPCAgeRanges,
  listActiveNPCProfileValues,
} from "../../../NPC/generator/profile";
import { listActiveNPCProfessions } from "../../../NPC/generator/professions";
import {
  getCurrentReferenceValue,
  getReferenceOptionLabel,
  getReferenceOptionValue,
  serializeReferenceValue,
} from "./referenceSerialization";
import { useMemo, useState } from "react";
import { getAllTags } from "../../../Tags/Tags";
import {
  Autocomplete,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Switch,
  TextField,
} from "@mui/material";

export function EntityFieldEditor<TSource extends AtlasSourceType>({
  economy,
  sourceType,
  entity,
  related,
  schema,
  value,
  onChange,
  onRelatedUpdate,
}: AtlasEntityFieldEditorProps<TSource>) {
  if (schema) {
    if (schema.label && schema.label === "Short Name") schema.label = "Name";
  }
  return (
    <div className="atlas-entity-field">
      <div className="atlas-entity-field__label">
        {schema.label === "Tags" ? "" : <span>{schema.label}</span>}

        {schema.description ? <small>{schema.description}</small> : null}
      </div>

      {renderFieldEditor({
        economy,
        sourceType,
        entity,
        related,
        schema,
        value,
        onChange,
        onRelatedUpdate,
      })}
    </div>
  );
}

function renderFieldEditor<TSource extends AtlasSourceType>(
  props: AtlasEntityFieldEditorProps<TSource>,
) {
  const { schema, value, onChange } = props;

  switch (schema.editor) {
    case "textarea":
      return (
        <textarea
          value={String(value ?? "")}
          placeholder={schema.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );

    case "number":
      return (
        <input
          type="number"
          value={String(value ?? "")}
          placeholder={schema.placeholder}
          onChange={(event) =>
            onChange(
              event.target.value === "" &&
                (props.sourceType === "poi" || props.sourceType === "military")
                ? undefined
                : coerceValueForField(event.target.value, schema, value),
            )
          }
        />
      );

    case "numberRecord":
      return <NumberRecordEditor value={value} onChange={onChange} />;

    case "boolean":
      return (
        <FormControlLabel
          className="atlas-boolean-switch"
          control={
            <Switch
              checked={Boolean(value)}
              onChange={(_, checked) => onChange(checked)}
            />
          }
          label={value ? "True" : "False"}
        />
      );
    case "select":
      return <SelectFieldEditor {...props} />;

    case "catalogSelect":
      return <CatalogSelectEditor {...props} />;

    case "stringList":
      return (
        <StringListEditor schema={schema} value={value} onChange={onChange} />
      );

    case "tradeList":
      return <TradeListEditor {...props} />;

    case "tagList":
      return <TagListEditor {...props} />;

    case "reference":
      return <ReferenceEditor {...props} />;

    case "referenceList":
      return <ReferenceListEditor {...props} />;

    case "object":
      return <ObjectEditor {...props} />;

    case "objectList":
      return <ObjectListEditor {...props} />;

    case "readonly":
      return <pre>{JSON.stringify(value, null, 2)}</pre>;

    // case "text":
    default:
      return (
        <input
          type="text"
          value={String(value ?? "")}
          placeholder={schema.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}

type CatalogOption = {
  id: string;
  name: string;
  description?: string;
};

function CatalogSelectEditor<TSource extends AtlasSourceType>({
  entity,
  related,
  schema,
  value,
  onChange,
}: AtlasEntityFieldEditorProps<TSource>) {
  const options = getCatalogOptions(
    schema.catalog,
    schema.catalogField,
    entity,
    related,
  );
  const isMapReference =
    schema.catalog === "npcReligion" || schema.catalog === "npcResidence";
  const current =
    schema.catalog === "npcReligion" &&
    Array.isArray(value) &&
    isRecord(value[0]) &&
    typeof value[0].name === "string"
      ? {
          id: typeof value[0].id === "string" ? value[0].id : "",
          name: value[0].name,
        }
      : isRecord(value) && typeof value.name === "string"
        ? {
            id: typeof value.id === "string" ? value.id : "",
            name: value.name,
            description:
              typeof value.description === "string"
                ? value.description
                : undefined,
          }
        : Array.isArray(value) &&
            value.every((entry) => typeof entry === "string")
          ? { id: value.join("/"), name: value.join("/") }
          : typeof value === "string" || typeof value === "number"
            ? { id: String(value), name: String(value) }
            : undefined;
  const selected = current
    ? (options.find(
        (option) => option.id === current.id || option.name === current.name,
      ) ?? current)
    : null;

  return (
    <Autocomplete
      freeSolo={!isMapReference}
      options={options}
      value={selected}
      getOptionLabel={(option) =>
        typeof option === "string" ? option : option.name
      }
      isOptionEqualToValue={(option, selectedValue) =>
        option.id === selectedValue.id
      }
      onChange={(_, nextValue) => {
        if (typeof nextValue === "string") {
          const name = nextValue.trim();
          onChange(name ? customCatalogValue(schema.catalog, name) : undefined);
          return;
        }
        onChange(
          nextValue
            ? catalogValue(schema.catalog, nextValue)
            : schema.catalog === "npcReligion"
              ? []
              : undefined,
        );
      }}
      renderOption={(props, option) => (
        <li
          {...props}
          key={option.id}
          style={{
            ...props.style,
            display: "grid",
            gap: option.description ? "0.2rem" : undefined,
            alignItems: "start",
            whiteSpace: "normal",
          }}
        >
          <span style={{ fontWeight: 600, lineHeight: 1.3 }}>
            {option.name}
          </span>
          {option.description ? (
            <span
              style={{
                color: "var(--text-secondary-color, currentColor)",
                fontSize: "0.825rem",
                lineHeight: 1.35,
              }}
            >
              {option.description}
            </span>
          ) : null}
        </li>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label={schema.label}
          placeholder={
            isMapReference
              ? `Select ${schema.label.toLocaleLowerCase()}`
              : `Select or enter ${schema.label.toLocaleLowerCase()}`
          }
          helperText={
            isMapReference
              ? "Choose an associated map record."
              : "Choose an enabled generator entry or enter a custom value."
          }
        />
      )}
    />
  );
}

function getCatalogOptions(
  catalog: AtlasEntityFieldCatalogId | undefined,
  catalogField: string | undefined,
  entity: unknown,
  related: AtlasEntityFieldEditorProps["related"],
): CatalogOption[] {
  switch (catalog) {
    case "npcAncestry":
      return listActiveAncestryDefinitions().map((entry) => ({
        id: entry.id,
        name: entry.name,
        description: entry.description,
      }));
    case "npcGender": {
      const ancestryId = getValueAtPath(entity, "ancestry.id");
      const ancestry =
        typeof ancestryId === "string"
          ? getActiveAncestryDefinition(ancestryId)
          : undefined;
      const allowedGenderIds = new Set(ancestry?.allowedGenderIds ?? []);
      const fantasyGenderIds = new Set(ancestry?.fantasyGenderIds ?? []);
      return listActiveGenderDefinitions()
        .filter((entry) => {
          if (allowedGenderIds.size) return allowedGenderIds.has(entry.id);
          return entry.catalog !== "fantasy" || fantasyGenderIds.has(entry.id);
        })
        .map((entry) => ({
          id: entry.id,
          name: entry.name,
          description: entry.description,
        }));
    }
    case "npcProfession":
      return listActiveNPCProfessions().map((entry) => ({
        id: entry.id,
        name: entry.name,
        description: entry.description,
      }));
    case "npcName":
      return nameOptions(entity);
    case "npcNickname":
      return uniqueCatalogOptions([
        ...namePoolOptions(entity, "nicknames"),
        ...profileOptions("nickname", entity),
      ]);
    case "npcAge":
      return ageOptions(entity);
    case "npcPronouns":
      return pronounOptions();
    case "npcPronunciation": {
      const name = String(
        getValueAtPath(entity, "fullName") ??
          getValueAtPath(entity, "name") ??
          "",
      ).trim();
      return name
        ? [{ id: `pronunciation:${name}`, name: name.split(/\s+/).join(" · ") }]
        : [];
    }
    case "npcProfile":
      return catalogField ? profileOptions(catalogField, entity) : [];
    case "npcAppearance":
      return catalogField ? appearanceOptions(catalogField, entity) : [];
    case "npcReligion":
      return (related?.religions ?? []).map((religion) => ({
        id: religion._id,
        name: religion.name,
      }));
    case "npcResidence":
      return (related?.cities ?? []).map((city) => ({
        id: city._id,
        name: city.name,
      }));
    default:
      return [];
  }
}

function catalogValue(
  catalog: AtlasEntityFieldCatalogId | undefined,
  option: CatalogOption,
): unknown {
  if (catalog === "npcAge") return Number(option.name);
  if (catalog === "npcPronouns")
    return option.name
      .split("/")
      .map((value) => value.trim())
      .filter(Boolean);
  if (catalog === "npcReligion") return [{ id: option.id, name: option.name }];
  if (catalog === "npcResidence") return { id: option.id, name: option.name };
  return catalog === "npcProfession"
    ? { id: option.id, name: option.name, description: option.description }
    : catalog === "npcAncestry" || catalog === "npcGender"
      ? { id: option.id, name: option.name }
      : option.name;
}

function customCatalogValue(
  catalog: AtlasEntityFieldCatalogId | undefined,
  name: string,
): unknown {
  if (catalog === "npcAge") {
    const age = Number(name);
    return Number.isFinite(age) && age >= 0 ? age : undefined;
  }
  if (catalog === "npcPronouns")
    return name
      .split(/[/,]/)
      .map((value) => value.trim())
      .filter(Boolean);
  const value = { id: createLocalId(`custom-${catalog ?? "catalog"}`), name };
  if (catalog === "npcProfession") return { ...value, description: "" };
  return catalog === "npcAncestry" || catalog === "npcGender" ? value : name;
}

function ancestryId(entity: unknown): string | undefined {
  const value = getValueAtPath(entity, "ancestry.id");
  return typeof value === "string" ? value : undefined;
}

function genderId(entity: unknown): string | undefined {
  const value = getValueAtPath(entity, "gender.id");
  return typeof value === "string" ? value : undefined;
}

function uniqueCatalogOptions(options: CatalogOption[]): CatalogOption[] {
  const unique = new Map<string, CatalogOption>();
  for (const option of options) {
    const key = option.name.trim().toLocaleLowerCase();
    if (key && !unique.has(key)) unique.set(key, option);
  }
  return [...unique.values()].sort((left, right) =>
    left.name.localeCompare(right.name),
  );
}

function applicableNamePools(entity: unknown) {
  const ancestry = getActiveAncestryDefinition(ancestryId(entity));
  const gender = getActiveGenderDefinition(genderId(entity));
  const poolIds =
    gender?.namePoolStrategy === "custom"
      ? gender.customNamePoolIds
      : ancestry?.namePoolIds;
  const byId = new Set(poolIds ?? []);
  return listActiveNamePoolDefinitions().filter((pool) => byId.has(pool.id));
}

function namePoolOptions(
  entity: unknown,
  field:
    | "masculineGivenNames"
    | "feminineGivenNames"
    | "neutralGivenNames"
    | "familyNames"
    | "nicknames",
): CatalogOption[] {
  return uniqueCatalogOptions(
    applicableNamePools(entity).flatMap((pool) =>
      pool[field].map((name) => ({
        id: `${pool.id}:${field}:${name}`,
        name,
        description: pool.name,
      })),
    ),
  );
}

function nameOptions(entity: unknown): CatalogOption[] {
  const gender = getActiveGenderDefinition(genderId(entity));
  const pools = applicableNamePools(entity);
  const given = pools.flatMap((pool) => {
    switch (gender?.namePoolStrategy) {
      case "masculine":
        return [...pool.masculineGivenNames, ...pool.neutralGivenNames];
      case "feminine":
        return [...pool.feminineGivenNames, ...pool.neutralGivenNames];
      case "neutral":
        return pool.neutralGivenNames.length
          ? pool.neutralGivenNames
          : [...pool.masculineGivenNames, ...pool.feminineGivenNames];
      default:
        return [
          ...pool.masculineGivenNames,
          ...pool.feminineGivenNames,
          ...pool.neutralGivenNames,
        ];
    }
  });
  const families = pools.flatMap((pool) => pool.familyNames);
  const options = given
    .flatMap((first) =>
      families.length ? families.map((last) => `${first} ${last}`) : [first],
    )
    .slice(0, 500)
    .map((name) => ({ id: `name:${name}`, name }));
  return uniqueCatalogOptions(options);
}

function ageOptions(entity: unknown): CatalogOption[] {
  const id = ancestryId(entity);
  if (!id) return [];
  const ages = new Set<number>();
  for (const range of listActiveNPCAgeRanges(id)) {
    for (let age = range.minimumAge; age <= range.maximumAge; age += 1)
      ages.add(age);
  }
  return [...ages]
    .sort((left, right) => left - right)
    .map((age) => ({ id: `age:${age}`, name: String(age) }));
}

function pronounOptions(): CatalogOption[] {
  return uniqueCatalogOptions(
    listActiveGenderDefinitions().flatMap((gender) => {
      const pronouns = gender.defaultPronouns ?? [];
      return pronouns.length
        ? [
            {
              id: `${gender.id}:pronouns`,
              name: pronouns.join("/"),
              description: gender.name,
            },
          ]
        : [];
    }),
  );
}

function profileOptions(field: string, entity: unknown): CatalogOption[] {
  const id = ancestryId(entity);
  return uniqueCatalogOptions(
    listActiveNPCProfileValues(
      field as Parameters<typeof listActiveNPCProfileValues>[0],
      id,
    ).map((entry) => ({
      id: entry.id,
      name: renderProfileTemplate(entry.value, entity),
    })),
  );
}

function renderProfileTemplate(template: string, entity: unknown): string {
  const values: Record<string, string> = {
    name: String(
      getValueAtPath(entity, "fullName") ??
        getValueAtPath(entity, "name") ??
        "",
    ),
    race: String(getValueAtPath(entity, "ancestry.name") ?? ""),
    heritage: String(getValueAtPath(entity, "heritage") ?? ""),
    profession: String(getValueAtPath(entity, "profession.name") ?? ""),
    professionPlural: String(getValueAtPath(entity, "profession.name") ?? ""),
    demeanor: String(getValueAtPath(entity, "personality.demeanor") ?? ""),
    demeanorLower: String(
      getValueAtPath(entity, "personality.demeanor") ?? "",
    ).toLocaleLowerCase(),
    activity: String(getValueAtPath(entity, "personality.activities") ?? ""),
  };
  return template.replace(
    /\{([a-zA-Z]+)\}/g,
    (_match, key: string) => values[key] ?? "",
  );
}

function appearanceOptions(table: string, entity: unknown): CatalogOption[] {
  const general = listActiveAppearanceTableRecords(table).map((entry) => ({
    id: entry.id,
    name: entry.value,
  }));
  if (table === "npc.appearance.builds") {
    const heights = listActiveAppearanceTableRecords(
      "npc.appearance.heights",
    ).map((entry) => entry.value);
    return uniqueCatalogOptions(
      heights
        .flatMap((height) =>
          general.map((build) => ({
            id: `${height}:${build.id}`,
            name: `${height} and ${build.name}`,
          })),
        )
        .slice(0, 500),
    );
  }
  if (table !== "npc.appearance.skin-tones")
    return uniqueCatalogOptions(general);
  const id = ancestryId(entity);
  const ancestrySpecific = id
    ? listActiveAncestryAppearanceRecords(id).flatMap((entry) =>
        entry.values.map((value) => ({
          id: `${entry.id}:${value}`,
          name: value,
        })),
      )
    : [];
  return uniqueCatalogOptions([...general, ...ancestrySpecific]);
}

function NumberRecordEditor({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const [newName, setNewName] = useState("");
  const items = value === undefined ? {} : value;
  if (
    !isRecord(items) ||
    Object.values(items).some(
      (count) => typeof count !== "number" || !Number.isFinite(count),
    )
  ) {
    return (
      <p role="alert">
        This field requires unit names and finite numeric counts.
      </p>
    );
  }
  const name = newName.trim();
  const duplicate = Object.keys(items).includes(name);
  return (
    <div className="atlas-entity-list-editor">
      {Object.entries(items).map(([unit, count]) => (
        <div key={unit} className="atlas-row-editor">
          <TextField
            label={unit}
            type="number"
            value={String(count)}
            slotProps={{ htmlInput: { min: 0, step: "any" } }}
            onChange={(event) => {
              const number = Number(event.target.value);
              if (Number.isFinite(number))
                onChange({ ...items, [unit]: number });
            }}
          />
          <Button
            type="button"
            variant="outlined"
            aria-label={`Remove ${unit}`}
            onClick={() =>
              onChange(
                Object.fromEntries(
                  Object.entries(items).filter(([key]) => key !== unit),
                ),
              )
            }
          >
            Remove
          </Button>
        </div>
      ))}
      <div className="atlas-row-editor">
        <TextField
          label="Unit type"
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          error={Boolean(name && duplicate)}
          helperText={
            name && duplicate ? "This unit type already exists." : undefined
          }
        />
        <Button
          type="button"
          variant="outlined"
          disabled={!name || duplicate}
          onClick={() => {
            onChange(Object.fromEntries([...Object.entries(items), [name, 0]]));
            setNewName("");
          }}
        >
          Add unit type
        </Button>
      </div>
    </div>
  );
}

function TradeListEditor<TSource extends AtlasSourceType>({
  economy,
  entity,
  onRelatedUpdate,
  schema,
  value,
  onChange,
}: AtlasEntityFieldEditorProps<TSource>) {
  const [tradeError, setTradeError] = useState<string | null>(null);
  let items: TLTradeEntry[];
  try {
    items = normalizeTradeEntries(value);
  } catch (error) {
    return (
      <p role="alert">
        {error instanceof Error
          ? error.message
          : "Unable to read trade entries."}
      </p>
    );
  }

  function editImported(
    entry: Extract<TLTradeEntry, { source: "afmg" }>,
    index: number,
    change:
      | { type: "remove" }
      | { type: "update"; goodId?: number; units?: number },
  ) {
    try {
      const mapId = "mapId" in entity ? entity.mapId : undefined;
      if (!economy || !mapId || !onRelatedUpdate)
        throw new Error("Shared economy editing is unavailable.");
      const shared = editImportedTradeDeals(economy, entry, change);
      onRelatedUpdate({
        action: "update",
        store: "maps",
        key: mapId,
        value: shared,
      });
      onChange(
        change.type === "remove"
          ? removeArrayItem(items, index)
          : updateArrayItem(items, index, {
              ...entry,
              good: { goodId: change.goodId ?? entry.good.goodId },
              units: change.units ?? entry.units,
            }),
      );
      setTradeError(null);
    } catch (error) {
      setTradeError(
        error instanceof Error
          ? error.message
          : "Unable to edit imported trade.",
      );
    }
  }
  return (
    <div className="atlas-entity-list-editor">
      {tradeError ? <p role="alert">{tradeError}</p> : null}
      {items.map((item, index) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: Trade entries have no persistent identity.
          key={`${schema.path}-${index}`}
          className="atlas-entity-object-card"
        >
          <header className="atlas-entity-object-card__header">
            <strong>
              {schema.itemLabel ?? "Item"} {index + 1}
            </strong>
            <Button
              variant="outlined"
              type="button"
              onClick={() =>
                item.source === "afmg"
                  ? editImported(item, index, { type: "remove" })
                  : onChange(removeArrayItem(items, index))
              }
            >
              Remove
            </Button>
          </header>

          {item.source === "afmg" ? (
            <>
              <small>Imported entry</small>
              <Autocomplete
                options={economy?.goods ?? []}
                value={resolveTradeGood(item, economy?.goods) ?? null}
                getOptionLabel={(good) => `${good.name} (#${good.id})`}
                renderOption={({ key, ...props }, good) => (
                  <li key={key} {...props}>
                    <GoodLabel
                      good={good}
                    >{`${good.name} (#${good.id})`}</GoodLabel>
                  </li>
                )}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                onChange={(_, good) => {
                  if (good)
                    editImported(item, index, {
                      type: "update",
                      goodId: good.id,
                    });
                }}
                renderInput={(params) => (
                  <TextField {...params} label="Catalog good" />
                )}
              />
              <TextField
                label="Good ID"
                type="number"
                value={item.good.goodId}
                slotProps={{ htmlInput: { min: 0, step: 1 } }}
                onChange={(event) => {
                  const id = Number(event.target.value);
                  if (
                    event.target.value !== "" &&
                    Number.isInteger(id) &&
                    id >= 0
                  )
                    editImported(item, index, { type: "update", goodId: id });
                }}
              />
              <TextField
                label="Quantity"
                type="number"
                value={item.units}
                slotProps={{ htmlInput: { min: 0, step: "any" } }}
                onChange={(event) => {
                  const units = Number(event.target.value);
                  if (
                    event.target.value !== "" &&
                    Number.isFinite(units) &&
                    units >= 0
                  )
                    editImported(item, index, { type: "update", units });
                }}
              />
            </>
          ) : (
            <>
              <small>
                {item.source === "legacy" ? "Legacy entry" : "Manual entry"}
              </small>
              <Autocomplete
                options={economy?.goods ?? []}
                value={resolveTradeGood(item, economy?.goods) ?? null}
                getOptionLabel={(good) => `${good.name} (#${good.id})`}
                renderOption={({ key, ...props }, good) => (
                  <li key={key} {...props}>
                    <GoodLabel
                      good={good}
                    >{`${good.name} (#${good.id})`}</GoodLabel>
                  </li>
                )}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                onChange={(_event, good) => {
                  const currentGood = resolveTradeGood(item, economy?.goods);
                  onChange(
                    updateArrayItem(items, index, {
                      ...item,
                      source: "manual",
                      good: good
                        ? { goodId: good.id }
                        : {
                            name:
                              "name" in item.good
                                ? item.good.name
                                : (currentGood?.name ?? ""),
                          },
                    }),
                  );
                }}
                renderInput={(params) => (
                  <TextField {...params} label="Catalog good" />
                )}
              />
              {"name" in item.good ? (
                <TextField
                  label="Good"
                  value={item.good.name}
                  onChange={(event) =>
                    onChange(
                      updateArrayItem(items, index, {
                        ...item,
                        source: "manual",
                        good: { name: event.target.value },
                      }),
                    )
                  }
                />
              ) : (
                <p>
                  {formatTradeEntry(
                    { ...item, units: undefined },
                    resolveTradeGood(item, economy?.goods),
                  )}
                </p>
              )}
              <TextField
                label="Quantity"
                type="number"
                value={item.units ?? ""}
                slotProps={{ htmlInput: { min: 0, step: "any" } }}
                onChange={(event) => {
                  const raw = event.target.value;
                  const units = raw === "" ? undefined : Number(raw);
                  if (
                    units !== undefined &&
                    (!Number.isFinite(units) || units < 0)
                  ) {
                    return;
                  }

                  onChange(
                    updateArrayItem(items, index, {
                      ...item,
                      source: "manual",
                      units,
                    }),
                  );
                }}
              />
            </>
          )}
        </div>
      ))}
      <Button
        variant="outlined"
        type="button"
        onClick={() =>
          onChange([...items, { source: "manual", good: { name: "" } }])
        }
      >
        Add {schema.itemLabel ?? "item"}
      </Button>
    </div>
  );
}

function StringListEditor({
  schema,
  value,
  onChange,
}: {
  schema: AtlasEntityFieldSchema;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const items = Array.isArray(value) ? value.map((item) => String(item)) : [];
  const hasOptions = Array.isArray(schema.options) && schema.options.length > 0;
  const [selectedOption, setSelectedOption] = useState("");
  const [customItem, setCustomItem] = useState("");

  function addItem(nextItem: string) {
    const trimmed = nextItem.trim();

    if (!trimmed) return;

    const alreadyExists = items.some(
      (item) => item.trim().toLowerCase() === trimmed.toLowerCase(),
    );

    if (alreadyExists) return;

    onChange([...items, trimmed]);
    setSelectedOption("");
    setCustomItem("");
  }

  function removeItem(index: number) {
    onChange(removeArrayItem(items, index));
  }

  if (hasOptions) {
    const applied = new Set(items.map((item) => item.toLowerCase()));

    const availableOptions =
      schema.options?.filter(
        (option) => !applied.has(String(option.value).toLowerCase()),
      ) ?? [];

    return (
      <div className="atlas-string-option-list-editor">
        <div className="atlas-string-option-list-editor__applied">
          {items.length > 0 ? (
            items.map((item, index) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: index is computed as PART of key, not as full key
                key={`${schema.path}-${item}-${index}`}
                className="atlas-string-pill"
              >
                <span>{item}</span>

                <Button
                  variant="outlined"
                  type="button"
                  onClick={() => removeItem(index)}
                >
                  Remove
                </Button>
              </span>
            ))
          ) : (
            <p className="atlas-muted">
              No {schema.itemLabel?.toLowerCase() ?? "items"} listed.
            </p>
          )}
        </div>

        <label>
          Add existing {schema.itemLabel?.toLowerCase() ?? "item"}
          <select
            aria-label={schema.label}
            value={selectedOption}
            onChange={(event) => {
              setSelectedOption(event.target.value);
              addItem(event.target.value);
            }}
          >
            <option value="">Select...</option>

            {availableOptions.map((option) => (
              <option key={String(option.value)} value={String(option.value)}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Add custom {schema.itemLabel?.toLowerCase() ?? "item"}
          <div className="atlas-string-option-list-editor__custom">
            <input
              value={customItem}
              placeholder={`New ${schema.itemLabel?.toLowerCase() ?? "item"}`}
              onChange={(event) => setCustomItem(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addItem(customItem);
                }
              }}
            />

            <Button
              variant="outlined"
              type="button"
              onClick={() => addItem(customItem)}
            >
              Add
            </Button>
          </div>
        </label>
      </div>
    );
  }

  return (
    <div className="atlas-entity-list-editor">
      {items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: index is computed as PART of key, not as full key
        <div key={`${schema.path}-${index}`} className="atlas-row-editor">
          <textarea
            value={item}
            placeholder={schema.itemLabel ?? "Item"}
            onChange={(event) =>
              onChange(updateArrayItem(items, index, event.target.value))
            }
          />

          <Button
            variant="outlined"
            type="button"
            onClick={() => removeItem(index)}
          >
            Remove
          </Button>
        </div>
      ))}

      <Button
        variant="outlined"
        type="button"
        onClick={() => onChange(insertArrayItem(items, ""))}
      >
        Add {schema.itemLabel ?? "item"}
      </Button>
    </div>
  );
}

type NewTagDraft = {
  name: string;
  description: string;
  type: string;
};

function TagListEditor<TSource extends AtlasSourceType>({
  entity,
  related,
  value,
  onChange,
  onRelatedUpdate,
}: AtlasEntityFieldEditorProps<TSource>) {
  const appliedTags = normalizeAppliedTags(value);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [newTagDraft, setNewTagDraft] = useState<NewTagDraft>(() =>
    createEmptyNewTagDraft(),
  );

  const availableTags = useMemo(
    () =>
      sortTagsByTypeThenName(mergeAvailableTags(related?.tags, appliedTags)),
    [related?.tags, appliedTags],
  );

  function openCreateDialog() {
    setNewTagDraft(createEmptyNewTagDraft());
    setIsCreateDialogOpen(true);
  }

  function closeCreateDialog() {
    setIsCreateDialogOpen(false);
    setNewTagDraft(createEmptyNewTagDraft());
  }

  function createAndApplyTag() {
    const trimmedName = newTagDraft.name.trim();

    if (!trimmedName) return;

    const existing = availableTags.find(
      (tag) => normalizeTagText(tag.Name) === normalizeTagText(trimmedName),
    );

    if (existing) {
      const alreadyApplied = appliedTags.some(
        (tag) => tag._id === existing._id,
      );

      if (!alreadyApplied) {
        onChange(sortTagsByTypeThenName([...appliedTags, existing]));
      }

      closeCreateDialog();
      return;
    }

    const newTag: Tag & { mapId?: string } = {
      _id: createLocalId("tag"),
      Name: trimmedName,
      Type: formatCustomTagType(newTagDraft.type),
      Default: false,
      Description: newTagDraft.description.trim(),
      mapId: getEntityMapId(entity),
    };

    onRelatedUpdate?.({
      action: "add",
      store: "tags",
      value: newTag,
    });

    onChange(sortTagsByTypeThenName([...appliedTags, newTag]));
    closeCreateDialog();
  }

  return (
    <div className="atlas-tag-picker atlas-tag-picker--autocomplete">
      <Autocomplete
        multiple
        disableCloseOnSelect
        options={availableTags}
        value={sortTagsByTypeThenName(appliedTags)}
        groupBy={(tag) => getTagTypeLabel(tag)}
        getOptionLabel={(tag) => getTagName(tag)}
        isOptionEqualToValue={(option, selectedValue) =>
          option._id === selectedValue._id
        }
        onChange={(_, nextTags) => {
          onChange(sortTagsByTypeThenName(nextTags));
        }}
        renderTags={(selectedTags, getTagProps) =>
          selectedTags.map((tag, index) => (
            // biome-ignore lint/correctness/useJsxKeyInIterable: adding key is warned that is overwritten.
            <Chip
              label={formatTagChipLabel(tag)}
              size="small"
              {...getTagProps({ index })}
            />
          ))
        }
        renderInput={(params) => (
          <TextField
            {...params}
            label="Tags"
            placeholder="Search or select tags..."
          />
        )}
      />

      <div className="atlas-tag-picker__actions">
        <Button type="button" variant="outlined" onClick={openCreateDialog}>
          Create New Tag
        </Button>
      </div>

      <Dialog
        open={isCreateDialogOpen}
        onClose={closeCreateDialog}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Create New Tag</DialogTitle>

        <DialogContent className="atlas-tag-dialog">
          <TextField
            label="Name"
            value={newTagDraft.name}
            onChange={(event) =>
              setNewTagDraft((current) => ({
                ...current,
                name: event.target.value,
              }))
            }
            fullWidth
            autoFocus
            margin="normal"
          />

          <TextField
            label="Description"
            value={newTagDraft.description}
            onChange={(event) =>
              setNewTagDraft((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
            fullWidth
            multiline
            minRows={4}
            margin="normal"
          />

          <TextField
            label="Type"
            value={newTagDraft.type}
            onChange={(event) =>
              setNewTagDraft((current) => ({
                ...current,
                type: event.target.value,
              }))
            }
            fullWidth
            margin="normal"
            helperText={`Saved as: ${formatCustomTagType(newTagDraft.type)}`}
          />
        </DialogContent>

        <DialogActions>
          <Button type="button" onClick={closeCreateDialog}>
            Cancel
          </Button>

          <Button
            type="button"
            variant="contained"
            disabled={!newTagDraft.name.trim()}
            onClick={createAndApplyTag}
          >
            Create & Apply
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}

function normalizeAppliedTags(value: unknown): Tag[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((entry) => {
    const tag = normalizeTag(entry);
    return tag ? [tag] : [];
  });
}

function mergeAvailableTags(
  activeMapTags: Tag[] | undefined,
  appliedTags: Tag[],
): Tag[] {
  const output: Tag[] = [];
  const seen = new Set<string>();

  function addTag(tag: unknown) {
    const normalized = normalizeTag(tag);

    if (!normalized) return;
    if (seen.has(normalized._id)) return;

    seen.add(normalized._id);
    output.push(normalized);
  }

  for (const tag of activeMapTags ?? []) {
    addTag(tag);
  }

  for (const group of getAllTags()) {
    for (const tag of group.Tags ?? []) {
      addTag(tag);
    }
  }

  for (const tag of appliedTags) {
    addTag(tag);
  }

  return output.sort((a, b) => {
    const typeCompare = String(a.Type ?? "").localeCompare(
      String(b.Type ?? ""),
    );

    if (typeCompare !== 0) return typeCompare;

    return String(a.Name ?? "").localeCompare(String(b.Name ?? ""));
  });
}

function normalizeTag(value: unknown): Tag | null {
  if (!value || typeof value !== "object") return null;

  const record = value as Record<string, unknown>;
  const id = record._id;

  if (typeof id !== "string" || !id) return null;

  return {
    _id: id,
    Name: typeof record.Name === "string" ? record.Name : "",
    Type: typeof record.Type === "string" ? record.Type : "",
    Default: Boolean(record.Default),
    Description:
      typeof record.Description === "string" ? record.Description : "",
  };
}

function ReferenceEditor<TSource extends AtlasSourceType>({
  related,
  schema,
  value,
  onChange,
}: AtlasEntityFieldEditorProps<TSource>) {
  const options = schema.referenceCollection
    ? (related?.[schema.referenceCollection] ?? [])
    : [];

  const currentValue = getCurrentReferenceValue(value);

  return (
    <select
      value={currentValue}
      onChange={(event) => {
        const selectedEntity = options.find(
          (option) => getReferenceOptionValue(option) === event.target.value,
        );

        onChange(
          selectedEntity
            ? serializeReferenceValue(
                schema.referenceSerializer,
                selectedEntity,
              )
            : "",
        );
      }}
    >
      <option value="">Select...</option>

      {options.map((option, index) => {
        const optionValue = getReferenceOptionValue(option);

        return (
          <option
            // biome-ignore lint/suspicious/noArrayIndexKey: index is computed as PART of key, not as full key
            key={`${schema.path}-${index}-${optionValue}`}
            value={optionValue}
          >
            {getReferenceOptionLabel(option, schema.referenceLabelPath)}
          </option>
        );
      })}
    </select>
  );
}

function ReferenceListEditor<TSource extends AtlasSourceType>({
  related,
  schema,
  value,
  onChange,
}: AtlasEntityFieldEditorProps<TSource>) {
  const items = Array.isArray(value) ? value : [];
  const options = schema.referenceCollection
    ? (related?.[schema.referenceCollection] ?? [])
    : [];

  function addReference(rawValue: string) {
    const selectedEntity = options.find(
      (option) => getReferenceOptionValue(option) === rawValue,
    );

    if (!selectedEntity) return;

    onChange([
      ...items,
      serializeReferenceValue(schema.referenceSerializer, selectedEntity),
    ]);
  }

  return (
    <div className="atlas-entity-list-editor">
      {items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: index is computed as PART of key, not as full key
        <div key={`${schema.path}-${index}`} className="atlas-row-editor">
          <span>{getReferenceOptionLabel(item) || String(item)}</span>

          <Button
            variant="outlined"
            type="button"
            onClick={() => onChange(removeArrayItem(items, index))}
          >
            Remove
          </Button>
        </div>
      ))}

      <select
        aria-label={`Add ${schema.itemLabel ?? schema.label ?? "reference"}`}
        value=""
        onChange={(event) => {
          addReference(event.target.value);
          event.currentTarget.value = "";
        }}
      >
        <option value="">Add {schema.itemLabel ?? "reference"}...</option>

        {options.map((option, index) => {
          const optionValue = getReferenceOptionValue(option);

          return (
            <option
              // biome-ignore lint/suspicious/noArrayIndexKey: index is computed as PART of key, not as full key
              key={`${schema.path}-add-${index}-${optionValue}`}
              value={optionValue}
            >
              {getReferenceOptionLabel(option, schema.referenceLabelPath)}
            </option>
          );
        })}
      </select>
    </div>
  );
}

function ObjectEditor<TSource extends AtlasSourceType>(
  props: AtlasEntityFieldEditorProps<TSource>,
) {
  const { schema, value, onChange } = props;
  const objectValue = isRecord(value) ? value : {};

  return (
    <div className="atlas-entity-object-card">
      {schema.itemFields?.map((field) => (
        <EntityFieldEditor
          key={field.path}
          sourceType={props.sourceType}
          entity={props.entity}
          related={props.related}
          economy={props.economy}
          onRelatedUpdate={props.onRelatedUpdate}
          schema={field}
          value={getValueAtPath(objectValue, field.path)}
          onChange={(nextValue) =>
            onChange(setValueAtPath(objectValue, field.path, nextValue))
          }
        />
      ))}
    </div>
  );
}

function ObjectListEditor<TSource extends AtlasSourceType>(
  props: AtlasEntityFieldEditorProps<TSource>,
) {
  const { schema, value, onChange } = props;
  const items = Array.isArray(value) ? value : [];

  return (
    <div className="atlas-entity-list-editor">
      {items.map((item, index) => {
        const objectItem = isRecord(item) ? item : {};

        return (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: index is computed as PART of key, not as full key
            key={`${schema.path}-${index}`}
            className="atlas-entity-object-card"
          >
            <header className="atlas-entity-object-card__header">
              <strong>
                {schema.itemLabel ?? "Item"} {index + 1}
              </strong>

              <Button
                variant="outlined"
                type="button"
                onClick={() => onChange(removeArrayItem(items, index))}
              >
                Remove
              </Button>
            </header>

            {schema.itemFields?.map((field) => (
              <EntityFieldEditor
                key={field.path}
                sourceType={props.sourceType}
                entity={props.entity}
                related={props.related}
                economy={props.economy}
                onRelatedUpdate={props.onRelatedUpdate}
                schema={field}
                value={getValueAtPath(objectItem, field.path)}
                onChange={(nextValue) =>
                  onChange(
                    updateArrayItem(
                      items,
                      index,
                      setValueAtPath(objectItem, field.path, nextValue),
                    ),
                  )
                }
              />
            ))}
          </div>
        );
      })}

      <Button
        variant="outlined"
        type="button"
        onClick={() =>
          onChange([
            ...items,
            createDefaultObjectFromFields(schema.itemFields ?? []),
          ])
        }
      >
        Add {schema.itemLabel ?? "item"}
      </Button>
    </div>
  );
}

function SelectFieldEditor<TSource extends AtlasSourceType>({
  sourceType,
  related,
  schema,
  value,
  onChange,
}: AtlasEntityFieldEditorProps<TSource>) {
  const options = getSelectOptions({
    sourceType,
    related,
    schema,
    value,
  });

  return (
    <select
      aria-label={schema.label}
      value={String(value ?? "")}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">Select...</option>

      {options.map((option) => (
        <option key={String(option.value)} value={String(option.value)}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function getSelectOptions<TSource extends AtlasSourceType>({
  sourceType,
  related,
  schema,
  value,
}: {
  sourceType: TSource;
  related: AtlasEntityFieldEditorProps<TSource>["related"];
  schema: AtlasEntityFieldSchema;
  value: unknown;
}): AtlasEntityFieldOption[] {
  const staticOptions = schema.options ?? [];

  if (sourceType === "country" && schema.path === "type") {
    return mergeSelectOptions(
      staticOptions,
      getKnownCountryTypeOptions(related?.countries, value),
    );
  }

  return mergeSelectOptions(staticOptions, valueToSelectOption(value));
}

function getKnownCountryTypeOptions(
  countries: unknown,
  currentValue: unknown,
): AtlasEntityFieldOption[] {
  const values = new Set<string>();

  if (Array.isArray(countries)) {
    for (const country of countries) {
      if (!country || typeof country !== "object") continue;

      const type = (country as Record<string, unknown>).type;

      if (typeof type === "string" && type.trim()) {
        values.add(type.trim());
      }
    }
  }

  if (typeof currentValue === "string" && currentValue.trim()) {
    values.add(currentValue.trim());
  }

  return Array.from(values)
    .sort((a, b) =>
      a.localeCompare(b, undefined, {
        sensitivity: "base",
        numeric: true,
      }),
    )
    .map((type) => ({
      label: type,
      value: type,
    }));
}

function valueToSelectOption(value: unknown): AtlasEntityFieldOption[] {
  if (typeof value !== "string" || !value.trim()) return [];

  return [
    {
      label: value,
      value,
    },
  ];
}

function mergeSelectOptions(
  ...optionGroups: AtlasEntityFieldOption[][]
): AtlasEntityFieldOption[] {
  const output: AtlasEntityFieldOption[] = [];
  const seen = new Set<string>();

  for (const options of optionGroups) {
    for (const option of options) {
      const key = String(option.value);

      if (!key.trim()) continue;
      if (seen.has(key)) continue;

      seen.add(key);
      output.push(option);
    }
  }

  return output;
}

function createEmptyNewTagDraft(): NewTagDraft {
  return {
    name: "",
    description: "",
    type: "",
  };
}

function formatCustomTagType(value: string): string {
  const trimmed = value
    .trim()
    .replace(/^Custom\s*-\s*/i, "")
    .trim();

  return `Custom - ${trimmed || "General"}`;
}

function formatTagChipLabel(tag: Tag): string {
  const name = getTagName(tag);
  const type = getTagTypeLabel(tag);

  if (!type || type === "Uncategorized") return name;

  return `${name} · ${type}`;
}

function sortTagsByTypeThenName(tags: Tag[]): Tag[] {
  return [...tags].sort((a, b) => {
    const typeCompare = getTagTypeLabel(a).localeCompare(
      getTagTypeLabel(b),
      undefined,
      {
        sensitivity: "base",
        numeric: true,
      },
    );

    if (typeCompare !== 0) return typeCompare;

    return getTagName(a).localeCompare(getTagName(b), undefined, {
      sensitivity: "base",
      numeric: true,
    });
  });
}

function getTagTypeLabel(tag: Tag): string {
  const type = tag.Type?.trim();

  if (!type) return "Uncategorized";

  return formatTagTypeLabel(type);
}

function formatTagTypeLabel(value: string): string {
  return value
    .trim()
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function getTagName(tag: Tag): string {
  return tag.Name?.trim() || "Unnamed tag";
}

function normalizeTagText(value: string): string {
  return value.trim().toLowerCase();
}

function getEntityMapId(entity: unknown): string | undefined {
  if (!entity || typeof entity !== "object") return undefined;

  const mapId = (entity as Record<string, unknown>).mapId;

  return typeof mapId === "string" ? mapId : undefined;
}
