import {
  AppBar,
  Alert,
  Box,
  Card,
  CardActions,
  CardContent,
  Chip,
  Button,
  Stack,
  Typography,
} from "@mui/material";
import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { v7 as uuidv7 } from "uuid";
import { chronicleEraPlacements } from "../../components/HistoryGenerator/eras/eraEvents";
import { VirtualizedCardGrid } from "../../components/Virtualized";
import { useActive, useDB } from "../../db/DataContext";
import type { TLChronicleEvent, TLMapEra } from "../../definitions/History";
import type { MapInf } from "../../definitions/TerraLogger";
import "./HistoricalEventsPage.css";

function formatDate(date: TLChronicleEvent["start"]): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    `${date.year}${date.month === undefined ? "" : `-${pad(date.month)}`}` +
    `${date.day === undefined ? "" : `-${pad(date.day)}`}` +
    `${date.hour === undefined ? "" : `T${pad(date.hour)}:${pad(date.minute ?? 0)}`}`
  );
}

export function HistoricalEventsPanel({ map }: { map: MapInf }) {
  const navigate = useNavigate();
  const { activeMapId, isActiveLoaded, add } = useDB();
  const stored = useActive<TLChronicleEvent>("chronicleEvents");
  const eras = useActive<TLMapEra>("eras");
  const [query, setQuery] = useState("");
  const [type, setType] = useState<TLChronicleEvent["type"] | "">("");
  const search = useDeferredValue(query.trim().toLocaleLowerCase());
  const events = useMemo(
    () =>
      stored
        .filter(
          (event) =>
            event.mapId === map.mapId &&
            !event.deleted &&
            !event.source?.deleted,
        )
        .sort(
          (left, right) =>
            left.start.year - right.start.year ||
            left.order - right.order ||
            left.name.localeCompare(right.name) ||
            left._id.localeCompare(right._id),
        ),
    [stored, map.mapId],
  );
  const types = useMemo(
    () => [...new Set(events.map((event) => event.type))].sort(),
    [events],
  );
  const filtered = useMemo(
    () =>
      events.filter((event) => {
        if (type && event.type !== type) return false;
        return [
          event.name,
          event.description,
          event.dateText ?? "",
          event.type,
          ...event.tags,
        ]
          .join(" ")
          .toLocaleLowerCase()
          .includes(search);
      }),
    [events, search, type],
  );
  const currentYear = useMemo(
    () =>
      eras.find((era) => era.mapId === map.mapId && era.status === "current")
        ?.timelineEndYear ??
      Math.max(
        ...eras
          .filter((era) => era.mapId === map.mapId)
          .map((era) => era.timelineEndYear),
        0,
      ),
    [eras, map.mapId],
  );
  const erasById = useMemo(
    () =>
      new Map(
        eras
          .filter((era) => era.mapId === map.mapId)
          .map((era) => [era._id, era]),
      ),
    [eras, map.mapId],
  );
  const filterKey = JSON.stringify([activeMapId, type, search]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (type && !types.includes(type)) setType("");
  }, [type, types]);
  useEffect(() => {
    if (!activeMapId) return;
    setQuery("");
    setType("");
  }, [activeMapId]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset the shared virtualizer when filters change
  useLayoutEffect(() => {
    document.querySelector(".Content")?.scrollTo({ top: 0, behavior: "auto" });
  }, [filterKey]);

  async function createEvent() {
    if (creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const currentEra = eras.find(
        (era) => era.mapId === map.mapId && era.status === "current",
      );
      const now = new Date().toISOString();
      const id = uuidv7();
      await add("chronicleEvents", {
        id,
        _id: id,
        mapId: map.mapId,
        type: "custom",
        name: "Untitled historical event",
        start: { year: currentEra?.timelineEndYear ?? 0 },
        description: "",
        tags: [],
        order: events.length,
        references: [],
        createdAt: now,
        updatedAt: now,
      } satisfies TLChronicleEvent);
      navigate(`/view_historical_event/${id}`);
    } catch (cause) {
      setCreateError(
        cause instanceof Error
          ? cause.message
          : "Failed to create the Historical Event.",
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="HistoricalEventsPage">
        <AppBar position="sticky" color="default">
          <div className="historical-events-filter-container">
            <div className="historical-events-filter-row">
              <input
                className="historical-events-search-input"
                aria-label="Search Historical Events"
                placeholder="Search Historical Events..."
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <Button
                variant="contained"
                disabled={creating}
                onClick={() => void createEvent()}
              >
                {creating ? "Creating..." : "Add Historical Event"}
              </Button>
            </div>
            <div className="historical-events-type-chips">
              {types.map((value) => (
                <Chip
                  key={value}
                  clickable
                  className={type === value ? "selected" : ""}
                  label={`${value} (${events.filter((event) => event.type === value).length})`}
                  onClick={() =>
                    setType((current) => (current === value ? "" : value))
                  }
                />
              ))}
            </div>
          </div>
        </AppBar>
        {createError ? <Alert severity="error">{createError}</Alert> : null}
        {!isActiveLoaded("chronicleEvents") || !isActiveLoaded("eras") ? (
          <Typography>Loading historical events...</Typography>
        ) : !filtered.length ? (
          <Alert severity="info">
            No Historical Events match the selected filters.
          </Alert>
        ) : (
          <VirtualizedCardGrid
            key={filterKey}
            items={filtered}
            getKey={(event) => event._id}
            renderItem={(event) => {
              const placements = chronicleEraPlacements(
                event,
                [...erasById.values()],
                currentYear,
              );
              return (
                <Card
                  sx={{
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <CardContent sx={{ flexGrow: 1 }}>
                    <Stack
                      direction="row"
                      spacing={1}
                      useFlexGap
                      flexWrap="wrap"
                      sx={{ mb: 1 }}
                    >
                      <Chip size="small" label={event.type} />
                      <Chip
                        size="small"
                        label={`${formatDate(event.start)}${event.end ? ` – ${formatDate(event.end)}` : " – ongoing"}`}
                      />
                      {event.source ? (
                        <Chip
                          size="small"
                          variant="outlined"
                          label="Imported Chronicle"
                        />
                      ) : (
                        <Chip
                          size="small"
                          variant="outlined"
                          label="Authored"
                        />
                      )}
                    </Stack>
                    <Typography variant="h6" component="h2">
                      <Link to={`/view_historical_event/${event._id}`}>
                        {event.name}
                      </Link>
                    </Typography>
                    {event.tags.length ? (
                      <Box
                        sx={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 0.5,
                          mt: 1,
                        }}
                      >
                        {event.tags.map((tag) => (
                          <Chip key={tag} size="small" label={tag} />
                        ))}
                      </Box>
                    ) : null}
                  </CardContent>
                  <CardActions sx={{ flexWrap: "wrap" }}>
                    {placements.map((placement) => {
                      const era = erasById.get(placement.eraId);
                      return era ? (
                        <Chip
                          key={placement.eraId}
                          component={Link}
                          to={`/view_era/${era._id}#era-event-${event._id}`}
                          clickable
                          size="small"
                          label={`${era.name}: years ${placement.startYear}–${placement.endYear}`}
                        />
                      ) : null;
                    })}
                    {!placements.length ? (
                      <Typography variant="caption">
                        Outside available Era coverage.
                      </Typography>
                    ) : null}
                  </CardActions>
                </Card>
              );
            }}
          />
        )}
    </div>
  );
}

export default function HistoricalEvents() {
  return <Navigate to="/eras?tab=events" replace />;
}
