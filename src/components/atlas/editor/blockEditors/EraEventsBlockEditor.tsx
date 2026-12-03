import { useState } from "react";
import { v7 as uuidv7 } from "uuid";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  MenuItem,
  TextField,
  Typography,
  createFilterOptions,
} from "@mui/material";
import type {
  AtlasBlock,
  AtlasEditorContext,
} from "../../../../definitions/Atlas";
import type {
  TLChronicleDate,
  TLChronicleEdit,
  TLChronicleEntityReference,
  TLChronicleEvent,
  TLEraEvent,
  TLMapEra,
} from "../../../../definitions/History";
import {
  createEraEventFromNPC,
  parseChronicleDate,
} from "../../../HistoryGenerator/eras/eraEvents";

export function EraEventsBlockEditor({
  context,
}: {
  context: AtlasEditorContext;
}) {
  const [npcId, setNPCId] = useState("");
  const [entryId, setEntryId] = useState("");
  if (context.sourceType !== "era") return null;
  const era = context.entity as TLMapEra;
  const events = era.events ?? [];
  const npcs = context.related?.npcs ?? [];
  const npc = npcs.find((item) => item._id === npcId) ?? null;
  const entry = npc?.history.find((item) => item.id === entryId);
  const selectedLink =
    npc && entry ? { npcId: npc._id, entryId: entry.id } : null;
  function save(items: TLEraEvent[]) {
    context.onEntityFieldChange({ path: "events", value: items });
  }
  function change(id: string, patch: Partial<TLEraEvent>) {
    save(events.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }
  function move(index: number, offset: number) {
    const next = [...events];
    const [item] = next.splice(index, 1);
    next.splice(index + offset, 0, item);
    save(next);
  }
  return (
    <Box className="atlas-entity-list-editor" sx={{ display: "grid", gap: 2 }}>
      <Typography color="text.secondary">
        New authored-event drafts use local years and become shared Chronicle
        records on Save. Edit existing events using the selector below. Date
        text is optional.
      </Typography>
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
        <Button
          type="button"
          variant="outlined"
          onClick={() =>
            save([
              ...events,
              {
                id: uuidv7(),
                name: "",
                year: era.firstYear,
                description: "",
              },
            ])
          }
        >
          Add event
        </Button>
        <Button
          type="button"
          disabled={events.length < 2}
          onClick={() =>
            save(
              [...events].sort(
                (a, b) =>
                  (Number.isFinite(a.year) ? a.year : Infinity) -
                  (Number.isFinite(b.year) ? b.year : Infinity),
              ),
            )
          }
        >
          Sort by year
        </Button>
      </Box>
      <Box sx={{ display: "grid", gap: 1 }}>
        <Typography variant="subtitle2">
          Add or link selected NPC history
        </Typography>
        <Autocomplete
          options={npcs}
          value={npc}
          getOptionLabel={(item) => item.fullName || item.name}
          isOptionEqualToValue={(a, b) => a._id === b._id}
          onChange={(_event, value) => {
            setNPCId(value?._id ?? "");
            setEntryId("");
          }}
          renderInput={(params) => <TextField {...params} label="NPC" />}
        />
        <TextField
          select
          label="History entry"
          value={entryId}
          disabled={!npc}
          onChange={(event) => setEntryId(event.target.value)}
        >
          <MenuItem value="">Select history entry</MenuItem>
          {(npc?.history ?? []).map((item) => (
            <MenuItem key={item.id} value={item.id}>
              {item.title}
            </MenuItem>
          ))}
        </TextField>
        <Button
          type="button"
          variant="outlined"
          disabled={
            !npc ||
            !entry ||
            events.some((item) =>
              item.npcHistory?.some(
                (link) => link.npcId === npcId && link.entryId === entryId,
              ),
            )
          }
          onClick={() => {
            if (npc && entry)
              save([...events, createEraEventFromNPC(era, npc, entry)]);
          }}
        >
          Add selected history as an event
        </Button>
        <Typography variant="caption">
          Only selected entries are added. Births and appointments are available
          when recorded in NPC history. Imported years must fall within this
          era.
        </Typography>
      </Box>
      {events.map((item, index) => (
        <Box
          key={item.id}
          className="atlas-entity-object-card"
          sx={{ display: "grid", gap: 2 }}
        >
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
            <Button
              type="button"
              disabled={index === 0}
              onClick={() => move(index, -1)}
            >
              Move up
            </Button>
            <Button
              type="button"
              disabled={index === events.length - 1}
              onClick={() => move(index, 1)}
            >
              Move down
            </Button>
            <Button
              type="button"
              color="error"
              onClick={() =>
                save(events.filter((event) => event.id !== item.id))
              }
            >
              Remove event
            </Button>
          </Box>
          <TextField
            required
            label="Event name"
            value={item.name}
            onChange={(event) => change(item.id, { name: event.target.value })}
          />
          <Box
            sx={{
              display: "grid",
              gap: 2,
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
            }}
          >
            <TextField
              required
              label={`Local year (${era.shortName})`}
              type="number"
              value={Number.isFinite(item.year) ? item.year : ""}
              error={
                !Number.isSafeInteger(item.year) ||
                item.year < era.firstYear ||
                item.year > era.finalYear
              }
              helperText={`Years ${era.firstYear}–${era.finalYear}`}
              slotProps={{
                htmlInput: { min: era.firstYear, max: era.finalYear, step: 1 },
              }}
              onChange={(event) =>
                change(item.id, {
                  year: event.target.value.trim()
                    ? Number(event.target.value)
                    : Number.NaN,
                })
              }
            />
            <TextField
              label="Date text (optional)"
              value={item.dateText ?? ""}
              placeholder="3rd day of Frostfall"
              onChange={(event) =>
                change(item.id, { dateText: event.target.value })
              }
            />
          </Box>
          <TextField
            multiline
            minRows={3}
            label="Details / description"
            value={item.description}
            onChange={(event) =>
              change(item.id, { description: event.target.value })
            }
          />
          <Button
            type="button"
            disabled={
              !selectedLink ||
              item.npcHistory?.some(
                (link) =>
                  link.npcId === selectedLink.npcId &&
                  link.entryId === selectedLink.entryId,
              )
            }
            onClick={() => {
              if (selectedLink)
                change(item.id, {
                  npcHistory: [...(item.npcHistory ?? []), selectedLink],
                });
            }}
          >
            Link selected NPC history to this event
          </Button>
          {(item.npcHistory ?? []).map((link) => {
            const sourceNPC = npcs.find(
              (candidate) => candidate._id === link.npcId,
            );
            const sourceEntry = sourceNPC?.history.find(
              (candidate) => candidate.id === link.entryId,
            );
            return (
              <Chip
                key={`${link.npcId}:${link.entryId}`}
                label={
                  sourceNPC && sourceEntry
                    ? `${sourceNPC.name}: ${sourceEntry.title}`
                    : "NPC history unavailable"
                }
                onDelete={() =>
                  change(item.id, {
                    npcHistory: item.npcHistory?.filter(
                      (candidate) =>
                        candidate.npcId !== link.npcId ||
                        candidate.entryId !== link.entryId,
                    ),
                  })
                }
              />
            );
          })}
        </Box>
      ))}
      <ImportedChronicleEditor context={context} selectedLink={selectedLink} />
      <Alert severity="info">
        NPC links do not change NPC ages, history years, or text. Events are
        shared across matching Eras. Removing one hides it from all Era
        timelines and exports after Save.
      </Alert>
    </Box>
  );
}

// Historical Events use the same guarded Chronicle editor as Era timelines, but own
// their record and Atlas page instead of sending users back through an Era page.
export function HistoricalEventBlockEditor({
  block: _block,
  context,
}: {
  block: AtlasBlock;
  context: AtlasEditorContext;
}) {
  if (context.sourceType !== "historicalEvent") return null;
  const event = context.entity as TLChronicleEvent;
  const existing = context.chronicleEdits?.find(
    (item) => item.before._id === event._id,
  );
  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <Typography color="text.secondary">
        This event is shared across every Historical Era it overlaps. Its
        authored details and relationships remain protected when you save.
      </Typography>
      <ImportedChronicleCard
        event={event}
        existing={existing}
        context={context}
        selectedLink={null}
      />
    </Box>
  );
}

