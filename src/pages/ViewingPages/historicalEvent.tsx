import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Container, Typography } from "@mui/material";
import { Link as RouterLink, useParams } from "react-router-dom";
import { useActive, useActiveMap, useDB } from "../../db/DataContext";
import { saveChronicleEvent } from "../../db/eras";
import { historicalEventAdapter } from "../../components/atlas/adapters/historicalEventAdapter";
import { isAtlasContent } from "../../components/atlas/core/validators";
import { PageEditor } from "../../components/atlas/editor/PageEditor";
import { AtlasView } from "../../components/atlas/render/AtlasView";
import BookLoader from "../../components/Util/bookLoader";
import type {
  AtlasContent,
  AtlasPageEditorSavePayload,
} from "../../definitions/Atlas";
import type { TLChronicleEvent, TLMapEra } from "../../definitions/History";
import type {
  TLCity,
  TLCountry,
  TLCulture,
  TLMilitaryEntity,
  TLNPC,
  TLNote,
  TLPointOfInterest,
  TLReligion,
  MapInf,
} from "../../definitions/TerraLogger";
import "./viewStyles.css";

function getHistoricalEventContent(event: TLChronicleEvent): AtlasContent {
  const content =
    isAtlasContent(event.content) &&
    event.content.source.type === "historicalEvent" &&
    event.content.source.entityId === event._id
      ? event.content
      : historicalEventAdapter.createDefaultContent(event);

  // Source replay metadata stays in the persisted Chronicle record. It is not
  // Atlas content, so it must not appear as an editable or viewable section.
  return {
    ...content,
    sections: content.sections.filter(
      (section) =>
        !section.blocks.some(
          (block) =>
            block.type === "historicalEventSource" ||
            block.binding?.resolver === "historicalEvent.source",
        ),
    ),
  };
}

export default function HistoricalEventView() {
  const { _id } = useParams<{ _id: string }>();
  const { activeMapId, isActiveLoaded } = useDB();
  const map = useActiveMap<MapInf>();
  const events = useActive<TLChronicleEvent>("chronicleEvents");
  const eras = useActive<TLMapEra>("eras");
  const cities = useActive<TLCity>("cities");
  const countries = useActive<TLCountry>("countries");
  const cultures = useActive<TLCulture>("cultures");
  const religions = useActive<TLReligion>("religions");
  const notes = useActive<TLNote>("notes");
  const npcs = useActive<TLNPC>("npcs");
  const pointsOfInterest = useActive<TLPointOfInterest>("pointsOfInterest");
  const military = useActive<TLMilitaryEntity>("military");
  const event = useMemo(
    () => events.find((record) => record._id === _id),
    [events, _id],
  );
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const content = useMemo(
    () => (event ? getHistoricalEventContent(event) : null),
    [event],
  );
  const context = useMemo(
    () =>
      event
        ? {
            sourceType: "historicalEvent" as const,
            entity: event,
            related: {
              chronicleEvents: events,
              eras,
              cities,
              countries,
              cultures,
              religions,
              notes,
              npcs,
              pointsOfInterest,
              military,
            },
          }
        : null,
    [
      event,
      events,
      eras,
      cities,
      countries,
      cultures,
      religions,
      notes,
      npcs,
      pointsOfInterest,
      military,
    ],
  );

  useEffect(() => {
    setEditing(false);
    setError(null);
    if (_id)
      document
        .querySelector(".Content")
        ?.scrollTo({ top: 0, behavior: "auto" });
  }, [_id]);

  async function handleSaveHistoricalEvent(
    payload: AtlasPageEditorSavePayload<"historicalEvent">,
  ) {
    if (!event || !map || pending.current) return;
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      const edits = (payload.relatedUpdates ?? []).flatMap((update) =>
        update.action === "update" && update.store === "chronicleEvents"
          ? [update.value]
          : [],
      );
      if (
        edits.length > 1 ||
        edits.some((edit) => edit.before._id !== event._id)
      ) {
        throw new Error(
          "A Historical Event page can only save changes to its own event.",
        );
      }
      const contentToSave: AtlasContent = {
        ...payload.content,
        source: {
          type: "historicalEvent",
          entityId: event._id,
          mapId: map.mapId,
        },
        meta: {
          ...payload.content.meta,
          title: payload.entity.name,
          updatedAt: new Date().toISOString(),
        },
      };
      const edited = edits[0];
      const battle =
        edited?.after.battle === undefined
          ? payload.entity.battle
          : { ...event.battle, ...edited.after.battle };
      await saveChronicleEvent(
        map.mapId,
        {
          ...event,
          ...payload.entity,
          ...(edited?.after ?? {}),
          battle,
          content: contentToSave,
          deleted: edited?.removed ?? event.deleted,
        },
        event,
      );
      setEditing(false);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Failed to save this Historical Event.",
      );
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  if (activeMapId && !isActiveLoaded("chronicleEvents"))
    return (
      <Container>
        <BookLoader />
      </Container>
    );
  if (!event || !content || !context)
    return (
      <Container>
        <Alert severity="warning">
          The requested Historical Event does not exist in the active map.
        </Alert>
      </Container>
    );
  if (event.deleted || event.source?.deleted)
    return (
      <Container>
        <Alert severity="info">
          This Historical Event was removed from the active Chronicle.
        </Alert>
      </Container>
    );

  return (
    <Container className="ViewPage HistoricalEvent">
      <div className="contentSubBody">
        <div className="flex-container">
          <div className={`wiki ${editing ? "editing" : ""}`}>
            <main className="content">
              <div className="atlas-page-actions">
                {!editing ? (
                  <Button
                    component={RouterLink}
                    to="/eras?tab=events"
                    disabled={saving}
                  >
                    All Historical Events
                  </Button>
                ) : null}
                {!editing ? (
                  <Button
                    variant="contained"
                    disabled={saving}
                    onClick={() => setEditing(true)}
                  >
                    Edit Historical Event
                  </Button>
                ) : null}
              </div>
              {error ? <Alert severity="error">{error}</Alert> : null}
              {saving ? <Typography role="status">Saving...</Typography> : null}
              {editing ? (
                <PageEditor
                  key={event._id}
                  content={content}
                  adapter={historicalEventAdapter}
                  context={context}
                  onSave={(payload) => {
                    void handleSaveHistoricalEvent(payload);
                  }}
                  onClose={() => {
                    if (!pending.current) setEditing(false);
                  }}
                />
              ) : (
                <AtlasView content={content} context={context} />
              )}
            </main>
          </div>
        </div>
      </div>
    </Container>
  );
}
