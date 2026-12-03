import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { v7 as uuidv7 } from "uuid";
import type {
  AtlasBlock,
  AtlasEditorContext,
} from "../../../../definitions/Atlas";
import type {
  TLChronicleEdit,
  TLChronicleEvent,
} from "../../../../definitions/History";
import type {
  NPCHistoryEntry,
  TLNPC,
} from "../../../../definitions/TerraLogger";
import { EntityFieldEditor } from "../entityFields/EntityFieldEditor";
import { getEntityFieldSchema } from "../entityFields/entityFieldCatalog";

export function NPCCurrentLocationBlockEditor({
  context,
}: {
  context: AtlasEditorContext;
}) {
  if (context.sourceType !== "npc") return null;
  const schema = getEntityFieldSchema("npc", "currentLocation");
  if (!schema) return null;
  return (
    <EntityFieldEditor
      sourceType="npc"
      entity={context.entity as TLNPC}
      related={context.related}
      economy={context.economy}
      schema={schema}
      value={(context.entity as TLNPC).currentLocation}
      onChange={(value) =>
        context.onEntityFieldChange({ path: "currentLocation", value })
      }
      onRelatedUpdate={context.onRelatedUpdate}
    />
  );
}

type NPCHistoryEditorProps = {
  block: AtlasBlock;
  context: AtlasEditorContext;
};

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

