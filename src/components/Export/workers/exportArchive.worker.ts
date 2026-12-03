/// <reference lib="webworker" />

import { errorDetails } from "../../Util/errorDetails";
import { eraTimelineEvents } from "../../HistoryGenerator/eras/eraEvents";

import type { ZipEntry } from "../../../definitions/Export";
import { remapPathsForBOTI } from "../BotiUtils";
import { renderMarkdownFiles } from "../renderMarkdownFiles";
import {
  assertUniqueExportPaths,
  createMergedZipBlob,
  createZipBlob,
} from "../zipUtils";
import type {
  ExportArchiveRequest,
  ExportArchiveResponse,
} from "./exportArchiveTypes";

function post(message: ExportArchiveResponse): void {
  self.postMessage(message);
}

function renderWorkCount(request: ExportArchiveRequest): number {
  const selected = new Set(request.selectedExports);
  const count = (selection: string, records: readonly unknown[] | undefined) =>
    selected.has(selection) ? (records?.length ?? 0) : 0;
  const documents =
    Number(selected.has("Map")) +
    count("Cities", request.data.Cities) +
    count("Countries", request.data.Countries) +
    count("Cultures", request.data.Cultures) +
    count("Points of Interest", request.data.PointsOfInterest) +
    count("Military", request.data.Military) +
    count("Notes", request.data.Notes) +
    count("Religions", request.data.Religions) +
    count("NPCs", request.data.NPCs) +
    count("Eras", request.data.Eras) +
    count("Historical Events", request.data.ChronicleEvents) +
    count("Developmental Eras", request.data.DevelopmentalEras);
  return Math.max(1, documents * 2 + Number(selected.has("NPCs")));
}