export function HistoricalEventParticipantsBlockEditor({
  context,
}: {
  context: AtlasEditorContext;
}) {
  if (context.sourceType !== "historicalEvent") return null;
  const event = context.entity as TLChronicleEvent;
  const existing = context.chronicleEdits?.find(
    (item) => item.before._id === event._id,
  );
  return (
    <ImportedChronicleCard
      event={event}
      existing={existing}
      context={context}
      selectedLink={null}
      participantsOnly
    />
  );
}

export function HistoricalEventHeaderBlockEditor({
  context,
}: {
  context: AtlasEditorContext;
}) {
  if (context.sourceType !== "historicalEvent") return null;
  const event = context.entity as TLChronicleEvent;
  const existing = context.chronicleEdits?.find(
    (item) => item.before._id === event._id,
  );
  return (
    <ImportedChronicleCard
      event={event}
      existing={existing}
      context={context}
      selectedLink={null}
      headerOnly
    />
  );
}

function ImportedChronicleEditor({
  context,
  selectedLink,
}: {
  context: AtlasEditorContext;
  selectedLink: { npcId: string; entryId: string } | null;
}) {
  const [eventId, setEventId] = useState("");
  const era = context.entity as TLMapEra;
  const events = (context.related?.chronicleEvents ?? [])
    .filter((event) => event.mapId === era.mapId)
    .sort((left, right) => left.order - right.order);
  const selected = events.find((event) => event._id === eventId);
  const edit = context.chronicleEdits?.find(
    (item) => item.before._id === eventId,
  );
  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      <Typography variant="h6">Chronicle events</Typography>
      <Typography color="text.secondary">
        Select any event in this map. Dates use absolute chronology years; each
        matching Era displays its own local years. Changes apply when you save
        the page.
      </Typography>
      <TextField
        select
        label="Chronicle event"
        value={eventId}
        onChange={(event) => setEventId(event.target.value)}
      >
        <MenuItem value="">Select an event</MenuItem>
        {events.map((event) => (
          <MenuItem key={event._id} value={event._id}>
            {event.name}
            {event.deleted || event.source?.deleted ? " (removed)" : ""}
          </MenuItem>
        ))}
      </TextField>
      {selected ? (
        <ImportedChronicleCard
          key={selected._id}
          event={selected}
          existing={edit}
          context={context}
          selectedLink={selectedLink}
        />
      ) : null}
    </Box>
  );
}