function formatChronicleEventDate(event: TLChronicleEvent): string {
  const format = (date: typeof event.start) => {
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${date.year}${date.month === undefined ? "" : `-${pad(date.month)}`}${date.day === undefined ? "" : `-${pad(date.day)}`}`;
  };
  return `${format(event.start)}${event.end ? ` to ${format(event.end)}` : ""}`;
}

function historyCategories(
  history: readonly NPCHistoryEntry[],
  events: readonly TLChronicleEvent[],
): string[] {
  return Array.from(
    new Set([
      ...history.flatMap((entry) => (entry.category ? [entry.category] : [])),
      ...events.flatMap((event) => [event.type, ...event.tags]),
    ]),
  ).sort((left, right) => left.localeCompare(right));
}

function linkedHistoryEvents(
  events: readonly TLChronicleEvent[],
  npcId: string,
  entryId: string,
): TLChronicleEvent[] {
  return events.filter((event) =>
    event.npcHistory?.some(
      (link) => link.npcId === npcId && link.entryId === entryId,
    ),
  );
}

function promotedHistoryEvent(
  events: readonly TLChronicleEvent[],
  npcId: string,
  entryId: string,
): TLChronicleEvent | undefined {
  return events.find(
    (event) =>
      event.origin?.kind === "npc-history" &&
      event.origin.npcId === npcId &&
      event.origin.entryId === entryId,
  );
}

function createPromotedHistoryEvent(
  npc: TLNPC,
  entry: NPCHistoryEntry,
  events: readonly TLChronicleEvent[],
): TLChronicleEvent | undefined {
  const year = entry.year ?? Number.NaN;
  if (!Number.isSafeInteger(year)) return undefined;

  const now = new Date().toISOString();
  const id = uuidv7();
  return {
    id,
    _id: id,
    mapId: npc.mapId,
    type: "custom",
    name: entry.title.trim() || "NPC history event",
    start: { year },
    description: entry.description,
    tags: entry.category ? [entry.category] : [],
    order: Math.max(0, ...events.map((event) => event.order + 1)),
    references: [
      { type: "npc", role: "participant", target: { entityId: npc._id } },
    ],
    npcHistory: [{ npcId: npc._id, entryId: entry.id }],
    origin: { kind: "npc-history", npcId: npc._id, entryId: entry.id },
    createdAt: now,
    updatedAt: now,
  };
}

function returnEventToNPCOnly(event: TLChronicleEvent, npc: TLNPC) {
  const after = chronicleEditAfter(event);
  return {
    before: structuredClone(event),
    after: {
      ...after,
      npcHistory: (after.npcHistory ?? []).filter(
        (link) =>
          link.npcId !== npc._id || link.entryId !== event.origin?.entryId,
      ),
      origin: undefined,
    },
    removed: true,
  };
}

export function NPCHistoryBlockEditor({
  block: _block,
  context,
}: NPCHistoryEditorProps) {
  if (context.sourceType !== "npc") return null;
  const npc = context.entity as TLNPC;
  const history = npc.history ?? [];
  const allEvents = (context.related?.chronicleEvents ?? []).filter(
    (event) => event.mapId === npc.mapId,
  );
  const events = allEvents.filter(
    (event) => !event.deleted && !event.source?.deleted,
  );
  const categories = historyCategories(history, events);

  function setHistory(nextHistory: NPCHistoryEntry[]) {
    context.onEntityFieldChange({ path: "history", value: nextHistory });
  }

  function updateEntry(id: string, changes: Partial<NPCHistoryEntry>) {
    setHistory(
      history.map((entry) =>
        entry.id === id ? { ...entry, ...changes } : entry,
      ),
    );
  }

  function promote(entry: NPCHistoryEntry) {
    const event = createPromotedHistoryEvent(npc, entry, events);
    if (!event) return;
    context.onRelatedUpdate({
      action: "create",
      store: "chronicleEvents",
      value: event,
    });
  }

  function returnToHistory(event: TLChronicleEvent) {
    context.onRelatedUpdate({
      action: "update",
      store: "chronicleEvents",
      key: event._id,
      value: returnEventToNPCOnly(event, npc),
    });
  }

  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">
        These entries belong to this NPC. Promote an entry only when it should
        also appear in the shared Historical Events timeline.
      </Typography>
      {history.map((entry, index) => {
        const links = linkedHistoryEvents(events, npc._id, entry.id);
        const promoted = promotedHistoryEvent(links, npc._id, entry.id);
        return (
          <Box
            key={entry.id}
            className="atlas-entity-object-card"
            sx={{ display: "grid", gap: 2 }}
          >
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1}
              alignItems={{ sm: "center" }}
            >
              <Typography variant="subtitle2" sx={{ flex: 1 }}>
                History entry {index + 1}
              </Typography>
              <Button
                color="error"
                type="button"
                disabled={links.length > 0}
                onClick={() =>
                  setHistory(history.filter((item) => item.id !== entry.id))
                }
              >
                Remove
              </Button>
            </Stack>
            <Box
              sx={{
                display: "grid",
                gap: 2,
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
              }}
            >
              <TextField
                label="Year"
                type="number"
                value={entry.year ?? ""}
                onChange={(input) =>
                  updateEntry(entry.id, {
                    year: input.target.value.trim()
                      ? Number(input.target.value)
                      : undefined,
                  })
                }
              />
              <Autocomplete<string, false, false, true>
                freeSolo
                options={categories}
                openOnFocus={false}
                value={entry.category ?? null}
                onChange={(_event, value) =>
                  updateEntry(entry.id, {
                    category: value?.trim() || undefined,
                  })
                }
                onInputChange={(_event, value) =>
                  updateEntry(entry.id, { category: value.trim() || undefined })
                }
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Category"
                    placeholder="Type to search existing categories"
                  />
                )}
              />
            </Box>
            <TextField
              label="Title"
              value={entry.title}
              onChange={(input) =>
                updateEntry(entry.id, { title: input.target.value })
              }
            />
            <TextField
              multiline
              minRows={3}
              label="Details / description"
              value={entry.description}
              onChange={(input) =>
                updateEntry(entry.id, { description: input.target.value })
              }
            />
            {links.length > 0 ? (
              <Alert severity="info">
                This entry is linked to{" "}
                {links.length === 1
                  ? "a Historical Event"
                  : `${links.length} Historical Events`}
                .
                {promoted ? (
                  promoted.deleted ? (
                    <Typography component="span" sx={{ ml: 1 }}>
                      Return to NPC history only on Save
                    </Typography>
                  ) : (
                    <Button
                      size="small"
                      sx={{ ml: 1 }}
                      onClick={() => returnToHistory(promoted)}
                    >
                      Return to NPC history only
                    </Button>
                  )
                ) : null}
              </Alert>
            ) : (
              <Button
                type="button"
                variant="outlined"
                disabled={!Number.isSafeInteger(entry.year)}
                onClick={() => promote(entry)}
              >
                Promote to Historical Event
              </Button>
            )}
            {links.length > 0 ? (
              <Typography variant="caption">
                Remove the linked Historical Event before deleting this local
                history entry.
              </Typography>
            ) : null}
          </Box>
        );
      })}
      <Button
        variant="outlined"
        type="button"
        onClick={() =>
          setHistory([
            ...history,
            {
              id: uuidv7(),
              title: "New history entry",
              description: "",
              source: "authored",
              createdAt: new Date().toISOString(),
            },
          ])
        }
      >
        Add history entry
      </Button>
      {events
        .filter((event) =>
          event.references.some(
            (reference) =>
              reference.type === "npc" && reference.target.entityId === npc._id,
          ),
        )
        .filter((event) => !event.origin || event.origin.npcId !== npc._id)
        .map((event) => (
          <Box
            key={event._id}
            className="atlas-entity-object-card"
            sx={{ display: "grid", gap: 0.5 }}
          >
            <Typography variant="subtitle2">
              Historical Event: {event.name}
            </Typography>
            <Typography variant="body2">
              {formatChronicleEventDate(event)} · {event.type}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {event.description || "No details recorded."}
            </Typography>
          </Box>
        ))}
    </Stack>
  );
}
