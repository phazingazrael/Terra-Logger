import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Container, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import { useActive, useActiveMap, useDB } from "../../db/DataContext";
import { getAtlasAdapter } from "../../components/atlas/adapters/registry";
import { isAtlasContent } from "../../components/atlas/core/validators";
import { PageEditor } from "../../components/atlas/editor/PageEditor";
import { saveAtlasRelatedUpdates } from "../../components/atlas/editor/entityFields/saveRelatedUpdates";
import { AtlasView } from "../../components/atlas/render/AtlasView";
import BookLoader from "../../components/Util/bookLoader";
import type { TLPointOfInterest, TLNPC, MapInf } from "../../definitions/TerraLogger";
import type { Tag } from "../../definitions/Common";
import type { AtlasContent, AtlasPageEditorSavePayload } from "../../definitions/Atlas";
import "./viewStyles.css";
import { getAtlasEntityTags } from "../../components/Tags/Tags";

function POIView() {
  const { _id } = useParams<{ _id: string }>();
  const { activeMapId, update, add, remove, isActiveLoaded } = useDB();
  const records = useActive<TLPointOfInterest>("pointsOfInterest");
  const tags = useActive<Tag>("tags");
  const map = useActiveMap<MapInf>();
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const npcs = useActive<TLNPC>("npcs");
  const entity = useMemo(() => {
    const record = records.find((entry) => entry._id === _id);
    return record ? { ...record, tags: getAtlasEntityTags("poi", record.marker?.type, record.tags) } : undefined;
  }, [records, _id]);
  const adapter = getAtlasAdapter("poi");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const content = useMemo(() => {
    if (!entity) return null;
    if (isAtlasContent(entity.content) && entity.content.source.type === "poi" &&
      entity.content.source.entityId === entity._id) return entity.content;
    return adapter.createDefaultContent(entity);
  }, [entity, adapter]);
  const context = useMemo(() => entity ? {
    sourceType: "poi" as const, entity,
    related: { pointsOfInterest: records, tags, npcs },
  } : null, [entity, records, tags, npcs]);

  useEffect(() => {
    if (_id) document.querySelector(".Content")?.scrollTo({ top: 0, behavior: "auto" });
    setEditing(false);
    setDeleteOpen(false);
    setError(null);
  }, [_id]);

  async function handleSave(payload: AtlasPageEditorSavePayload<"poi">) {
    if (!entity || savePending.current) return;
    savePending.current = true;
    setSaving(true);
    setError(null);
    try {
      const contentToSave: AtlasContent = {
        ...payload.content,
        meta: { ...payload.content.meta, title: payload.entity.name, updatedAt: new Date().toISOString() },
      };
      const updated: TLPointOfInterest = { ...payload.entity, content: contentToSave };
      await saveAtlasRelatedUpdates({
        updates: payload.relatedUpdates, entity: updated, existingTags: tags, add, update,
      });
      await update("pointsOfInterest", updated._id, updated);
      setEditing(false);
    } catch (cause) {
      console.error("Failed to save Point of Interest Atlas content:", cause);
      setError(cause instanceof Error ? cause.message : "Failed to save Point of Interest.");
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!entity || savePending.current) return;
    savePending.current = true;
    setSaving(true);
    setError(null);
    try {
      await remove("pointsOfInterest", entity._id);
      navigate("/pois");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to delete Point of Interest.");
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  }

  if (activeMapId && !isActiveLoaded("pointsOfInterest")) return <Container><BookLoader /></Container>;
  if (!entity || !content || !context) return <Container><Alert severity="warning">
    {map?.entityDeletions?.some((entry) => entry.type === "poi" && entry.entityId === _id)
      ? "This Point of Interest was deleted. Reimport will not restore it."
      : "The requested Point of Interest does not exist in the active map."}
  </Alert></Container>;
  if (entity.content && (!isAtlasContent(entity.content) ||
    (entity.content.source.type !== "poi" && entity.content.source.type !== "note"))) {
    return <Container><Alert severity="error">This entity has invalid or differently owned Atlas content. Resolve it before editing.</Alert></Container>;
  }

  return (
    <Container className="ViewPage POI">
      <Dialog open={deleteOpen} onClose={() => { if (!savePending.current) setDeleteOpen(false); }}>
        <DialogTitle>Delete {entity.name}?</DialogTitle>
        <DialogContent>
          This permanently deletes this Point of Interest. Reimport will not restore it.
          Active NPC relationships will be removed; history and Chronicle events will remain.
          Previously retained Notes with unresolved edits will be kept.
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setDeleteOpen(false)}>Cancel</Button>
          <Button color="error" disabled={saving} onClick={handleDelete}>{saving ? "Deleting…" : "Delete"}</Button>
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
                  <PageEditor key={entity._id} content={content} adapter={adapter} context={context}
                  onSave={handleSave} onClose={() => { if (!savePending.current) setEditing(false); }} />
                </div>
              ) : (
                <>
                  <div className="atlas-page-actions">
                    <Button type="button" variant="contained" disabled={saving}
                      onClick={() => setEditing(true)}>Edit PoI</Button>
                    <Button type="button" color="error" disabled={saving}
                      onClick={() => setDeleteOpen(true)}>Delete PoI</Button>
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

export default POIView;
