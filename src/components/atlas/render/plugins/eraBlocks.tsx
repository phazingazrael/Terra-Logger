import { Box, Chip, Link, Paper, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import type { TLCity, TLNPC } from "../../../../definitions/TerraLogger";
import type { AtlasBlockPlugin } from "../../../../definitions/Atlas";
import {
  developmentalPlacementSubject,
  developmentalPlacementsForEntity,
  historicalYearLabel,
} from "../../../HistoryGenerator/eras/mapEras";
import type {
  TLChronicleEvent,
  TLDevelopmentalEra,
  TLMapEra,
} from "../../../../definitions/History";
import { eraTimelineEvents } from "../../../HistoryGenerator/eras/eraEvents";

export const eraBlockPlugins: Record<string, AtlasBlockPlugin> = {
  developmentalEraHeader: {
    type: "developmentalEraHeader",
    label: "Developmental Era",
    Render: ({ context }) => {
      if (context.sourceType !== "developmentalEra") return null;
      const era = context.entity as TLDevelopmentalEra;
      return (
        <div className="header">
          <div className="info">
            <Typography variant="h1">{era.name}</Typography>
            <Chip
              size="small"
              label={
                era.active && era.placements.length
                  ? "Active developmental era"
                  : "Inactive developmental era"
              }
            />
            <Typography color="text.secondary">
              Development threshold: {era.level}
            </Typography>
          </div>
        </div>
      );
    },
  },
  developmentalEraPlacements: {
    type: "developmentalEraPlacements",
    label: "Development & Dates",
    Render: ({ context }) => {
      if (context.sourceType !== "developmentalEra") return null;
      const era = context.entity as TLDevelopmentalEra;
      const historical = context.related?.eras ?? [];
      const inheritedCities = new Map<string, TLCity[]>();
      for (const city of context.related?.cities ?? []) {
        for (const placement of developmentalPlacementsForEntity(
          era,
          city,
          "city",
        )) {
          if (placement.subject?.type !== "country") continue;
          const members = inheritedCities.get(placement.id) ?? [];
          members.push(city);
          inheritedCities.set(placement.id, members);
        }
      }
      return (
        <Box sx={{ display: "grid", gap: 2 }}>
          <Typography>
            Development threshold: {era.level} ·{" "}
            {era.active && era.placements.length ? "Active" : "Inactive"}
          </Typography>
          {era.placements.length ? (
            era.placements.map((placement) => (
              <Paper key={placement.id} variant="outlined" sx={{ p: 2 }}>
                <Typography variant="subtitle2">
                  {developmentalPlacementSubject(
                    placement,
                    context.related?.cities,
                    context.related?.countries,
                  )}
                </Typography>
                <Chip
                  size="small"
                  label={placement.estimated ? "Estimated" : "Manually dated"}
                />
                <Typography sx={{ mt: 1 }}>
                  {historicalYearLabel(placement.startYear, historical)} –{" "}
                  {historicalYearLabel(placement.endYear, historical)}
                </Typography>
                {placement.subject?.type === "country" ? (
                  <details>
                    <summary>Cities inheriting this period</summary>
                    <Box
                      sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}
                    >
                      {(inheritedCities.get(placement.id) ?? []).map((city) => (
                        <Link
                          key={city._id}
                          component={RouterLink}
                          to={`/view_city/${city._id}`}
                        >
                          {city.name}
                        </Link>
                      ))}
                    </Box>
                  </details>
                ) : null}
              </Paper>
            ))
          ) : (
            <Typography color="text.secondary">No dated placements.</Typography>
          )}
          <Typography variant="caption" color="text.secondary">
            Cell development is independent of these dates.
          </Typography>
        </Box>
      );
    },
  },
  eraHeader: {
    type: "eraHeader",
    label: "Era",
    Render: ({ context }) => {
      if (context.sourceType !== "era") return null;
      const era = context.entity as TLMapEra;
      return (
        <div className="header">
          <div className="info">
            <Typography variant="h1">{era.name}</Typography>
            <Typography color="text.secondary">{era.shortName}</Typography>
            <Chip
              size="small"
              label={era.status === "current" ? "Current era" : "Previous era"}
            />
          </div>
        </div>
      );
    },
  },
  eraTimeline: {
    type: "eraTimeline",
    label: "Notable Events",
    Render: ({ context }) =>
      context.sourceType === "era" ? (
        <EraTimeline
          era={context.entity as TLMapEra}
          npcs={context.related?.npcs ?? []}
          events={context.related?.chronicleEvents ?? []}
          currentYear={
            context.related?.eras?.find((era) => era.status === "current")
              ?.timelineEndYear ?? (context.entity as TLMapEra).timelineEndYear
          }
        />
      ) : null,
  },
  eraContext: {
    type: "eraContext",
    label: "Historical Context",
    Render: ({ context }) => {
      if (context.sourceType !== "era") return null;
      const era = context.entity as TLMapEra;
      const eras = [...(context.related?.eras ?? [])]
        .filter((item) => item.mapId === era.mapId)
        .sort(
          (left, right) => left.timelineStartYear - right.timelineStartYear,
        );
      const index = eras.findIndex((item) => item._id === era._id);
      const previous = eras[index - 1];
      const following = eras[index + 1];
      const currentYear =
        eras.find((item) => item.status === "current")?.timelineEndYear ??
        era.timelineEndYear;
      const eventCount = (context.related?.chronicleEvents ?? []).filter(
        (event) => {
          if (
            event.mapId !== era.mapId ||
            event.deleted ||
            event.source?.deleted
          )
            return false;
          const end = event.end?.year ?? currentYear;
          return (
            event.start.year <= era.timelineEndYear &&
            end >= era.timelineStartYear
          );
        },
      ).length;
      return (
        <Box className="atlas-details-list" sx={{ display: "grid", gap: 2 }}>
          <Box className="detail-container">
            <Typography component="span" className="detail-label">
              Chronology position
            </Typography>
            <Typography component="span" className="detail-value">
              {index + 1} of {eras.length} historical eras
            </Typography>
          </Box>
          <Box className="detail-container">
            <Typography component="span" className="detail-label">
              Absolute chronology
            </Typography>
            <Typography component="span" className="detail-value">
              {era.timelineStartYear}–{era.timelineEndYear}
            </Typography>
          </Box>
          <Box className="detail-container">
            <Typography component="span" className="detail-label">
              Historical Event coverage
            </Typography>
            <Typography component="span" className="detail-value">
              {eventCount} linked event{eventCount === 1 ? "" : "s"}
            </Typography>
          </Box>
          {previous ? (
            <Box className="detail-container">
              <Typography component="span" className="detail-label">
                Previous era
              </Typography>
              <Link component={RouterLink} to={`/view_era/${previous._id}`}>
                {previous.name}
              </Link>
            </Box>
          ) : null}
          {following ? (
            <Box className="detail-container">
              <Typography component="span" className="detail-label">
                Following era
              </Typography>
              <Link component={RouterLink} to={`/view_era/${following._id}`}>
                {following.name}
              </Link>
            </Box>
          ) : null}
        </Box>
      );
    },
  },
  eraChronology: {
    type: "eraChronology",
    label: "Chronology",
    Render: ({ context }) => {
      if (context.sourceType !== "era") return null;
      const era = context.entity as TLMapEra;
      const rows = [
        {
          label: "Era years",
          value: `${era.firstYear}–${era.finalYear} ${era.shortName}`,
        },
        {
          label: era.status === "current" ? "Years in current era" : "Duration",
          value: `${era.length} years`,
        },
      ];
      return (
        <Box className="atlas-details-list" sx={{ display: "grid", gap: 2 }}>
          {rows.map((row) => (
            <Box key={row.label} className="detail-container">
              <Typography component="span" className="detail-label">
                {row.label}
              </Typography>
              <Typography component="span" className="detail-value">
                {row.value}
              </Typography>
            </Box>
          ))}
        </Box>
      );
    },
  },
};

