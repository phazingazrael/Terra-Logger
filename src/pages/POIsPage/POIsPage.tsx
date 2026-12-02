import {
  AppBar,
  Alert,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Container,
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
import { Link, useNavigate } from "react-router-dom";
import { v7 as uuidv7 } from "uuid";
import { useActive, useDB } from "../../db/DataContext";
import { VirtualizedCardGrid } from "../../components/Virtualized";
import { MapIcon } from "../../components/icons/MapIcon";
import BookLoader from "../../components/Util/bookLoader";
import "../../components/Cards/cards.css";
import "./POIsPage.css";
import { getAtlasEntityTags } from "../../components/Tags/Tags";
import type { TLPointOfInterest } from "../../definitions/TerraLogger";

function POIsPage() {
  const { activeMapId, add, isActiveLoaded } = useDB();
  const stored = useActive<TLPointOfInterest>("pointsOfInterest");
  const records = useMemo(
    () =>
      stored.map((entry) => ({
        ...entry,
        tags: getAtlasEntityTags("poi", entry.marker?.type, entry.tags),
      })),
    [stored],
  );
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const search = useDeferredValue(query.trim().toLocaleLowerCase());
  const categories = useMemo(
    () =>
      [
        ...new Set(
          records
            .map((entry) => entry.marker?.type)
            .filter((value): value is string => Boolean(value)),
        ),
      ].sort(),
    [records],
  );
  const filtered = useMemo(
    () =>
      records
        .filter((entry) => {
          if (category && entry.marker?.type !== category) return false;
          return [
            entry.name,
            ...entry.aliases,
            entry.marker?.type ?? "",
            ...entry.tags.map((tag) => tag.Name),
          ]
            .join(" ")
            .toLocaleLowerCase()
            .includes(search);
        })
        .sort(
          (a, b) => a.name.localeCompare(b.name) || a._id.localeCompare(b._id),
        ),
    [records, search, category],
  );
  const filterKey = JSON.stringify([activeMapId, category, search]);
  useEffect(() => {
    if (activeMapId) {
      setQuery("");
      setCategory("");
      setError(null);
    }
  }, [activeMapId]);
  useEffect(() => {
    if (category && !categories.includes(category)) setCategory("");
  }, [category, categories]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset the shared virtualizer when filters change
  useLayoutEffect(() => {
    document.querySelector(".Content")?.scrollTo({ top: 0, behavior: "auto" });
  }, [filterKey]);

  async function createPOI() {
    if (!activeMapId || creating) return;
    setCreating(true);
    setError(null);
    try {
      const now = new Date().toISOString();
      const record: TLPointOfInterest = {
        _id: uuidv7(),
        mapId: activeMapId,
        name: "New Point of Interest",
        aliases: [],
        description: "",
        tags: getAtlasEntityTags("poi"),
        createdAt: now,
        updatedAt: now,
      };
      await add("pointsOfInterest", record);
      navigate(`/view_poi/${record._id}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not create the Point of Interest.",
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <Container>
      <div className="contentSubBody POIsPage">
        {error ? <Alert severity="error">{error}</Alert> : null}
        <AppBar position="sticky" color="default">
          <div className="poi-filter-container">
            <div className="poi-filter-row">
              <input
                className="poi-search-input"
                aria-label="Search Points of Interest"
                placeholder="Search Points of Interest..."
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <Button
                variant="contained"
                color="error"
                onClick={() => {
                  setQuery("");
                  setCategory("");
                }}
              >
                Reset Filters
              </Button>
              <Button
                variant="contained"
                disabled={!activeMapId || creating}
                onClick={createPOI}
              >
                Add PoI
              </Button>
            </div>
            <div className="poi-type-chips">
              {categories.map((value) => (
                <Chip
                  key={value}
                  clickable
                  className={category === value ? "selected" : ""}
                  label={`${value.replace(/-/g, " ")} (${records.filter((entry) => entry.marker?.type === value).length})`}
                  onClick={() =>
                    setCategory((current) => (current === value ? "" : value))
                  }
                />
              ))}
            </div>
          </div>
        </AppBar>
        {!activeMapId ? (
          <Alert severity="info">
            Select a map to view its Points of Interest.
          </Alert>
        ) : !isActiveLoaded("pointsOfInterest") ? (
          <BookLoader />
        ) : !filtered.length ? (
          <Typography>
            No Points of Interest match the selected filters.
          </Typography>
        ) : (
          <VirtualizedCardGrid
            key={filterKey}
            items={filtered}
            getKey={(entry) => entry._id}
            renderItem={(entry) => (
              <Card
                sx={{
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  transition: "transform 0.2s ease, box-shadow 0.2s ease",
                  "&:hover": { transform: "translateY(-4px)", boxShadow: 6 },
                }}
              >
                <CardContent sx={{ flexGrow: 1 }}>
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    sx={{ mb: 2 }}
                  >
                    {entry.icon ? (
                      <MapIcon icon={entry.icon} label={entry.name} size={32} />
                    ) : null}
                    <Typography variant="h6" component="h2">
                      {entry.name}
                    </Typography>
                  </Stack>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                    {entry.source?.present === false ? (
                      <Chip
                        label="Not in latest import"
                        size="small"
                        color="warning"
                      />
                    ) : null}
                    {entry.tags.slice(0, 3).map((tag) => (
                      <Chip key={tag._id} label={tag.Name} size="small" />
                    ))}
                    {entry.tags.length > 3 ? (
                      <Chip
                        label={`+${entry.tags.length - 3} tags`}
                        size="small"
                      />
                    ) : null}
                  </Box>
                  {entry.location?.cell !== undefined ? (
                    <Typography variant="body2" sx={{ mt: 1 }}>
                      Cell: {entry.location.cell}
                    </Typography>
                  ) : null}
                </CardContent>
                <CardActions className="tile-info">
                  <Button
                    className="tile-button"
                    component={Link}
                    to={`/view_poi/${entry._id}`}
                    variant="contained"
                    color="secondary"
                  >
                    View
                  </Button>
                </CardActions>
              </Card>
            )}
          />
        )}
      </div>
    </Container>
  );
}

export default POIsPage;
