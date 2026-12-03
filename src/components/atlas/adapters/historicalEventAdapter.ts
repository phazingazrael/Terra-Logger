import type { AtlasAdapter, AtlasContent } from "../../../definitions/Atlas";
import type { TLChronicleEvent } from "../../../definitions/History";
import {
  clear,
  computedBlock,
  createContentShell,
  descriptionBlock,
  entitySection,
  richTextBlock,
  sectionPreset,
} from "../core/presets";
import { commonBlockPresets, commonSectionPresets } from "./shared";

function createHistoricalEventContent(
  historicalEvent: TLChronicleEvent,
): AtlasContent {
  return createContentShell({
    sourceType: "historicalEvent",
    entityId: historicalEvent._id,
    mapId: historicalEvent.mapId,
    title: historicalEvent.name,
    sections: [
      entitySection(
        "Header",
        "section header",
        [
          computedBlock(
            "historicalEventHeader",
            "Historical Event",
            "historicalEvent.header",
          ),
        ],
        { ...clear, wrapper: { ...clear.wrapper, gridSpan: "full" } },
      ),
      entitySection(
        "Overview",
        "section description",
        [descriptionBlock("Event description")],
        { wrapper: { gridSpan: "full" } },
      ),
      entitySection("Chronology", "section event-chronology", [
        computedBlock(
          "historicalEventChronology",
          "Chronology",
          "historicalEvent.chronology",
        ),
      ]),
      entitySection("Participants & Impact", "section event-references", [
        computedBlock(
          "historicalEventReferences",
          "Participants & Impact",
          "historicalEvent.references",
        ),
      ]),
      sectionPreset("Notes", "section editor-notes", [richTextBlock("")]),
    ],
  });
}

export const historicalEventAdapter: AtlasAdapter<"historicalEvent"> = {
  sourceType: "historicalEvent",
  label: "Historical Event",
  defaultLayout: "content-grid",
  resizableSectionClasses: [
    "event-chronology",
    "event-references",
    "editor-notes",
    "freeform",
    "details",
  ],
  getEntityId: (historicalEvent) => historicalEvent._id,
  getEntityTitle: (historicalEvent) => historicalEvent.name,
  createDefaultContent: createHistoricalEventContent,
  sectionPresets: commonSectionPresets<"historicalEvent">(),
  blockPresets: commonBlockPresets<"historicalEvent">(),
};