function EraTimeline({
  era,
  npcs,
  events: shared,
  currentYear,
}: {
  era: TLMapEra;
  npcs: readonly TLNPC[];
  events: readonly TLChronicleEvent[];
  currentYear: number;
}) {
  const events = eraTimelineEvents(era, shared, currentYear);
  const sharedById = new Map(
    shared
      .filter((event) => event.mapId === era.mapId)
      .map((event) => [event._id, event]),
  );
  if (!events.length)
    return (
      <Typography color="text.secondary">
        No notable events recorded.
      </Typography>
    );

  const groups = new Map<string, typeof events>();
  for (const event of events) {
    const range =
      event.endYear !== undefined && event.endYear !== event.year
        ? `${event.year}–${event.endYear}`
        : String(event.year);
    const group = groups.get(range) ?? [];
    group.push(event);
    groups.set(range, group);
  }

  return (
    <Box sx={{ display: "grid", gap: 1 }}>
      {[...groups].map(([range, group], index) => (
        <Paper
          key={range}
          variant="outlined"
          component="details"
          open={index === 0}
          sx={{
            overflow: "hidden",
            "& > summary": {
              cursor: "pointer",
              px: 1.5,
              py: 1,
              bgcolor: "action.hover",
            },
          }}
        >
          <summary>
            <Typography component="span" variant="subtitle2">
              Year {range} {era.shortName} · {group.length} event
              {group.length === 1 ? "" : "s"}
            </Typography>
          </summary>
          <Box
            component="ul"
            sx={{ listStyle: "none", m: 0, p: 0, display: "grid" }}
          >
            {group.map((event) => {
              const source = sharedById.get(event.id);
              return (
                <Box
                  component="li"
                  key={event.id}
                  id={`era-event-${event.id}`}
                  sx={{
                    px: 1.5,
                    py: 1,
                    display: "grid",
                    gap: 0.5,
                    borderTop: 1,
                    borderColor: "divider",
                  }}
                >
                  <Box
                    sx={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: 1,
                    }}
                  >
                    {source ? (
                      <Link
                        component={RouterLink}
                        to={`/view_historical_event/${encodeURIComponent(event.id)}`}
                      >
                        {event.name}
                      </Link>
                    ) : (
                      <Typography component="span" fontWeight={600}>
                        {event.name}
                      </Typography>
                    )}
                    {event.kind ? (
                      <Chip size="small" label={event.kind} />
                    ) : null}
                    {event.dateText ? (
                      <Typography variant="caption">
                        {event.dateText}
                      </Typography>
                    ) : null}
                  </Box>
                  {event.description ? (
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {event.description}
                    </Typography>
                  ) : null}
                  {(event.npcHistory ?? []).map((link) => {
                    const npc = npcs.find((item) => item._id === link.npcId);
                    const entry = npc?.history.find(
                      (item) => item.id === link.entryId,
                    );
                    return npc ? (
                      <Link
                        key={`${link.npcId}:${link.entryId}`}
                        component={RouterLink}
                        to={`/view_npc/${npc._id}`}
                        variant="caption"
                      >
                        {npc.name}:{" "}
                        {entry?.title ?? "Source history unavailable"}
                      </Link>
                    ) : null;
                  })}
                </Box>
              );
            })}
          </Box>
        </Paper>
      ))}
    </Box>
  );
}
