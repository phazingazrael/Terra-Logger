import type {
  TLChronicleEvent,
  TLDevelopmentalEra,
  TLMapEra,
} from "../../definitions/History";
import { useMemo } from "react";
import { useActive, useActiveMap, useDB } from "../../db/DataContext";

import { MarkdownExportPanel } from "../../components/Export/Export";

import type {
  MapInf,
  TLCity,
  TLCountry,
  TLCulture,
  TLNote,
  TLReligion,
  TLPointOfInterest,
  TLMilitaryEntity,
} from "../../definitions/TerraLogger";

import type { DataSets } from "../../definitions/Export";
import type { TLNPC } from "../../definitions/TerraLogger";

function ExportPage() {
  const MapInfo = useActiveMap<MapInf>();
  const Cities = useActive<TLCity>("cities");
  const CountriesRaw = useActive<TLCountry>("countries");
  const Cultures = useActive<TLCulture>("cultures");
  const Notes = useActive<TLNote>("notes");
  const PointsOfInterest = useActive<TLPointOfInterest>("pointsOfInterest");
  const Military = useActive<TLMilitaryEntity>("military");
  const Religions = useActive<TLReligion>("religions");
  const NPCs = useActive<TLNPC>("npcs");
  const Eras = useActive<TLMapEra>("eras");
  const DevelopmentalEras = useActive<TLDevelopmentalEra>("developmentalEras");
  const ChronicleEvents = useActive<TLChronicleEvent>("chronicleEvents");
  const { isActiveLoaded } = useDB();

  const citiesByCountryName = useMemo(() => {
    const byName = new Map<string, TLCity[]>();
    for (const city of Cities) {
      const countryName = city.country?.name;
      if (!countryName) continue;
      const existing = byName.get(countryName);
      if (existing) existing.push(city);
      else byName.set(countryName, [city]);
    }
    return byName;
  }, [Cities]);

  // Attach cities to countries, excluding "Unknown"
  const Countries = useMemo<TLCountry[]>(() => {
    if (!CountriesRaw.length) return [];
    return CountriesRaw.reduce<TLCountry[]>((countries, country) => {
      if (country.name === "Unknown") return countries;
      countries.push({
        ...country,
        cities: citiesByCountryName.get(country.name) ?? [],
      });
      return countries;
    }, []);
  }, [CountriesRaw, citiesByCountryName]);

  const data: DataSets = {
    // biome-ignore lint/suspicious/noExplicitAny: Any is fine
    MapInfo: MapInfo as any,
    Cities,
    Countries,
    Cultures,
    Notes,
    Religions,
    NPCs,
    Eras,
    DevelopmentalEras,
    ChronicleEvents,
    PointsOfInterest,
    Military,
  };

  if (
    !isActiveLoaded("pointsOfInterest") ||
    !isActiveLoaded("military") ||
    !MapInfo ||
    !isActiveLoaded("eras") ||
    !isActiveLoaded("developmentalEras") ||
    !isActiveLoaded("npcs") ||
    !isActiveLoaded("chronicleEvents")
  ) {
    return (
      <div className="contentSubBody exportPage">Loading export data...</div>
    );
  }

  return (
    <div className="contentSubBody exportPage">
      <MarkdownExportPanel
        data={data}
        zipName={`${MapInfo?.info?.name ?? "Map"}-Export-${new Date()
          .toISOString()
          .slice(0, 19)
          .replace("T", " ")}.zip`}
      />
    </div>
  );
}

export default ExportPage;
