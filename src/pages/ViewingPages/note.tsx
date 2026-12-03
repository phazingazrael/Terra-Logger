import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { Button, Container } from "@mui/material";

import { useLocation, useNavigate, useParams } from "react-router-dom";

import { getAtlasAdapter } from "../../components/atlas/adapters/registry";
import { getNoteCategory } from "../../components/atlas/adapters/noteAdapter";
import { isAtlasContent } from "../../components/atlas/core/validators";
import { PageEditor } from "../../components/atlas/editor/PageEditor";
import { saveAtlasRelatedUpdates } from "../../components/atlas/editor/entityFields/saveRelatedUpdates";
import { AtlasView } from "../../components/atlas/render/AtlasView";

import type { MapInf, TLNote } from "../../definitions/TerraLogger";
import type {
  AtlasContent,
  AtlasPageEditorSavePayload,
} from "../../definitions/Atlas";

import "./viewStyles.css";

import { useActive, useActiveMap, useDB } from "../../db/DataContext";
import type { Tag } from "../../definitions/Common";

function NoteView() {
  const { _id } = useParams<{ _id: string }>();

  const { update, add, isActiveLoaded } = useDB();
  const map = useActiveMap<MapInf>();
  const navigate = useNavigate();
  const { hash, search } = useLocation();
  const notes = useActive<TLNote>("notes");
  const tags = useActive<Tag>("tags");
  const note = useMemo(() => notes.find((r) => r._id === _id), [notes, _id]);
  useEffect(() => {
    if (!_id || note || !isActiveLoaded("notes")) return;
    const receipt = map?.entityNoteReceipts?.find((entry) =>
      entry.noteIds.includes(_id),
    );
    if (!receipt) return;
    let anchor = hash;
    if (hash) {
      try {
        const old = decodeURIComponent(hash.slice(1));
        anchor = `#${encodeURIComponent(receipt.contentIdMap[old] ?? old)}`;
      } catch {
        /* Preserve malformed legacy fragments without crashing navigation. */
      }
    }
    navigate(
      `/view_${receipt.owner.type}/${encodeURIComponent(receipt.owner.entityId)}${search}${anchor}`,
      { replace: true },
    );
  }, [_id, note, map, isActiveLoaded, hash, search, navigate]);
  const category = note ? getNoteCategory(note) : undefined;
  const isTravelNote =
    category?.id === "journey" ||
    category?.id === "route" ||
    category?.id.startsWith("route:");
  const sourceColor = note?.importedTravel?.color;
  const accent =
    sourceColor && CSS.supports("color", sourceColor)
      ? sourceColor
      : category?.color;

  const [isEditingAtlas, setIsEditingAtlas] = useState(false);
  const [isSavingAtlas, setIsSavingAtlas] = useState(false);
  const [atlasSaveError, setAtlasSaveError] = useState<string | null>(null);

  const noteAdapter = getAtlasAdapter("note");

  const noteContent = useMemo(() => {
    if (!note) return null;

    if (isAtlasContent(note.content)) return note.content;

    return noteAdapter.createDefaultContent(note);
  }, [note, noteAdapter]);

  const atlasContext = useMemo(() => {
    if (!note) return null;

    return {
      sourceType: "note" as const,
      entity: note,
      related: {
        notes,
        tags,
      },
    };
  }, [note, notes, tags]);

  function handleSaveNoteAtlasContent(
    payload: AtlasPageEditorSavePayload<"note">,
  ) {
    if (!note) return;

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

        const updatedNote: TLNote = {
          ...payload.entity,
          content: contentToSave,
        };

        await update("notes", String(updatedNote._id), updatedNote);
        await saveAtlasRelatedUpdates({
          updates: payload.relatedUpdates,
          entity: updatedNote,
          existingTags: tags,
          add,
          update,
        });

        setIsEditingAtlas(false);
      } catch (error) {
        console.error("Failed to save note Atlas content:", error);

        setAtlasSaveError(
          error instanceof Error
            ? error.message
            : "Failed to save note Atlas content.",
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
    <Container
      className={`ViewPage Notes${isTravelNote ? " travel-note" : ""}`}
      style={
        isTravelNote && accent
          ? ({ "--travel-accent": accent } as CSSProperties)
          : undefined
      }
    >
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
                    {isSavingAtlas ? "Saving..." : "Edit Note"}
                  </Button>
                </div>
              )}

              {noteContent && atlasContext ? (
                isEditingAtlas ? (
                  <PageEditor
                    key={note?._id}
                    content={noteContent}
                    adapter={noteAdapter}
                    context={atlasContext}
                    onSave={handleSaveNoteAtlasContent}
                    onClose={() => setIsEditingAtlas(false)}
                  />
                ) : (
                  <AtlasView content={noteContent} context={atlasContext} />
                )
              ) : (
                <p>Note content is not available.</p>
              )}
            </main>
          </div>
        </div>
      </div>
    </Container>
  );
}

export default NoteView;
