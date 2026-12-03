import { useMemo } from "react";
import { Link as RouterLink } from "react-router-dom";
import { npcEraEventLinks } from "../../HistoryGenerator/eras/eraEvents";
import { useActive } from "../../../db/DataContext";
import type { TLChronicleEvent, TLMapEra } from "../../../definitions/History";
import { resolveHistoryEra } from "../../HistoryGenerator/eras/model";
import { Box, Chip, Link, Paper, Stack, Typography } from "@mui/material";
import type { NPCHistoryEntry } from "../../../definitions/TerraLogger";
import { toFormalCase } from "../relationships/registry";

type NPCHistoryTimelineProps = {
  npcId: string;
  entries: readonly NPCHistoryEntry[];
  embedded?: boolean;
};

function orderHistoryEntries(
  entries: readonly NPCHistoryEntry[],
): NPCHistoryEntry[] {
  return [...entries].sort((left, right) => {
    const yearDelta =
      (left.year ?? Number.MAX_SAFE_INTEGER) -
      (right.year ?? Number.MAX_SAFE_INTEGER);
    if (yearDelta !== 0) return yearDelta;
    return left.createdAt.localeCompare(right.createdAt);
  });
}

function formatHistoryEntryYear(
  entry: NPCHistoryEntry,
  eras: readonly TLMapEra[],
): string {
  if (entry.year === undefined) return "Year: Unknown";
  const era = eras.length ? resolveHistoryEra(entry.year, eras) : entry.era;
  return era ? `Year: ${era.year} ${era.shortName}` : `Year: ${entry.year}`;
}

type NPCHistoryEntryCardProps = {
  entry: NPCHistoryEntry;
  eras: readonly TLMapEra[];
  eventLinks: ReturnType<typeof npcEraEventLinks>;
};

function NPCHistoryEntryCard({
  entry,
  eras,
  eventLinks,
}: NPCHistoryEntryCardProps) {
  const links = eventLinks.get(entry.id) ?? [];

  return (
    <Paper key={entry.id} variant="outlined" sx={{ p: 1.25, minWidth: 0 }}>
      <Stack
        direction="row"
        spacing={0.75}
        alignItems="center"
        flexWrap="wrap"
        useFlexGap
        sx={{ mb: 0.75 }}
      >
        <Chip
          size="small"
          color="primary"
          label={formatHistoryEntryYear(entry, eras)}
        />
        {entry.category ? (
          <Chip size="small" label={toFormalCase(entry.category)} />
        ) : null}
        {entry.source === "authored" ? (
          <Chip size="small" variant="outlined" label="Authored" />
        ) : null}
      </Stack>
      <Typography
        variant="subtitle1"
        fontWeight={700}
        sx={{ overflowWrap: "anywhere" }}
      >
        {entry.title}
      </Typography>
      <Typography
        variant="body2"
        sx={{ mt: 0.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
      >
        {entry.description}
      </Typography>
      {links.map((link) => (
        <Link
          key={`${link.eraId}:${link.eventId}`}
          component={RouterLink}
          to={`/view_era/${encodeURIComponent(link.eraId)}#era-event-${encodeURIComponent(link.eventId)}`}
          sx={{ display: "block", mt: 1 }}
        >
          Related Era event: {link.name}
        </Link>
      ))}
    </Paper>
  );
}

function NPCHistoryTimelineContent({
  entries,
  eras,
  eventLinks,
}: {
  entries: readonly NPCHistoryEntry[];
  eras: readonly TLMapEra[];
  eventLinks: ReturnType<typeof npcEraEventLinks>;
}) {
  return (
    <Stack spacing={1.25} sx={{ minWidth: 0 }}>
      {entries.map((entry) => (
        <NPCHistoryEntryCard
          key={entry.id}
          entry={entry}
          eras={eras}
          eventLinks={eventLinks}
        />
      ))}
    </Stack>
  );
}

export function NPCHistoryTimeline({
  npcId,
  entries,
  embedded = false,
}: NPCHistoryTimelineProps) {
  const eras = useActive<TLMapEra>("eras");
  const chronicleEvents = useActive<TLChronicleEvent>("chronicleEvents");
  const eventLinks = useMemo(
    () => npcEraEventLinks(eras, npcId, chronicleEvents),
    [eras, npcId, chronicleEvents],
  );
  const orderedEntries = orderHistoryEntries(entries);

  if (!orderedEntries.length) return null;

  const content = (
    <NPCHistoryTimelineContent
      entries={orderedEntries}
      eras={eras}
      eventLinks={eventLinks}
    />
  );

  if (embedded) return content;
  return (
    <Box sx={{ mt: 3, minWidth: 0 }}>
      <Typography variant="h5" gutterBottom>
        History
      </Typography>
      {content}
    </Box>
  );
}