self.onmessage = async (event: MessageEvent<ExportArchiveRequest>) => {
  const request = event.data;

  if (request.type !== "export") return;

  let context = "Rendering markdown and SVG files";
  try {
    post({
      id: request.id,
      type: "progress",
      message: "Rendering markdown and SVG files...",
      percent: 25,
    });

    const warnings: string[] = [];
    const totalRenderWork = renderWorkCount(request);
    let completedRenderWork = 0;
    let reportedRenderPercent = 25;
    let files = renderMarkdownFiles(
      request.data,
      request.templates,
      request.renderOptions,
      request.selectedExports,
      (item) => {
        context = `Rendering ${item}`;
        if (item.startsWith("WARNING:")) warnings.push(item);
        completedRenderWork += 1;
        const percent = Math.min(
          74,
          25 + Math.floor((completedRenderWork / totalRenderWork) * 50),
        );
        if (percent > reportedRenderPercent) {
          reportedRenderPercent = percent;
          post({
            id: request.id,
            type: "progress",
            message: "Rendering markdown and SVG files...",
            percent,
          });
        }
      },
      request.icons.paths,
    );

    files.push(...request.icons.files);
    context = "Mapping archive paths";
    if (request.isBOTI) {
      files = remapPathsForBOTI(files);
    }

    assertUniqueExportPaths(files);
    const details = [...warnings, ...files.map((file) => `FILE: ${file.path}`)];
    for (const [selection, records] of [
      ["Points of Interest", request.data.PointsOfInterest ?? []],
      ["Military", request.data.Military ?? []],
    ] as const) {
      if (request.selectedExports.includes(selection))
        details.push(
          `${selection}: ${records.length} first-class Atlas entities selected.`,
        );
    }
    if (request.selectedExports.includes("Historical Events")) {
      const events = (request.data.ChronicleEvents ?? []).filter(
        (event) => !event.deleted && !event.source?.deleted,
      );
      details.push(
        `Historical Events: ${events.length} shared Chronicle records selected; ${events.filter((event) => event.origin?.kind === "npc-history").length} promoted from NPC history.`,
      );
    }
    const mermaidBlocks = files.reduce(
      (sum, file) =>
        sum +
        (typeof file.content === "string"
          ? (file.content.match(/^[ \t]*(?:>[ \t]*)*```mermaid[ \t]*$/gm)
              ?.length ?? 0)
          : 0),
      0,
    );
    details.push(
      `Mermaid blocks generated: ${mermaidBlocks}; rendering in Obsidian has not been verified.`,
    );
    if (request.selectedExports.includes("Eras")) {
      const npcs = new Map(
        (request.data.NPCs ?? []).map((npc) => [
          npc._id,
          new Set((npc.history ?? []).map((entry) => entry.id)),
        ]),
      );
      for (const era of request.data.Eras ?? []) {
        const currentYear =
          request.data.Eras.find(
            (item) => item.mapId === era.mapId && item.status === "current",
          )?.timelineEndYear ?? era.timelineEndYear;
        const events = eraTimelineEvents(
          era,
          request.data.ChronicleEvents ?? [],
          currentYear,
        );
        details.push(
          `Era ${era.name} (${era._id}): ${era.status}, ${events.length} notable events, ${events.reduce((sum, event) => sum + (event.npcHistory?.length ?? 0), 0)} NPC history links.`,
        );
        const importedIds = new Set(
          (request.data.ChronicleEvents ?? [])
            .filter((event) => event.mapId === era.mapId && event.source)
            .map((event) => event._id),
        );
        details.push(
          `Era ${era._id}: ${events.filter((item) => importedIds.has(item.id)).length} imported Chronicle event placements; spanning events may appear in multiple Eras.`,
        );
        for (const event of events)
          for (const link of event.npcHistory ?? []) {
            if (!npcs.get(link.npcId)?.has(link.entryId))
              details.push(
                `WARNING: Missing NPC history source: era ${era._id}, event ${event.id}, NPC ${link.npcId}, entry ${link.entryId}.`,
              );
          }
      }
    }
    if (request.selectedExports.includes("Developmental Eras")) {
      const eras = request.data.DevelopmentalEras ?? [];
      details.push(
        `Developmental eras: ${eras.length}; active: ${eras.filter((era) => era.active).length}; placements: ${eras.reduce((sum, era) => sum + era.placements.length, 0)}.`,
      );
      for (const era of eras) {
        details.push(
          `Developmental era ${era.name} (${era._id}): threshold ${era.level}, ${era.active ? "active" : "inactive"}, ${era.placements.length} placements (${era.placements.filter((placement) => placement.estimated).length} estimated).`,
        );
      }
    }
    context = "Creating ZIP archive";
    post({
      id: request.id,
      type: "progress",
      details,
      message: `Rendered ${files.length} files. Creating ZIP archive...`,
      percent: 75,
    });

    const blob = request.isBOTI
      ? await createMergedZipBlob(
          request.botiBaseZipPath,
          files.map((file): ZipEntry => ({ ...file })),
          (percent, currentFile) => {
            context = `Merging BOTI vault ZIP: ${currentFile ?? "compression"}`;
            post({
              id: request.id,
              type: "progress",
              message: "Merging BOTI vault ZIP...",
              percent: 75 + Math.round(percent * 0.24),
              currentFile,
            });
          },
          (message) => {
            context = message;
            post({
              id: request.id,
              type: "progress",
              message,
              details: [message],
            });
          },
        )
      : await createZipBlob(files, (percent, currentFile) => {
          context = `Creating ZIP archive: ${currentFile ?? "compression"}`;
          post({
            id: request.id,
            type: "progress",
            message: "Creating ZIP archive...",
            percent: 75 + Math.round(percent * 0.24),
            currentFile,
          });
        });

    post({
      id: request.id,
      type: "progress",
      message: "Archive ready. Preparing download...",
      percent: 100,
    });
    post({
      id: request.id,
      type: "success",
      blob,
      fileCount: files.length,
      finalZipName: request.finalZipName,
    });
  } catch (error) {
    post({
      id: request.id,
      type: "error",
      error: errorDetails(
        Object.assign(new Error(`${context} failed.`), { cause: error }),
      ),
    });
  }
};
