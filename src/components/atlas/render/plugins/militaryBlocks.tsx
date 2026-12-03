import {
  Box,
  Button,
  Chip,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from "@mui/material";
import { Link } from "react-router-dom";
import type { AtlasBlockPlugin } from "../../../../definitions/Atlas";
import { useEffect, useState } from "react";
import type {
  TLCountry,
  TLMilitaryEntity,
} from "../../../../definitions/TerraLogger";
import { MapIcon } from "../../../icons/MapIcon";

export const militaryBlockPlugins: Record<string, AtlasBlockPlugin> = {
  militaryHeader: {
    type: "militaryHeader",
    label: "Military Header",
    Render: ({ context }) => {
      if (context.sourceType !== "military") return null;
      const military = context.entity as TLMilitaryEntity;
      const country = context.related?.countries?.find(
        (entry) => entry._id === military.countryId,
      );
      return (
        <div>
          <Typography
            variant="h3"
            component="h1"
            gutterBottom
            sx={{ fontWeight: "bold", textAlign: "center" }}
          >
            {military.name}
          </Typography>
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1,
              mb: 2,
            }}
          >
            {military.icon ? (
              <MapIcon icon={military.icon} label={military.name} size={32} />
            ) : null}
            <Chip label="Military" />
            {military.kind ? (
              <Chip label={military.kind === "naval" ? "Naval" : "Land"} />
            ) : null}
            {country ? (
              <Chip
                component={Link}
                to={`/view_country/${country._id}`}
                clickable
                label={country.nameFull || country.name}
              />
            ) : null}
          </Box>
        </div>
      );
    },
  },
};

export function MilitaryComposition({ value }: { value: unknown }) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
      {Object.entries(value).map(([name, count]) => (
        <Chip
          key={name}
          size="small"
          label={`${name}: ${typeof count === "number" ? count.toLocaleString() : String(count)}`}
        />
      ))}
    </Box>
  );
}

// Ownership follows the current Country selection, not the imported state ID.
export function getCountryMilitary(
  country: Pick<TLCountry, "_id" | "mapId">,
  records: readonly TLMilitaryEntity[],
): TLMilitaryEntity[] {
  return records
    .filter(
      (unit) => unit.countryId === country._id && unit.mapId === country.mapId,
    )
    .sort((a, b) => a.name.localeCompare(b.name) || a._id.localeCompare(b._id));
}

export function CountryMilitary({
  country,
  records,
  editing = false,
}: {
  country: TLCountry;
  records: readonly TLMilitaryEntity[] | undefined;
  editing?: boolean;
}) {
  const [kind, setKind] = useState("all");
  const military = getCountryMilitary(country, records ?? []);
  const unspecified = military.filter((unit) => !unit.kind).length;
  useEffect(() => {
    if (!unspecified && kind === "unknown") setKind("all");
  }, [unspecified, kind]);
  const visible = military.filter(
    (unit) => kind === "all" || (unit.kind ?? "unknown") === kind,
  );
  const target = editing ? "_blank" : undefined;
  const rel = editing ? "noopener noreferrer" : undefined;
  const listPath = `/military?country=${encodeURIComponent(country._id)}`;
  return (
    <Stack spacing={2}>
      {editing ? (
        <Typography variant="body2" color="text.secondary">
          Formations are edited and saved on their own Atlas pages. Links open
          in a new tab to keep your Country draft open. Change a formation's
          Country there to assign or detach it.
        </Typography>
      ) : null}
      <Button
        component={Link}
        to={listPath}
        target={target}
        rel={rel}
        variant="outlined"
        sx={{ alignSelf: "flex-start" }}
      >
        {editing ? "Manage or add formations" : "View all formations"}
      </Button>
      {records === undefined ? (
        <Typography>Loading Military formations...</Typography>
      ) : (
        <>
          <Tabs
            value={kind}
            onChange={(_, value: string) => setKind(value)}
            variant="scrollable"
            scrollButtons="auto"
            aria-label="Country Military formations"
          >
            <Tab value="all" label={`All (${military.length})`} />
            <Tab
              value="land"
              label={`Regiments (${military.filter((unit) => unit.kind === "land").length})`}
            />
            <Tab
              value="naval"
              label={`Fleets (${military.filter((unit) => unit.kind === "naval").length})`}
            />
            {unspecified ? (
              <Tab value="unknown" label={`Unspecified (${unspecified})`} />
            ) : null}
          </Tabs>
          {visible.length ? (
            <TableContainer>
              <Table className="military-table" size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Kind</TableCell>
                    <TableCell>Strength</TableCell>
                    <TableCell>Composition</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visible.slice(0, 10).map((unit) => (
                    <TableRow key={unit._id}>
                      <TableCell>
                        <Stack direction="row" spacing={1} alignItems="center">
                          {unit.icon ? (
                            <MapIcon icon={unit.icon} label={unit.name} />
                          ) : null}
                          <Link
                            to={`/view_military/${unit._id}`}
                            target={target}
                            rel={rel}
                          >
                            {unit.name}
                          </Link>
                          {unit.source?.present === false ? (
                            <Chip
                              size="small"
                              color="warning"
                              label="Not in latest import"
                            />
                          ) : null}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        {unit.kind === "naval"
                          ? "Naval"
                          : unit.kind === "land"
                            ? "Land"
                            : "Unspecified"}
                      </TableCell>
                      <TableCell>
                        {unit.a === undefined
                          ? "Not recorded"
                          : unit.a.toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <MilitaryComposition value={unit.u} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Typography color="text.secondary">
              No formations in this group.
            </Typography>
          )}
          {visible.length > 10 ? (
            <Typography variant="body2">
              Showing 10 of {visible.length} formations. Open the full list
              above to see the rest.
            </Typography>
          ) : null}
        </>
      )}
    </Stack>
  );
}
