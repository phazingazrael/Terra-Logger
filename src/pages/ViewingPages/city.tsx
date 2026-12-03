import {
  ensureGeographySummary,
  ensureEconomySummary,
} from "../../components/atlas/core/presets";
/* eslint-disable jsx-a11y/label-has-associated-control */
import { Button, Container } from "@mui/material";
import { useActive, useActiveMap, useDB } from "../../db/DataContext";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";

import type {
  MapInf,
  TLCity,
  TLCountry,
  TLCulture,
  TLNote,
} from "../../definitions/TerraLogger";
import type { Tag } from "../../definitions/Common";
import type { TLNPC } from "../../definitions/TerraLogger";
import { ensureContextualNPCSections } from "../../components/atlas/legacy/contextualNPCSections";

import "./viewStyles.css";
import type {
  AtlasContent,
  AtlasPageEditorSavePayload,
} from "../../definitions/Atlas";
import { getAtlasAdapter } from "../../components/atlas/adapters/registry";
import { isAtlasContent } from "../../components/atlas/core/validators";
import { PageEditor } from "../../components/atlas/editor/PageEditor";
import { saveAtlasRelatedUpdates } from "../../components/atlas/editor/entityFields/saveRelatedUpdates";
import { AtlasView } from "../../components/atlas/render/AtlasView";

function CityView() {
  const map = useActiveMap<MapInf>();
  const cityId = useParams();
  const { update, add } = useDB();
  const cities = useActive<TLCity>("cities");
  const notes = useActive<TLNote>("notes");
  const countries = useActive<TLCountry>("countries");
  const cultures = useActive<TLCulture>("cultures");
  const tags = useActive<Tag>("tags");
  const npcs = useActive<TLNPC>("npcs");

  const city = useMemo(
    () => cities.find((c) => c._id === cityId?._id),
    [cities, cityId?._id],
  );

  const [isEditingAtlas, setIsEditingAtlas] = useState(false);

  const [isSavingAtlas, setIsSavingAtlas] = useState(false);
  const [atlasSaveError, setAtlasSaveError] = useState<string | null>(null);

  const relatedLookups = useMemo(
    () => ({
      citiesByCountryId: cities.reduce((map, relatedCity) => {
        const countryId = relatedCity.country?._id;
        if (!countryId) return map;
        const group = map.get(countryId);
        if (group) group.push(relatedCity);
        else map.set(countryId, [relatedCity]);
        return map;
      }, new Map<string, TLCity[]>()),
      countriesByEntityId: new Map(
        countries.map((country) => [country._id, country]),
      ),
      countriesByNumericId: new Map(
        countries.map((country) => [country.id, country]),
      ),
      tagsById: new Map(tags.map((tag) => [tag._id, tag])),
    }),
    [cities, countries, tags],
  );

  const cityAdapter = getAtlasAdapter("city");

  const cityContent = useMemo(() => {
    if (!city) return null;

    if (isAtlasContent(city.content)) {
      return ensureGeographySummary(
        ensureEconomySummary(ensureContextualNPCSections(city.content)),
      );
    }

    return cityAdapter.createDefaultContent(city);
  }, [city, cityAdapter]);

  const atlasContext = useMemo(() => {
    if (!city) return null;

    return {
      economy: map?.economy,
      mapGeography: map?.biomes
        ? { biomes: map.biomes, geography: map.geography }
        : undefined,
      sourceType: "city" as const,
      entity: city,
      related: {
        cities,
        countries,
        cultures,
        notes,
        tags,
        npcs,
      },
      relatedLookups,
    };
  }, [
    city,
    notes,
    cities,
    countries,
    cultures,
    tags,
    npcs,
    relatedLookups,
    map?.economy,
    map?.biomes,
    map?.geography,
  ]);

  useEffect(() => {
    const el = document.querySelector(".Content");
    if (el) el.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  function handleSaveCityAtlasContent(
    payload: AtlasPageEditorSavePayload<"city">,
  ) {
    if (!city) return;

    void (async () => {
      setIsSavingAtlas(true);
      setAtlasSaveError(null);

      try {
        const contentToSave: AtlasContent = {
          ...payload.content,
          meta: {
            ...payload.content.meta,
            title: payload.entity.name,
            updatedAt: new Date().toISOString(),
          },
        };

        const updatedCity: TLCity = {
          ...payload.entity,
          content: contentToSave,
        };

        await update("cities", String(updatedCity._id), updatedCity, {
          shared: payload.relatedUpdates?.flatMap((update) =>
            update.store === "maps" && update.field !== "geography"
              ? [update.value]
              : [],
          )[0],
          geography: payload.relatedUpdates?.flatMap((update) =>
            update.store === "maps" && update.field === "geography"
              ? [update.value]
              : [],
          )[0],
          cities: payload.relatedUpdates?.flatMap((update) =>
            update.store === "cities" ? [update.value] : [],
          ),
        });
        await saveAtlasRelatedUpdates({
          updates: payload.relatedUpdates?.filter(
            (update) => update.store !== "maps" && update.store !== "cities",
          ),
          entity: updatedCity,
          existingTags: tags,
          add,
          update,
        });

        setIsEditingAtlas(false);
      } catch (error) {
        console.error("Failed to save city Atlas content:", error);

        setAtlasSaveError(
          error instanceof Error
            ? error.message
            : "Failed to save city Atlas content.",
        );
      } finally {
        setIsSavingAtlas(false);
      }
    })();
  }

  return (
    <Container className="ViewPage City">
      <div className="contentSubBody">
        <div className="flex-container">
          <div className={`wiki ${isEditingAtlas ? "editing" : ""}`}>
            <main className="content">
              {isEditingAtlas ? (
                ""
              ) : (
                <div className="atlas-page-actions">
                  {atlasSaveError ? (
                    <p className="atlas-save-error">{atlasSaveError}</p>
                  ) : null}
                  <Button
                    variant="contained"
                    type="button"
                    onClick={() => setIsEditingAtlas((current) => !current)}
                  >
                    {isSavingAtlas ? "Saving..." : "Edit City"}
                  </Button>
                </div>
              )}

              {cityContent && atlasContext ? (
                isEditingAtlas ? (
                  <PageEditor
                    key={city?._id}
                    content={cityContent}
                    adapter={cityAdapter}
                    context={atlasContext}
                    onSave={handleSaveCityAtlasContent}
                    onClose={() => setIsEditingAtlas(false)}
                  />
                ) : (
                  <AtlasView content={cityContent} context={atlasContext} />
                )
              ) : (
                <p>City content is not available.</p>
              )}
            </main>
          </div>
        </div>
      </div>
    </Container>
  );
}

export default CityView;
