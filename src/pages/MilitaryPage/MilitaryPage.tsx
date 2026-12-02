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
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { v7 as uuidv7 } from "uuid";
import { useActive, useDB } from "../../db/DataContext";
import { VirtualizedCardGrid } from "../../components/Virtualized";
import { MapIcon } from "../../components/icons/MapIcon";
import BookLoader from "../../components/Util/bookLoader";
import "../../components/Cards/cards.css";
import "./MilitaryPage.css";
import { getAtlasEntityTags } from "../../components/Tags/Tags";
import type {
  TLCountry,
  TLMilitaryEntity,
} from "../../definitions/TerraLogger";

function MilitaryPage() {
  const { activeMapId, add, isActiveLoaded } = useDB();
  const stored = useActive<TLMilitaryEntity>("military");
  const records = useMemo(
    () =>
      stored.map((entry) => ({
        ...entry,
        tags: getAtlasEntityTags("military", entry.kind, entry.tags),
      })),
    [stored],
  );
  const countries = useActive<TLCountry>("countries");
  const countryById = useMemo(
    () => new Map(countries.map((country) => [country._id, country])),
    [countries],
  );
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const countryId = searchParams.get("country") ?? "";
  const countriesLoaded = isActiveLoaded("countries");
  const invalidCountry =
    countriesLoaded && Boolean(countryId) && !countryById.has(countryId);
  function selectCountry(value: string) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set("country", value);
      else next.delete("country");
      return next;
    });
  }
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const search = useDeferredValue(query.trim().toLocaleLowerCase());
  const filtered = useMemo(
    () =>
      records
        .filter((entry) => {
          if (kind && (entry.kind ?? "unknown") !== kind) return false;
          if (countryId && entry.countryId !== countryId) return false;
          const country = entry.countryId
            ? countryById.get(entry.countryId)
            : undefined;
          return [
            entry.name,
            ...entry.aliases,
            country?.nameFull ?? country?.name ?? "",
            ...entry.tags.map((tag) => tag.Name),
          ]
            .join(" ")
            .toLocaleLowerCase()
            .includes(search);
        })
        .sort(
          (a, b) => a.name.localeCompare(b.name) || a._id.localeCompare(b._id),
        ),
    [records, search, kind, countryId, countryById],
  );
  const filterKey = JSON.stringify([activeMapId, kind, countryId, search]);
  useEffect(() => {
    if (
      kind &&
      !records.some(
        (entry) =>
          (!countryId || entry.countryId === countryId) &&
          (entry.kind ?? "unknown") === kind,
      )
    )
      setKind("");
  }, [records, countryId, kind]);
  useEffect(() => {
    if (activeMapId) {
      setQuery("");
      setKind("");
      setError(null);
    }
  }, [activeMapId]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset the shared virtualizer when filters change
  useLayoutEffect(() => {
    document.querySelector(".Content")?.scrollTo({ top: 0, behavior: "auto" });
  }, [filterKey]);

  async function createFormation() {
    if (!activeMapId || creating || !countriesLoaded || invalidCountry) return;
    setCreating(true);
    setError(null);
    try {
      const now = new Date().toISOString();
      const record: TLMilitaryEntity = {
        _id: uuidv7(),
        mapId: activeMapId,
        name: "New Military Formation",
        aliases: [],
        description: "",
        tags: getAtlasEntityTags("military"),
        createdAt: now,
        updatedAt: now,
        countryId: countryId || undefined,
      };
      await add("military", record);
      navigate(`/view_military/${record._id}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not create the Military formation.",
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <Container>
      <div className="contentSubBody MilitaryPage">
        {error ? <Alert severity="error">{error}</Alert> : null}
        {invalidCountry ? (
          <Alert severity="warning">
            The linked Country is unavailable in this map. Select another
            Country or reset the filters.
          </Alert>
        ) : null}
        <AppBar position="sticky" color="default">
          <div className="military-filter-container">
            <div className="military-filter-row">
              <input
                className="military-search-input"
                aria-label="Search Military"
                placeholder="Search Military..."
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <TextField
                label="Country"
                select
                size="small"
                value={countryById.has(countryId) ? countryId : ""}
                onChange={(event) => selectCountry(event.target.value)}
                sx={{ minWidth: 160 }}
              >
                <MenuItem value="">All Countries</MenuItem>
                {countries.map((country) => (
                  <MenuItem key={country._id} value={country._id}>
                    {country.nameFull || country.name}
                  </MenuItem>
                ))}
              </TextField>
              <Button
                variant="contained"
                color="error"
                onClick={() => {
                  setQuery("");
                  setKind("");
                  selectCountry("");
                }}
              >
                Reset Filters
              </Button>
              <Button
                variant="contained"
                disabled={
                  !activeMapId || creating || !countriesLoaded || invalidCountry
                }
                onClick={createFormation}
              >
                Add formation
              </Button>
            </div>
            <div className="military-type-chips">
              {(["land", "naval", "unknown"] as const).map((value) => {
                const count = records.filter(
                  (entry) =>
                    (!countryId || entry.countryId === countryId) &&
                    (entry.kind ?? "unknown") === value,
                ).length;
                return count ? (
                  <Chip
                    key={value}
                    clickable
                    className={kind === value ? "selected" : ""}
                    label={`${value === "land" ? "Regiments" : value === "naval" ? "Fleets" : "Unspecified"} (${count})`}
                    onClick={() =>
                      setKind((current) => (current === value ? "" : value))
                    }
                  />
                ) : null;
              })}
            </div>
          </div>
        </AppBar>
        {!activeMapId ? (
          <Alert severity="info">
            Select a map to view its Military formations.
          </Alert>
        ) : !isActiveLoaded("military") || !countriesLoaded ? (
          <BookLoader />
        ) : invalidCountry ? null : !filtered.length ? (
          <Typography>
            No Military formations match the selected filters.
          </Typography>
        ) : (
          <VirtualizedCardGrid
            key={filterKey}
            items={filtered}
            getKey={(entry) => entry._id}
            renderItem={(entry) => {
              const country = entry.countryId
                ? countryById.get(entry.countryId)
                : undefined;
              return (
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
                        <MapIcon
                          icon={entry.icon}
                          label={entry.name}
                          size={32}
                        />
                      ) : null}
                      <Typography variant="h6" component="h2">
                        {entry.name}
                      </Typography>
                    </Stack>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                      <Chip
                        label={
                          entry.kind === "naval"
                            ? "Naval"
                            : entry.kind === "land"
                              ? "Land"
                              : "Kind unspecified"
                        }
                        size="small"
                      />
                      {country ? (
                        <Chip
                          component={Link}
                          clickable
                          to={`/view_country/${country._id}`}
                          label={country.nameFull || country.name}
                          size="small"
                        />
                      ) : null}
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
                    <Typography variant="body2" sx={{ mt: 1 }}>
                      {entry.a === undefined
                        ? "Strength not recorded"
                        : `Strength: ${entry.a.toLocaleString()}`}
                    </Typography>
                  </CardContent>
                  <CardActions className="tile-info">
                    <Button
                      className="tile-button"
                      component={Link}
                      to={`/view_military/${entry._id}`}
                      variant="contained"
                      color="secondary"
                    >
                      View
                    </Button>
                  </CardActions>
                </Card>
              );
            }}
          />
        )}
      </div>
    </Container>
  );
}

export default MilitaryPage;
