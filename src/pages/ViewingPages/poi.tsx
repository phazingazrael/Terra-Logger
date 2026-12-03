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
import { poiAdapter } from "../../components/atlas/adapters/poiAdapter";
import { isAtlasContent } from "../../components/atlas/core/validators";
import { PageEditor } from "../../components/atlas/editor/PageEditor";
import { saveAtlasRelatedUpdates } from "../../components/atlas/editor/entityFields/saveRelatedUpdates";
import { AtlasView } from "../../components/atlas/render/AtlasView";
import BookLoader from "../../components/Util/bookLoader";
import type {
  TLPointOfInterest,
  TLNPC,
  MapInf,
} from "../../definitions/TerraLogger";
import type { Tag } from "../../definitions/Common";
import type {
  AtlasContent,
  AtlasPageEditorSavePayload,
} from "../../definitions/Atlas";
import "./viewStyles.css";
import { getAtlasEntityTags } from "../../components/Tags/Tags";

function getPointOfInterestContent(pointOfInterest: TLPointOfInterest) {
  if (
    isAtlasContent(pointOfInterest.content) &&
    pointOfInterest.content.source.type === "poi" &&
    pointOfInterest.content.source.entityId === pointOfInterest._id
  ) {
    return pointOfInterest.content;
  }

  return poiAdapter.createDefaultContent(pointOfInterest);
}

function POIView() {
  const { _id } = useParams<{ _id: string }>();
  const { activeMapId, update, add, remove, isActiveLoaded } = useDB();
  const pointsOfInterest = useActive<TLPointOfInterest>("pointsOfInterest");
  const tags = useActive<Tag>("tags");
  const map = useActiveMap<MapInf>();
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const npcs = useActive<TLNPC>("npcs");
  const pointOfInterest = useMemo(() => {
    const record = pointsOfInterest.find((entry) => entry._id === _id);

    if (!record) return undefined;

    return {
      ...record,
      tags: getAtlasEntityTags("poi", record.marker?.type, record.tags),
    };
  }, [pointsOfInterest, _id]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const savePending = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const content = useMemo(
    () => (pointOfInterest ? getPointOfInterestContent(pointOfInterest) : null),
    [pointOfInterest],
  );
  const context = useMemo(() => {
    if (!pointOfInterest) return null;

    return {
      sourceType: "poi" as const,
      entity: pointOfInterest,
      related: { pointsOfInterest, tags, npcs },
    };
  }, [pointOfInterest, pointsOfInterest, tags, npcs]);

  useEffect(() => {
    if (_id)
      document
        .querySelector(".Content")
        ?.scrollTo({ top: 0, behavior: "auto" });
    setEditing(false);
    setDeleteOpen(false);
    setError(null);
  }, [_id]);

  async function handleSavePointOfInterest(
    payload: AtlasPageEditorSavePayload<"poi">,
  ) {
    if (!pointOfInterest || savePending.current) return;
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
      const updatedPointOfInterest: TLPointOfInterest = {
        ...payload.entity,
        content: contentToSave,
      };
      await saveAtlasRelatedUpdates({
        updates: payload.relatedUpdates,
        entity: updatedPointOfInterest,
        existingTags: tags,
        add,
        update,
      });
      await update(
        "pointsOfInterest",
        updatedPointOfInterest._id,
        updatedPointOfInterest,
      );
      setEditing(false);
    } catch (cause) {
      console.error("Failed to save Point of Interest Atlas content:", cause);
      setError(
        cause instanceof Error
          ? cause.message
          : "Failed to save Point of Interest.",
      );
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!pointOfInterest || savePending.current) return;
    savePending.current = true;
    setSaving(true);
    setError(null);
    try {
      await remove("pointsOfInterest", pointOfInterest._id);
      navigate("/pois");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Failed to delete Point of Interest.",
      );
    } finally {
      savePending.current = false;
      setSaving(false);
    }
  }

  if (activeMapId && !isActiveLoaded("pointsOfInterest"))
    return (
      <Container>
        <BookLoader />
      </Container>
    );
  if (!pointOfInterest || !content || !context)
    return (
      <Container>
        <Alert severity="warning">
          {map?.entityDeletions?.some(
            (entry) => entry.type === "poi" && entry.entityId === _id,
          )
            ? "This Point of Interest was deleted. Reimport will not restore it."
            : "The requested Point of Interest does not exist in the active map."}
        </Alert>
      </Container>
    );
  if (
    pointOfInterest.content &&
    (!isAtlasContent(pointOfInterest.content) ||
      (pointOfInterest.content.source.type !== "poi" &&
        pointOfInterest.content.source.type !== "note"))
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
    <Container className="ViewPage POI">
      <Dialog
        open={deleteOpen}
        onClose={() => {
          if (!savePending.current) setDeleteOpen(false);
        }}
      >
        <DialogTitle>Delete {pointOfInterest.name}?</DialogTitle>
        <DialogContent>
          This permanently deletes this Point of Interest. Reimport will not
          restore it. Active NPC relationships will be removed; history and
          Chronicle events will remain. Previously retained Notes with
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
                    key={pointOfInterest._id}
                    content={content}
                    adapter={poiAdapter}
                    context={context}
                    onSave={handleSavePointOfInterest}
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
                      Edit PoI
                    </Button>
                    <Button
                      type="button"
                      color="error"
                      disabled={saving}
                      onClick={() => setDeleteOpen(true)}
                    >
                      Delete PoI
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

export default POIView;