export function ImportedChronicleCard({
  event,
  existing,
  context,
  selectedLink,
  participantsOnly = false,
  headerOnly = false,
}: {
  event: TLChronicleEvent;
  existing?: TLChronicleEdit;
  context: AtlasEditorContext;
  selectedLink: { npcId: string; entryId: string } | null;
  participantsOnly?: boolean;
  headerOnly?: boolean;
}) {
  // Capture the original snapshot; preview updates must not replace the save guard.
  const [before] = useState(() => structuredClone(existing?.before ?? event));
  const [draft, setDraft] = useState<TLChronicleEdit["after"]>(() =>
    structuredClone(existing?.after ?? event),
  );
  const [removed, setRemoved] = useState(
    existing?.removed ?? event.deleted ?? event.source?.deleted ?? false,
  );
  const [targetKey, setTargetKey] = useState("");
  const [role, setRole] =
    useState<TLChronicleEntityReference["role"]>("participant");
  function change(
    patch: Partial<TLChronicleEdit["after"]>,
    nextRemoved = removed,
  ) {
    const after = { ...draft, ...patch };
    setDraft(after);
    setRemoved(nextRemoved);
    context.onRelatedUpdate({
      action: "update",
      store: "chronicleEvents",
      key: before._id,
      value: { before, after, removed: nextRemoved },
    });
  }
  const options: Array<{
    key: string;
    type: TLChronicleEntityReference["type"];
    id: string;
    label: string;
  }> = [];
  const collections = [
    ["city", context.related?.cities],
    ["country", context.related?.countries],
    ["culture", context.related?.cultures],
    ["religion", context.related?.religions],
    ["npc", context.related?.npcs],
    ["note", context.related?.notes],
    ["poi", context.related?.pointsOfInterest],
    ["military", context.related?.military],
  ] as const;
  for (const [type, records] of collections)
    for (const record of records ?? []) {
      if ("mapId" in record && record.mapId !== event.mapId) continue;
      options.push({
        key: JSON.stringify([type, record._id]),
        type,
        id: record._id,
        label: `${record.name} (${type})`,
      });
    }
  const target = options.find((item) => item.key === targetKey) ?? null;
  const eventTypeOptions = Array.from(
    new Set([
      "custom",
      "war",
      "battle",
      "alliance",
      "vassalage",
      ...(context.related?.chronicleEvents ?? []).map((item) => item.type),
    ]),
  ).sort((left, right) => left.localeCompare(right));
  const roleOptions = (
    [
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
    ] as TLChronicleEntityReference["role"][]
  ).map((item) => ({ id: item, label: item.replace(/-/g, " ") }));
  const selectedRole = roleOptions.find((item) => item.id === role) ?? null;
  const parents = (context.related?.chronicleEvents ?? []).filter(
    (item) =>
      item.mapId === event.mapId &&
      item._id !== event._id &&
      !item.deleted &&
      !item.source?.deleted,
  );
  const headerFields = (
    <>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
        <Chip label={draft.type} />
        {removed ? <Chip label="Removed on Save" color="warning" /> : null}
        <Button
          type="button"
          color={removed ? "primary" : "error"}
          onClick={() => change({}, !removed)}
        >
          {removed ? "Restore event" : "Remove event"}
        </Button>
      </Box>
      <TextField
        required
        label="Event name"
        value={draft.name}
        onChange={(input) => change({ name: input.target.value })}
      />
      <Autocomplete<string, false, false, true>
        freeSolo
        openOnFocus={false}
        options={eventTypeOptions}
        value={draft.type}
        filterOptions={createFilterOptions({ limit: 100 })}
        onChange={(_event, value) => {
          const type = value?.trim() || "custom";
          change({
            type,
            battle:
              type === "battle"
                ? (draft.battle ?? { winner: null, status: ["", ""] })
                : draft.battle,
          });
        }}
        onInputChange={(_event, value) => {
          const type = value.trim();
          if (type)
            change({
              type,
              battle:
                type === "battle"
                  ? (draft.battle ?? { winner: null, status: ["", ""] })
                  : draft.battle,
            });
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            required
            label="Event type"
            helperText="Type to select a known event type or enter a world-specific one."
          />
        )}
      />
    </>
  );
  const participantFields = (
    <Box className="atlas-entity-object-card" sx={{ display: "grid", gap: 2 }}>
      <Autocomplete
        options={options}
        value={target}
        openOnFocus={false}
        getOptionLabel={(item) => item.label}
        isOptionEqualToValue={(left, right) => left.key === right.key}
        filterOptions={createFilterOptions({
          stringify: (item) => item.label,
          limit: 100,
        })}
        onChange={(_input, value) => setTargetKey(value?.key ?? "")}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Participant or impacted entity"
            helperText="Type to search Cities, Countries, NPCs, Religions, Organizations, and other map records."
          />
        )}
      />
      <Autocomplete
        options={roleOptions}
        value={selectedRole}
        openOnFocus={false}
        getOptionLabel={(item) => item.label}
        isOptionEqualToValue={(left, right) => left.id === right.id}
        filterOptions={createFilterOptions({
          stringify: (item) => item.label,
          limit: 100,
        })}
        onChange={(_input, value) => setRole(value?.id ?? "participant")}
        renderInput={(params) => <TextField {...params} label="Impact role" />}
      />
      <Button
        type="button"
        disabled={!target}
        onClick={() => {
          if (!target) return;
          const reference: TLChronicleEntityReference = {
            type: target.type,
            role,
            target: { entityId: target.id },
          };
          if (
            draft.references.some(
              (item) => JSON.stringify(item) === JSON.stringify(reference),
            )
          )
            return;
          change({ references: [...draft.references, reference] });
        }}
      >
        Add participant or impact
      </Button>
      {[
        ...new Map(
          draft.references
            .filter((reference) => reference.target.entityId)
            .map((reference) => [JSON.stringify(reference), reference]),
        ),
      ].map(([key, reference]) => {
        const option = options.find(
          (item) =>
            item.type === reference.type &&
            item.id === reference.target.entityId,
        );
        const name =
          option?.label ??
          `${reference.type} unavailable record ${reference.target.entityId}`;
        return (
          <Chip
            key={key}
            label={`${reference.role}: ${name}`}
            onDelete={() =>
              change({
                references: draft.references.filter(
                  (item) => JSON.stringify(item) !== key,
                ),
              })
            }
          />
        );
      })}
    </Box>
  );
  if (participantsOnly)
    return (
      <Box sx={{ display: "grid", gap: 2 }}>
        <Typography color="text.secondary">
          Link the people, places, groups, and entities affected by this event.
        </Typography>
        {participantFields}
      </Box>
    );
  if (headerOnly)
    return <Box sx={{ display: "grid", gap: 2 }}>{headerFields}</Box>;
  return (
    <Box className="atlas-entity-object-card" sx={{ display: "grid", gap: 2 }}>
      {headerFields}
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
        }}
      >
        <ChronicleDateField
          label="Start date"
          value={draft.start}
          onChange={(start) => change({ start: start ?? { year: Number.NaN } })}
        />
        <ChronicleDateField
          label="End date (blank means ongoing)"
          value={draft.end}
          optional
          onChange={(end) => change({ end })}
        />
      </Box>
      <TextField
        label="Date text (optional)"
        value={draft.dateText ?? ""}
        onChange={(input) => change({ dateText: input.target.value })}
      />
      <TextField
        multiline
        minRows={3}
        label="Details / description"
        value={draft.description}
        onChange={(input) => change({ description: input.target.value })}
      />
      <TextField
        multiline
        label="Action text (optional)"
        value={draft.act ?? ""}
        helperText="Stored as text; Terra-Logger does not execute it."
        onChange={(input) => change({ act: input.target.value || undefined })}
      />
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
        }}
      >
        {(["cell", "x", "y"] as const).map((field) => {
          const value = draft.location?.[field];
          return (
            <TextField
              key={field}
              type="number"
              label={`Location ${field}`}
              value={
                value === undefined || !Number.isFinite(value) ? "" : value
              }
              slotProps={{
                htmlInput: {
                  step: field === "cell" ? 1 : "any",
                  min: field === "cell" ? 0 : undefined,
                },
              }}
              onChange={(input) =>
                change({
                  location: {
                    ...draft.location,
                    [field]: input.target.value.trim()
                      ? Number(input.target.value)
                      : undefined,
                  },
                })
              }
            />
          );
        })}
      </Box>
      <Button
        type="button"
        disabled={!draft.location}
        onClick={() => change({ location: undefined })}
      >
        Clear location
      </Button>
      <Typography variant="caption">
        Coordinates require both X and Y. Changing location does not rewrite
        participant or current-cell context links.
      </Typography>
      {draft.battle ? (
        <Box sx={{ display: "grid", gap: 2 }}>
          <Typography variant="subtitle2">
            Battle details (retained when changing event type)
          </Typography>
          <TextField
            select
            label="Winner"
            value={draft.battle.winner ?? ""}
            onChange={(input) =>
              change({
                battle: {
                  ...draft.battle,
                  status: draft.battle?.status ?? ["", ""],
                  winner:
                    input.target.value === ""
                      ? null
                      : (input.target.value as "attackers" | "defenders"),
                },
              })
            }
          >
            <MenuItem value="">Undetermined</MenuItem>
            <MenuItem value="attackers">Attackers</MenuItem>
            <MenuItem value="defenders">Defenders</MenuItem>
          </TextField>
          <TextField
            label="Attackers' status"
            value={draft.battle.status[0]}
            onChange={(input) =>
              change({
                battle: {
                  ...draft.battle,
                  winner: draft.battle?.winner ?? null,
                  status: [input.target.value, draft.battle?.status[1] ?? ""],
                },
              })
            }
          />
          <TextField
            label="Defenders' status"
            value={draft.battle.status[1]}
            onChange={(input) =>
              change({
                battle: {
                  ...draft.battle,
                  winner: draft.battle?.winner ?? null,
                  status: [draft.battle?.status[0] ?? "", input.target.value],
                },
              })
            }
          />
        </Box>
      ) : null}
      <TextField
        select
        label="Parent event"
        value={draft.parentId ?? ""}
        onChange={(input) =>
          change({ parentId: input.target.value || undefined })
        }
      >
        <MenuItem value="">No parent</MenuItem>
        {draft.parentId &&
        !parents.some((item) => item._id === draft.parentId) ? (
          <MenuItem value={draft.parentId}>
            Unavailable parent (preserved)
          </MenuItem>
        ) : null}
        {parents.map((item) => (
          <MenuItem key={item._id} value={item._id}>
            {item.name}
          </MenuItem>
        ))}
      </TextField>
      <Typography variant="subtitle2">Participants &amp; Impact</Typography>
      {participantFields}
      <TextField
        label="Tags (comma-separated)"
        value={draft.tags.join(", ")}
        onChange={(input) =>
          change({
            tags: input.target.value
              .split(",")
              .map((tag) => tag.trim())
              .filter(Boolean),
          })
        }
      />
      <TextField
        label="Order within the same year"
        type="number"
        value={Number.isFinite(draft.order) ? draft.order : ""}
        slotProps={{ htmlInput: { min: 0, step: 1 } }}
        onChange={(input) =>
          change({
            order: input.target.value.trim()
              ? Number(input.target.value)
              : Number.NaN,
          })
        }
      />
      <Button
        type="button"
        disabled={
          !selectedLink ||
          draft.npcHistory?.some(
            (link) =>
              link.npcId === selectedLink.npcId &&
              link.entryId === selectedLink.entryId,
          )
        }
        onClick={() => {
          if (selectedLink)
            change({ npcHistory: [...(draft.npcHistory ?? []), selectedLink] });
        }}
      >
        Link selected NPC history to this event
      </Button>
      {(draft.npcHistory ?? []).map((link) => {
        const npc = context.related?.npcs?.find(
          (item) => item._id === link.npcId,
        );
        const entry = npc?.history.find((item) => item.id === link.entryId);
        return (
          <Chip
            key={JSON.stringify([link.npcId, link.entryId])}
            label={
              npc && entry
                ? `${npc.name}: ${entry.title}`
                : "NPC history unavailable"
            }
            onDelete={() =>
              change({
                npcHistory: draft.npcHistory?.filter(
                  (item) =>
                    item.npcId !== link.npcId || item.entryId !== link.entryId,
                ),
              })
            }
          />
        );
      })}
    </Box>
  );
}

