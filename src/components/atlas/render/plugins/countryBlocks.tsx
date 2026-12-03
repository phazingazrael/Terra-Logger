import {
  Box,
  Grid,
  LinearProgress,
  Paper,
  Popover,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import LocationCityIcon from "@mui/icons-material/LocationCity";
import AgricultureIcon from "@mui/icons-material/Agriculture";
import type { AtlasBlockPlugin } from "../../../../definitions/Atlas";
import type {
  TLCountry,
  TLDiplomacy,
} from "../../../../definitions/TerraLogger";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import DOMPurify from "dompurify";
import { CountryMilitary } from "./militaryBlocks";
import { SvgImage } from "../../../Util/svgImage";
import { getPoliticalDescriptor } from "../../../Util/countryUtils";
import { formatNameMeaning } from "../pluginUtils";

const toInt = (s?: string | number) => {
  if (typeof s === "number") return Math.trunc(s);
  if (!s) return 0;
  // remove commas, spaces (incl. NBSP), and any other non-digits
  const cleaned = s.replace(/\s|\u00A0/g, "").replace(/,/g, "");
  const n = Number.parseInt(cleaned, 10);
  return Number.isFinite(n) ? n : 0;
};

export const countryBlockPlugins: Record<string, AtlasBlockPlugin> = {
  countryMilitary: {
    type: "countryMilitary",
    label: "Country Military",
    shouldRender: ({ context }) => context.sourceType === "country",
    Render: ({ context }) =>
      context.sourceType === "country" ? (
        <CountryMilitary
          country={context.entity as TLCountry}
          records={context.related?.military}
        />
      ) : null,
  },
  countryDiplomacy: {
    type: "countryDiplomacy",
    label: "Country Diplomacy",
    shouldRender: ({ context }) => {
      const country = context.entity as TLCountry;
      return (country.political?.diplomacy ?? []).some(
        (relation) =>
          relation.status !== "-" &&
          relation.status !== "x" &&
          Boolean(relation.name?.trim()),
      );
    },
    Render: ({ context }) => {
      const country = context.entity as TLCountry;

      const countries = context?.related?.countries;

      const diplomacy = country.political?.diplomacy ?? [];
      if (diplomacy.length === 0) return <p>No diplomacy data listed.</p>;

      const diplomacyGroups: Record<string, TLDiplomacy[]> = {};

      for (const relation of country?.political.diplomacy ?? []) {
        if (relation.status !== "-" && relation.status !== "x") {
          if (!diplomacyGroups[relation.status]) {
            diplomacyGroups[relation.status] = [];
          }
          diplomacyGroups[relation.status].push(relation);
        }
      }

      const visibleDiplomacyGroups = Object.entries(diplomacyGroups).filter(
        ([, relations]) =>
          relations.some(
            (relation) =>
              relation.name !== "" &&
              relation.name !== null &&
              relation.name !== undefined,
          ),
      );

      return visibleDiplomacyGroups.length > 0 ? (
        <div className="diplomacy-relations">
          {visibleDiplomacyGroups.map(([status, relations]) => {
            const visibleRelations = relations.filter(
              (relation) =>
                relation.name !== "" &&
                relation.name !== null &&
                relation.name !== undefined,
            );

            return (
              <div key={status} className="diplomacy-group">
                <Typography
                  component="span"
                  className="detail-label"
                  style={{ fontWeight: "bold", width: "100%" }}
                >
                  {status}
                </Typography>

                <ul className="relation-list" style={{ marginTop: "unset" }}>
                  {visibleRelations.map((relation) => (
                    <li key={relation.id}>
                      <Typography
                        component="span"
                        color="black"
                        className="detail-value"
                      >
                        <Link
                          to={`/view_country/${
                            context.relatedLookups?.countriesByNumericId?.get(
                              relation.id,
                            )?._id ??
                            countries?.find((c) => c.id === relation.id)?._id
                          }`}
                        >
                          {relation.name}
                        </Link>
                      </Typography>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      ) : (
        <p>No diplomatic relations listed</p>
      );
    },
  },
  countryHeader: {
    type: "countryHeader",
    label: "Country Header",
    Render: ({ context }) => {
      const country = context.entity as TLCountry;
      const theme = useTheme();

      const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

      const handlePopoverOpen = (event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
      };

      const handlePopoverClose = () => {
        setAnchorEl(null);
      };

      const open = Boolean(anchorEl);
      const politicalDescriptor = DOMPurify.sanitize(
        getPoliticalDescriptor(country?.political.formName),
        { USE_PROFILES: { html: true } },
      );

      const [ruralPercentage, setRuralPercentage] = useState(0);
      const [urbanPercentage, setUrbanPercentage] = useState(0);

      useEffect(() => {
        if (country) {
          const ruralPopulation = toInt(country.population.rural);
          const urbanPopulation = toInt(country.population.urban);

          const TotalPopulation = toInt(country.population.total);

          setRuralPercentage(
            TotalPopulation === 0
              ? 0
              : (ruralPopulation / TotalPopulation) * 100,
          );
          setUrbanPercentage(
            TotalPopulation === 0
              ? 0
              : (urbanPopulation / TotalPopulation) * 100,
          );
        }
      }, [country]);

      return (
        <div className="header content-grid">
          <div className="image">
            <SvgImage
              className="image"
              svg={country?.coaSVG}
              alt={`${country?.name ?? "Country"} coat of arms`}
            />
          </div>
          <div className="info">
            <Typography variant="h1">{country?.name}</Typography>
            <div className="meta">
              <Stack direction="column" spacing={1} sx={{ width: "100%" }}>
                <Typography color="text.secondary" component="h3">
                  {country?.nameFull}
                </Typography>
                <Typography color="text.secondary" component="h3">
                  Type: {country?.type}
                </Typography>
                {country.nameMeaning ? (
                  <Stack
                    direction="row"
                    spacing={0.75}
                    useFlexGap
                    flexWrap="wrap"
                  >
                    <Typography
                      color="text.secondary"
                      component="h3"
                      sx={{ fontWeight: 700 }}
                    >
                      Name meaning
                    </Typography>
                    <Typography
                      color="text.secondary"
                      component="span"
                      sx={{ fontStyle: "italic" }}
                    >
                      {formatNameMeaning(country.nameMeaning)}
                    </Typography>
                  </Stack>
                ) : null}
                <Typography
                  aria-owns={open ? "GovPopover" : undefined}
                  aria-haspopup="true"
                  onMouseEnter={handlePopoverOpen}
                  onMouseLeave={handlePopoverClose}
                  color="text.secondary"
                  component="h3"
                >
                  {country?.political.form}
                  {" - "}
                  {country?.political.formName}{" "}
                </Typography>
                <Popover
                  id="GovPopover"
                  sx={{ pointerEvents: "none" }}
                  open={open}
                  anchorEl={anchorEl}
                  anchorOrigin={{
                    vertical: "bottom",
                    horizontal: "left",
                  }}
                  onClose={handlePopoverClose}
                  disableRestoreFocus
                >
                  <div
                    className="GovPop"
                    // biome-ignore lint/security/noDangerouslySetInnerHtml: domPurify sanitizes the catalog HTML.
                    dangerouslySetInnerHTML={{
                      __html: politicalDescriptor,
                    }}
                  />
                </Popover>
              </Stack>
            </div>
          </div>
          <div className="population">
            <div className="popGrid">
              <Paper color="text.secondary" className="section">
                <Box>
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      mb: 1,
                    }}
                  >
                    <Box sx={{ display: "flex", alignItems: "center" }}>
                      <Typography color="text.secondary" variant="subtitle1">
                        Population:
                      </Typography>
                    </Box>
                    <Typography
                      variant="h6"
                      color="text.secondary"
                      sx={{ fontWeight: "bold" }}
                    >
                      {country?.population.total}
                    </Typography>
                  </Box>
                </Box>
              </Paper>
              <Grid container spacing={4} sx={{ mt: 2 }}>
                <Grid size={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                  <Paper color="text.secondary" className="section">
                    <Box>
                      <Box
                        sx={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          mb: 1,
                        }}
                      >
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                          }}
                        >
                          <AgricultureIcon sx={{ mr: 1, color: "#4caf50" }} />
                          <Typography
                            color="text.secondary"
                            variant="subtitle1"
                          >
                            Rural Population:{" "}
                          </Typography>
                        </Box>
                      </Box>

                      <Typography
                        variant="h6"
                        color="text.secondary"
                        sx={{ fontWeight: "bold" }}
                      >
                        {country?.population.rural}
                      </Typography>

                      <LinearProgress
                        variant="determinate"
                        value={ruralPercentage}
                        sx={{
                          height: 8,
                          borderRadius: 4,
                          bgcolor: theme.palette.grey[200],
                          "& .MuiLinearProgress-bar": {
                            bgcolor: "#4caf50",
                            borderRadius: 4,
                          },
                        }}
                      />
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mt: 0.5 }}
                      >
                        {!Number.isNaN(ruralPercentage) && ruralPercentage !== 0
                          ? ruralPercentage.toFixed(1)
                          : 0}
                        % of total
                      </Typography>
                    </Box>
                  </Paper>
                </Grid>
                <Grid size={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                  <Paper color="text.secondary" className="section">
                    <Box>
                      <Box
                        sx={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          mb: 1,
                        }}
                      >
                        <Box
                          sx={{
                            display: "flex",
                            alignItems: "center",
                          }}
                        >
                          <LocationCityIcon sx={{ mr: 1, color: "#2196f3" }} />
                          <Typography
                            variant="subtitle1"
                            color="text.secondary"
                            style={{ width: "100%" }}
                          >
                            Urban Population:{" "}
                          </Typography>
                        </Box>
                      </Box>
                      <Typography
                        variant="h6"
                        color="text.secondary"
                        sx={{ fontWeight: "bold" }}
                      >
                        {country?.population.urban}
                      </Typography>
                      <LinearProgress
                        variant="determinate"
                        value={urbanPercentage || 0}
                        sx={{
                          height: 8,
                          borderRadius: 4,
                          bgcolor: theme.palette.grey[200],
                          "& .MuiLinearProgress-bar": {
                            bgcolor: "#2196f3",
                            borderRadius: 4,
                          },
                        }}
                      />
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mt: 0.5 }}
                      >
                        {urbanPercentage.toFixed(1)}% of total
                      </Typography>
                    </Box>
                  </Paper>
                </Grid>
              </Grid>
            </div>
          </div>
        </div>
      );
    },
  },
};
