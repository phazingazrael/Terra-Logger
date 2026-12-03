import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Button, Container } from "@mui/material";

import { useActive, useDB } from "../../db/DataContext";

import { getAtlasAdapter } from "../../components/atlas/adapters/registry";
import { isAtlasContent } from "../../components/atlas/core/validators";
import { PageEditor } from "../../components/atlas/editor/PageEditor";
import { saveAtlasRelatedUpdates } from "../../components/atlas/editor/entityFields/saveRelatedUpdates";
import { AtlasView } from "../../components/atlas/render/AtlasView";

import type { TLCulture, TLNote } from "../../definitions/TerraLogger";
import type {
  AtlasContent,
  AtlasPageEditorSavePayload,
} from "../../definitions/Atlas";

import "./viewStyles.css";
import type { Tag } from "../../definitions/Common";
import type { TLNPC } from "../../definitions/TerraLogger";
import { ensureContextualNPCSections } from "../../components/atlas/legacy/contextualNPCSections";

function CultureView() {
  const cultureId = useParams();

  const { update, add } = useDB();
  const cultures = useActive<TLCulture>("cultures");
  const culture = useMemo(
    () => cultures.find((c) => c._id === cultureId?._id),
    [cultures, cultureId?._id],
  );
  const notes = useActive<TLNote>("notes");
  const tags = useActive<Tag>("tags");
  const npcs = useActive<TLNPC>("npcs");

  const [isEditingAtlas, setIsEditingAtlas] = useState(false);
  const [isSavingAtlas, setIsSavingAtlas] = useState(false);
  const [atlasSaveError, setAtlasSaveError] = useState<string | null>(null);

  const cultureAdapter = getAtlasAdapter("culture");

  const cultureContent = useMemo(() => {
    if (!culture) return null;

    if (isAtlasContent(culture.content))
      return ensureContextualNPCSections(culture.content);

    return cultureAdapter.createDefaultContent(culture);
  }, [culture, cultureAdapter]);

  const atlasContext = useMemo(() => {
    if (!culture) return null;

    return {
      sourceType: "culture" as const,
      entity: culture,
      related: {
        cultures,
        notes,
        tags,
        npcs,
      },
    };
  }, [culture, cultures, notes, tags, npcs]);

  function handleSaveCultureAtlasContent(
    payload: AtlasPageEditorSavePayload<"culture">,
  ) {
    if (!culture) return;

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

        const updatedCulture: TLCulture = {
          ...payload.entity,
          content: contentToSave,
        };

        await update("cultures", String(updatedCulture._id), updatedCulture);
        await saveAtlasRelatedUpdates({
          updates: payload.relatedUpdates,
          entity: updatedCulture,
          existingTags: tags,
          add,
          update,
        });

        setIsEditingAtlas(false);
      } catch (error) {
        console.error("Failed to save culture Atlas content:", error);

        setAtlasSaveError(
          error instanceof Error
            ? error.message
            : "Failed to save culture Atlas content.",
        );
      } finally {
        setIsSavingAtlas(false);
      }
    })();
  }

  useEffect(() => {
    const el = document.querySelector(".Content");
    if (el) el.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  return (
    <Container className="ViewPage Culture">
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
                    disabled={isSavingAtlas}
                    onClick={() => setIsEditingAtlas((current) => !current)}
                  >
                    {isSavingAtlas ? "Saving..." : "Edit Culture"}
                  </Button>
                </div>
              )}
              {cultureContent && atlasContext ? (
                isEditingAtlas ? (
                  <PageEditor
                    key={culture?._id}
                    content={cultureContent}
                    adapter={cultureAdapter}
                    context={atlasContext}
                    onSave={handleSaveCultureAtlasContent}
                    onClose={() => setIsEditingAtlas(false)}
                  />
                ) : (
                  <AtlasView content={cultureContent} context={atlasContext} />
                )
              ) : (
                <p>Culture content is not available.</p>
              )}
            </main>
          </div>
        </div>
      </div>
    </Container>
  );
}

export default CultureView;