function ChronicleDateField({
  label,
  value,
  optional = false,
  onChange,
}: {
  label: string;
  value?: TLChronicleDate;
  optional?: boolean;
  onChange: (value: TLChronicleDate | undefined) => void;
}) {
  const [raw, setRaw] = useState(() => {
    if (!value) return "";
    const pad = (part: number) => String(part).padStart(2, "0");
    return (
      `${value.year}${value.month === undefined ? "" : `-${pad(value.month)}`}` +
      `${value.day === undefined ? "" : `-${pad(value.day)}`}` +
      `${value.hour === undefined ? "" : `T${pad(value.hour)}:${pad(value.minute ?? 0)}`}`
    );
  });
  let invalid = false;
  try {
    if (raw.trim() || !optional) parseChronicleDate(raw.trim());
  } catch {
    invalid = true;
  }
  return (
    <TextField
      label={label}
      required={!optional}
      value={raw}
      error={invalid}
      helperText="Year, YYYY-MM, YYYY-MM-DD or YYYY-MM-DDTHH:mm; negative years are supported."
      onChange={(input) => {
        const text = input.target.value;
        setRaw(text);
        try {
          onChange(
            optional && !text.trim()
              ? undefined
              : parseChronicleDate(text.trim()),
          );
        } catch {
          // Keep the invalid draft save-blocking while preserving the user's input.
          onChange({ year: Number.NaN });
        }
      }}
    />
  );
}
