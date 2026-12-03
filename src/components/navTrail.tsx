import { useLocation, Link as RouterLink } from "react-router-dom";
import {
  Breadcrumbs,
  Link as MuiLink,
  Typography,
  Divider,
} from "@mui/material";
import { useActive } from "../db/DataContext";
import type {
  TLChronicleEvent,
  TLDevelopmentalEra,
  TLMapEra,
} from "../definitions/History";
import type {
  TLCity,
  TLCountry,
  TLReligion,
  TLNote,
  TLCulture,
  TLNPC,
  TLPointOfInterest,
  TLMilitaryEntity,
} from "../definitions/TerraLogger";

type LabelMap = Record<string, string>;

/** Breadcrumbs based on the current pathname. */
function BreadcrumbsNav({
  labelMap,
  maxItems = 4,
  rootLabel = "Home",
  rootTo = "/",
}: {
  labelMap?: LabelMap;
  maxItems?: number;
  rootLabel?: string;
  rootTo?: string;
}) {
  const { pathname } = useLocation();
  const segments = pathname.split("/").filter(Boolean);

  const activeReligions = useActive<TLReligion>("religions");
  const activeCountries = useActive<TLCountry>("countries");
  const activeCities = useActive<TLCity>("cities");
  const activeNotes = useActive<TLNote>("notes");
  const activeCultures = useActive<TLCulture>("cultures");
  const activeNPCs = useActive<TLNPC>("npcs");
  const activePointsOfInterest =
    useActive<TLPointOfInterest>("pointsOfInterest");
  const activeMilitary = useActive<TLMilitaryEntity>("military");
  const activeEras = useActive<TLMapEra>("eras");
  const activeDevelopmentalEras =
    useActive<TLDevelopmentalEra>("developmentalEras");
  const activeHistoricalEvents = useActive<TLChronicleEvent>("chronicleEvents");

  const crumbs = [
    { to: rootTo, label: rootLabel },
    ...segments.map((seg, i) => {
      const to = `/${segments.slice(0, i + 1).join("/")}`;
      if (seg === "view_country") return { to: "/countries", label: "Country" };
      if (seg === "view_religion")
        return { to: "/religions", label: "Religion" };
      if (seg === "view_city") return { to: "/cities", label: "City" };
      if (seg === "view_note") return { to: "/notes", label: "Notes" };
      if (seg === "view_culture") return { to: "/cultures", label: "Cultures" };
      if (seg === "pois" || seg === "view_poi")
        return { to: "/pois", label: "Points of Interest" };
      if (seg === "military" || seg === "view_military")
        return { to: "/military", label: "Military" };
      if (seg === "view_npc") return { to: "/npcs", label: "NPCs" };
      if (
        seg === "eras" ||
        seg === "view_era" ||
        seg === "view_developmental_era"
      )
        return { to: "/eras", label: "History" };
      if (seg === "historical-events")
        return { to: "/eras?tab=events", label: "Historical Events" };
      if (seg === "view_historical_event")
        return { to: "/eras?tab=events", label: "Historical Event" };
      const prevSeg = segments[i - 1];
      if (prevSeg === "view_developmental_era") {
        const era = activeDevelopmentalEras.find((item) => item._id === seg);
        return { to, label: era?.name ?? "Developmental Era" };
      }
      if (prevSeg === "view_era") {
        const era = activeEras.find((item) => item._id === seg);
        return { to, label: era?.name ?? "Era" };
      }
      if (prevSeg === "view_historical_event") {
        const event = activeHistoricalEvents.find((item) => item._id === seg);
        return { to, label: event?.name ?? "Historical Event" };
      }
      if (prevSeg === "view_religion") {
        const religion = activeReligions.find((r) => r._id === seg);
        return { to, label: religion?.name ?? "" };
      }
      if (prevSeg === "view_country") {
        const country = activeCountries.find((c) => c._id === seg);
        return { to, label: country?.name ?? "" };
      }
      if (prevSeg === "view_city") {
        const city = activeCities.find((c) => c._id === seg);
        return { to, label: city?.name ?? "" };
      }
      if (prevSeg === "view_note") {
        const note = activeNotes.find((n) => n._id === seg);
        return { to, label: note?.name ?? "" };
      }
      if (prevSeg === "view_culture") {
        const culture = activeCultures.find((c) => c._id === seg);
        return { to, label: culture?.name ?? "" };
      }
      if (prevSeg === "view_poi") {
        return {
          to,
          label:
            activePointsOfInterest.find((entry) => entry._id === seg)?.name ??
            "Point of Interest",
        };
      }
      if (prevSeg === "view_military") {
        return {
          to,
          label:
            activeMilitary.find((entry) => entry._id === seg)?.name ??
            "Military formation",
        };
      }
      if (prevSeg === "view_npc") {
        const npc = activeNPCs.find((n) => n._id === seg);
        return { to, label: npc?.name ?? "" };
      }
      const label = labelMap?.[seg] ?? seg;
      return { to, label };
    }),
  ];

  return (
    <Breadcrumbs maxItems={maxItems} aria-label="breadcrumb">
      {crumbs.map((c, i) =>
        i < crumbs.length - 1 ? (
          <MuiLink
            key={c.to}
            component={RouterLink}
            underline="hover"
            color="inherit"
            to={c.to}
          >
            {c.label}
          </MuiLink>
        ) : (
          <Typography key={c.to} color="text.primary">
            {c.label}
          </Typography>
        ),
      )}
    </Breadcrumbs>
  );
}

/** Auto: show Back when you *can* go back; otherwise show Breadcrumbs. */
function NavTrail({
  labelMap,
  maxItems,
  rootLabel,
  rootTo,
}: {
  labelMap?: LabelMap;
  maxItems?: number;
  rootLabel?: string;
  rootTo?: string;
}) {
  return (
    <div className="navTrail">
      <BreadcrumbsNav
        labelMap={labelMap}
        maxItems={maxItems}
        rootLabel={rootLabel}
        rootTo={rootTo}
      />
      <Divider />
    </div>
  );
}

export default NavTrail;
