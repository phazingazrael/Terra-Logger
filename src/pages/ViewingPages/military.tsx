import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Button,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import { useActive, useActiveMap, useDB } from "../../db/DataContext";
import { militaryAdapter } from "../../components/atlas/adapters/militaryAdapter";
import { isAtlasContent } from "../../components/atlas/core/validators";
import { PageEditor } from "../../components/atlas/editor/PageEditor";
import { saveAtlasRelatedUpdates } from "../../components/atlas/editor/entityFields/saveRelatedUpdates";
import { AtlasView } from "../../components/atlas/render/AtlasView";
import BookLoader from "../../components/Util/bookLoader";
import type {
  TLMilitaryEntity,
  TLNPC,
  TLCountry,
  MapInf,
} from "../../definitions/TerraLogger";
import type { Tag } from "../../definitions/Common";
import type {
  AtlasContent,
  AtlasPageEditorSavePayload,
} from "../../definitions/Atlas";
import "./viewStyles.css";
import { getAtlasEntityTags } from "../../components/Tags/Tags";

function getMilitaryContent(formation: TLMilitaryEntity) {
  if (
    isAtlasContent(formation.content) &&
    formation.content.source.type === "military" &&
    formation.content.source.entityId === formation._id
  ) {
    return formation.content;
  }

  return militaryAdapter.createDefaultContent(formation);
}

function MilitaryView() {
  const { _id } = useParams<{ _id: string }>();
  const { activeMapId, update, add, remove, isActiveLoaded } = useDB();
  const military = useActive<TLMilitaryEntity>("military");
  const tags = useActive<Tag>("tags");
  const map = useActiveMap<MapInf>();
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const npcs = useActive<TLNPC>("npcs");
  const countries = useActive<TLCountry>("countries");
  const formation = useMemo(() => {
    const record = military.find((entry) => entry._id === _id);

    if (!record) return undefined;

    return {
      ...record,
      tags: getAtlasEntityTags("military", record.kind, record.tags),
    };
  }, [military, _id]);
  const formationLabel =
    formation?.kind === "naval"
      ? "Fleet"
      : formation?.kind === "land"
        ? "Regiment"
        : "Formation";
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const content = useMemo(
    () => (formation ? getMilitaryContent(formation) : null),
    [formation],
  );
  const context = useMemo(() => {
    if (!formation) return null;

    return {
      sourceType: "military" as const,
      entity: formation,
      related: { military, tags, npcs, countries },
    };
  }, [formation, military, tags, npcs, countries]);

  useEffect(() => {
    if (_id)
      document
        .querySelector(".Content")
        ?.scrollTo({ top: 0, behavior: "auto" });
    setEditing(false);
    setDeleteOpen(false);
    setError(null);
  }, [_id]);

  async function handleSaveMilitary(
    payload: AtlasPageEditorSavePayload<"military">,
  ) {
    if (!formation || savePending.current) return;
    savePending.current = true;
    setSaving(true);
    setError(null);
    try {
      const contentToSave: AtlasContent = {
        ...payload.content,
        meta: {
          ...payload.content.meta,
          title: payload.entity.name,
          updatedAt: new Date().toISOString(),
        },
      };
      const updatedFormation: TLMilitaryEntity = {
        ...payload.entity,
        content: contentToSave,
      };
      await saveAtlasRelatedUpdates({
        updates: payload.relatedUpdates,
        entity: updatedFormation,
        existingTags: tags,
        add,
        update,
      });
      await update("military", updatedFormation._id, updatedFormation);
      setEditing(false);
    } catch (cause) {
      console.error("Failed to save Military formation Atlas content:", cause);
      setError(
        cause instanceof Error
          ? cause.message
          : "Failed to save Military formation.",
      );
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!formation || savePending.current) return;
    savePending.current = true;
    setSaving(true);
    setError(null);
    try {
      await remove("military", formation._id);
      navigate("/military");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Failed to delete Military formation.",
      );
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  }

  if (activeMapId && !isActiveLoaded("military"))
    return (
      <Container>
        <BookLoader />
      </Container>
    );
  if (!formation || !content || !context)
    return (
      <Container>
        <Alert severity="warning">
          {map?.entityDeletions?.some(
            (entry) => entry.type === "military" && entry.entityId === _id,
          )
            ? "This Military formation was deleted. Reimport will not restore it."
            : "The requested Military formation does not exist in the active map."}
        </Alert>
      </Container>
    );
  if (
    formation.content &&
    (!isAtlasContent(formation.content) ||
      (formation.content.source.type !== "military" &&
        formation.content.source.type !== "note"))
  ) {
    return (
      <Container>
        <Alert severity="error">
          This entity has invalid or differently owned Atlas content. Resolve it
          before editing.
        </Alert>
      </Container>
    );
  }

  return (
    <Container className="ViewPage Military">
      <Dialog
        open={deleteOpen}
        onClose={() => {
          if (!savePending.current) setDeleteOpen(false);
        }}
      >
        <DialogTitle>Delete {formation.name}?</DialogTitle>
        <DialogContent>
          This permanently deletes this {formationLabel.toLowerCase()}. Reimport
          will not restore it. Active NPC relationships will be removed; history
          and Chronicle events will remain. Previously retained Notes with
          unresolved edits will be kept.
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setDeleteOpen(false)}>
            Cancel
          </Button>
          <Button color="error" disabled={saving} onClick={handleDelete}>
            {saving ? "Deleting…" : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
      <div className="contentSubBody">
        <div className="flex-container">
          <div className={`wiki ${editing ? "editing" : ""}`}>
            <main className="content">
              {error ? <Alert severity="error">{error}</Alert> : null}
              {saving ? <p role="status">Saving...</p> : null}
              {editing ? (
                <div inert={saving}>
                  <PageEditor
                    key={formation._id}
                    content={content}
                    adapter={militaryAdapter}
                    context={context}
                    onSave={handleSaveMilitary}
                    onClose={() => {
                      if (!savePending.current) setEditing(false);
                    }}
                  />
                </div>
              ) : (
                <>
                  <div className="atlas-page-actions">
                    <Button
                      type="button"
                      variant="contained"
                      disabled={saving}
                      onClick={() => setEditing(true)}
                    >
                      Edit {formationLabel}
                    </Button>
                    <Button
                      type="button"
                      color="error"
                      disabled={saving}
                      onClick={() => setDeleteOpen(true)}
                    >
                      Delete {formationLabel}
                    </Button>
                  </div>
                  <AtlasView content={content} context={context} />
                </>
              )}
            </main>
          </div>
        </div>
      </div>
    </Container>
  );
}

export default MilitaryView;
