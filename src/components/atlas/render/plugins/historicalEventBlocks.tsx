import { Box, Chip, Link, Paper, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import type {
  AtlasBlockPlugin,
  AtlasRelatedEntities,
} from "../../../../definitions/Atlas";
import type {
  TLChronicleDate,
  TLChronicleEntityReference,
  TLChronicleEvent,
} from "../../../../definitions/History";

function formatDate(date: TLChronicleDate): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.year}${date.month === undefined ? "" : `-${pad(date.month)}`}${date.day === undefined ? "" : `-${pad(date.day)}`}${date.hour === undefined ? "" : `T${pad(date.hour)}:${pad(date.minute ?? 0)}`}`;
}

function referenceTarget(
  reference: TLChronicleEntityReference,
  related: AtlasRelatedEntities,
) {
  const collections = [
    ["city", related.cities],
    ["country", related.countries],
    ["culture", related.cultures],
    ["religion", related.religions],
    ["npc", related.npcs],
    ["note", related.notes],
    ["poi", related.pointsOfInterest],
    ["military", related.military],
  ] as const;
  return collections
    .find(
      ([type, records]) =>
        type === reference.type &&
        records?.some((record) => record._id === reference.target.entityId),
    )?.[1]
    ?.find((record) => record._id === reference.target.entityId);
}

export const historicalEventBlockPlugins: Record<string, AtlasBlockPlugin> = {
  historicalEventHeader: {
    type: "historicalEventHeader",
    label: "Historical Event",
    Render: ({ context }) => {
      if (context.sourceType !== "historicalEvent") return null;
      const event = context.entity as TLChronicleEvent;
      return (
        <div className="header">
          <div className="info">
            <Typography variant="h1">{event.name}</Typography>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                gap: 1,
                mt: 1,
                textTransform: "capitalize",
              }}
            >
              <Chip size="small" label={event.type} />
              <Chip
                size="small"
                label={`${formatDate(event.start)}${event.end ? ` – ${formatDate(event.end)}` : " – ongoing"}`}
              />
            </Box>
          </div>
        </div>
      );
    },
  },
  historicalEventChronology: {
    type: "historicalEventChronology",
    label: "Chronology",
    Render: ({ context }) => {
      if (context.sourceType !== "historicalEvent") return null;
      const event = context.entity as TLChronicleEvent;
      return (
        <Box className="atlas-details-list" sx={{ display: "grid", gap: 2 }}>
          <Detail label="Start" value={formatDate(event.start)} />
          <Detail
            label="End"
            value={event.end ? formatDate(event.end) : "Ongoing"}
          />
          {event.dateText ? (
            <Detail label="Date text" value={event.dateText} />
          ) : null}
          {event.act ? <Detail label="Action" value={event.act} /> : null}
        </Box>
      );
    },
  },
  historicalEventReferences: {
    type: "historicalEventReferences",
    label: "Participants & Impact",
    Render: ({ context }) => {
      if (context.sourceType !== "historicalEvent") return null;
      const event = context.entity as TLChronicleEvent;
      if (!event.references.length)
        return (
          <Typography color="text.secondary">
            No linked participants, locations, or affected entities.
          </Typography>
        );
      return (
        <Box sx={{ display: "grid", gap: 1, textTransform: "capitalize" }}>
          {event.references.map((reference, index) => {
            const target = referenceTarget(reference, context.related ?? {});
            const source = reference.target.source;
            const label =
              target?.name ??
              (source
                ? `${reference.type} source #${source.id}${source.state === undefined ? "" : ` / state #${source.state}`}`
                : `Unavailable ${reference.type}`);
            return (
              <Paper
                key={`${reference.role}:${reference.type}:${reference.target.entityId ?? source?.id ?? index}`}
                variant="outlined"
                sx={{ p: 1.25 }}
              >
                <Typography variant="body2">
                  <strong>{reference.role}</strong> · {reference.type}:{" "}
                  {target ? (
                    <Link
                      component={RouterLink}
                      to={`/view_${reference.type}/${encodeURIComponent(target._id)}`}
                    >
                      {label}
                    </Link>
                  ) : (
                    label
                  )}
                </Typography>
              </Paper>
            );
          })}
        </Box>
      );
    },
  },
  historicalEventSource: {
    type: "historicalEventSource",
    label: "Source Details",
    Render: ({ context }) => {
      if (context.sourceType !== "historicalEvent") return null;
      const event = context.entity as TLChronicleEvent;
      return (
        <Box sx={{ display: "grid", gap: 1 }}>
          <Typography>
            {event.source
              ? `Chronicle event #${event.source.eventId}`
              : "Authored Terra-Logger event"}
          </Typography>
          {event.parentId ? (
            <Typography>Parent event identity: {event.parentId}</Typography>
          ) : null}
          {event.battle ? (
            <Typography>
              Battle result: {event.battle.winner ?? "undetermined"}
            </Typography>
          ) : null}
          {event.source?.present === false ? (
            <Typography color="warning.main">
              No longer present in the imported Chronicle.
            </Typography>
          ) : null}
          {event.source?.conflicts?.length ? (
            <Typography color="warning.main">
              Reimport conflicts: {event.source.conflicts.join(", ")}
            </Typography>
          ) : null}
        </Box>
      );
    },
  },
};

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <Box className="detail-container">
      <Typography component="span" className="detail-label">
        {label}
      </Typography>
      <Typography component="span" className="detail-value">
        {value}
      </Typography>
    </Box>
  );
}
