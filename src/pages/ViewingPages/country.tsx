import {
  ensureGeographySummary,
  ensureEconomySummary,
} from "../../components/atlas/core/presets";
import { useEffect, useMemo, useState } from "react";
import { Button, Container } from "@mui/material";

import { useParams } from "react-router-dom";
import { useActive, useActiveMap, useDB } from "../../db/DataContext";

import type {
  MapInf,
  TLCountry,
  TLCity,
  TLCulture,
  TLNote,
  TLMilitaryEntity,
} from "../../definitions/TerraLogger";

import "./viewStyles.css";

import { getAtlasAdapter } from "../../components/atlas/adapters/registry";
import { isAtlasContent } from "../../components/atlas/core/validators";
import { PageEditor } from "../../components/atlas/editor/PageEditor";
import { saveAtlasRelatedUpdates } from "../../components/atlas/editor/entityFields/saveRelatedUpdates";
import { AtlasView } from "../../components/atlas/render/AtlasView";
import type {
  AtlasContent,
  AtlasPageEditorSavePayload,
} from "../../definitions/Atlas";
import type { Tag } from "../../definitions/Common";
import type { TLNPC } from "../../definitions/TerraLogger";
import { ensureContextualNPCSections } from "../../components/atlas/legacy/contextualNPCSections";

function CountryView() {
  const map = useActiveMap<MapInf>();
  const countryId = useParams();
  const { update, add, isActiveLoaded, preload } = useDB();
  const countries = useActive<TLCountry>("countries");
  const notes = useActive<TLNote>("notes");
  const military = useActive<TLMilitaryEntity>("military");
  const militaryLoaded = isActiveLoaded("military");
  const cities = useActive<TLCity>("cities");
  const tags = useActive<Tag>("tags");
  const npcs = useActive<TLNPC>("npcs");
  const country = useMemo(
    () => countries.find((c) => c._id === countryId?._id),
    [countries, countryId?._id],
  );
  const cultures = useActive<TLCulture>("cultures");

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
        countries.map((entry) => [entry._id, entry]),
      ),
      countriesByNumericId: new Map(
        countries.map((entry) => [entry.id, entry]),
      ),
      tagsById: new Map(tags.map((tag) => [tag._id, tag])),
    }),
    [cities, countries, tags],
  );

  const countryAdapter = getAtlasAdapter("country");

  const countryContent = useMemo(() => {
    if (!country) return null;

    if (isAtlasContent(country.content)) {
      return ensureGeographySummary(
        ensureEconomySummary(ensureContextualNPCSections(country.content)),
      );
    }

    return countryAdapter.createDefaultContent(country);
  }, [country, countryAdapter]);

  const atlasContext = useMemo(() => {
    if (!country) return null;

    return {
      economy: map?.economy,
      mapGeography: map?.biomes
        ? { biomes: map.biomes, geography: map.geography }
        : undefined,
      sourceType: "country" as const,
      entity: country,
      related: {
        cities,
        countries,
        military: militaryLoaded ? military : undefined,
        cultures,
        notes,
        tags,
        npcs,
      },
      relatedLookups,
    };
  }, [
    country,
    notes,
    cities,
    countries,
    cultures,
    tags,
    npcs,
    military,
    militaryLoaded,
    relatedLookups,
    map?.economy,
    map?.biomes,
    map?.geography,
  ]);

  useEffect(() => {
    const el = document.querySelector(".Content");
    if (el) el.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  useEffect(() => {
    if (!country) return;
    let active = true;
    function refreshMilitary() {
      void preload(["military"]).catch((cause: unknown) => {
        if (active)
          setAtlasSaveError(
            cause instanceof Error
              ? cause.message
              : "Could not refresh Military formations.",
          );
      });
    }
    window.addEventListener("focus", refreshMilitary);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshMilitary);
    };
  }, [country, preload]);

  function handleSaveCountryAtlasContent(
    payload: AtlasPageEditorSavePayload<"country">,
  ) {
    if (!country) return;

    void (async () => {
      setIsSavingAtlas(true);
      setAtlasSaveError(null);

      try {
        const contentToSave: AtlasContent = {
          ...payload.content,
          meta: {
            ...payload.content.meta,
            title: payload.entity.nameFull || payload.entity.name,
            updatedAt: new Date().toISOString(),
          },
        };

        const updatedCountry: TLCountry = {
          ...payload.entity,
          content: contentToSave,
        };

        await update("countries", String(updatedCountry._id), updatedCountry, {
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
          entity: updatedCountry,
          existingTags: tags,
          add,
          update,
        });

        setIsEditingAtlas(false);
      } catch (error) {
        console.error("Failed to save country Atlas content:", error);

        setAtlasSaveError(
          error instanceof Error
            ? error.message
            : "Failed to save country Atlas content.",
        );
      } finally {
        setIsSavingAtlas(false);
      }
    })();
  }

  return (
    <Container className="ViewPage Country" color="text.secondary">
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
                    {isSavingAtlas ? "Saving..." : "Edit Country"}
                  </Button>
                </div>
              )}

              {countryContent && atlasContext ? (
                isEditingAtlas ? (
                  <PageEditor
                    key={country?._id}
                    content={countryContent}
                    adapter={countryAdapter}
                    context={atlasContext}
                    onSave={handleSaveCountryAtlasContent}
                    onClose={() => setIsEditingAtlas(false)}
                  />
                ) : (
                  <AtlasView content={countryContent} context={atlasContext} />
                )
              ) : (
                <p>Country content is not available.</p>
              )}
            </main>
          </div>
        </div>
      </div>
    </Container>
  );
}

export default CountryView;
