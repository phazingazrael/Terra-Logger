import {
  Alert,
  AlertTitle,
  Button,
  Checkbox,
  Divider,
  FormControlLabel,
  FormGroup,
  Stack,
  Typography,
} from "@mui/material";
import { useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { type Id, toast } from "react-toastify";
import type { MapDatabaseStore } from "../../db/connections/mapsDatabase";
import { useDB } from "../../db/DataContext";
import { refreshImportedDevelopmentalEras } from "../../db/eras";
import {
  getNPCPopulationSnapshot,
  saveNPCPopulation,
  queryDataFromStore,
  saveImportedMapRecords,
} from "../../db/interactions";
import type { AppInfo } from "../../definitions/AppInfo";
import type { Context } from "../../definitions/Common";
import type { TLNPC } from "../../definitions/TerraLogger";
import type { TLMapEra } from "../../definitions/History";
import type { TLMapInfo } from "../../definitions/TerraLogger";
import {
  generateMilitaryLeadership,
  generateNPCPopulation,
} from "../NPC/population/generatePopulation";
import { generateAndPersistNPCHistory } from "../NPC/history/generation";
import type { MapInf } from "../../definitions/TerraLogger";
import mutateData, { type MutateProgressHandler } from "./Mutate";
import { DEFAULT_SUPPORTING_NPC_CATEGORY_IDS } from "../NPC/population/supportingCategories";
import {
  addUploadIssue,
  createMapUploadDiagnostics,
  downloadMapUploadDiagnostics,
  finishMapUploadDiagnostics,
  mergeMapEntities,
  recordUploadError,
  summarizeGeneratedNPCs,
  summarizeUploadIssues,
  uploadPhase,
  type MapImportSummary,
  type MapUploadDiagnostics,
  type MapUploadGenerationOptions,
  type ReimportEntities,
} from "./utils";
import { parseLoadedData } from "./Parse";
import { runMapImportWorker } from "./workers/mapImportClient";
import type { MapImportWorkerResult } from "./workers/mapImportTypes";
import GuidedMapImportDialog, {
  type GuidedImportProgress,
  type GuidedMapImportSession,
  type GuidedNPCImportOptions,
} from "./GuidedMapImportDialog";

import "./UploadMap.css";
import "react-toastify/dist/ReactToastify.css";

export type MapImportMode =
  | { kind: "create" }
  | { kind: "update"; expectedMapId: string };

export type { MapImportSummary } from "./utils";

const DEFAULT_GUIDED_NPC_OPTIONS: GuidedNPCImportOptions = {
  generateNPCs: false,
  useImportedNameBases: false,
  limitNPCsToEraYear: false,
  minimumSupportingNPCsPerCategory: 1,
  maximumSupportingNPCsPerCategory: 1,
  supportingCategoryIds: [...DEFAULT_SUPPORTING_NPC_CATEGORY_IDS],
};

const GUIDED_IMPORT_ENTITY_COUNTS = [
  { label: "Cities", source: "Cities" },
  { label: "Countries", source: "Countries" },
  { label: "Cultures", source: "Cultures" },
  { label: "Religions", source: "Religions" },
  { label: "Points of Interest", source: "Present Points of Interest" },
  { label: "Military", source: "Present Military entities" },
  { label: "Notes", source: "Notes" },
  { label: "Name Bases", source: "Name Bases" },
  { label: "Eras", source: "Eras" },
  { label: "Developmental eras", source: "Developmental eras" },
] as const;

const GUIDED_NPC_COUNT_LABELS = ["New NPCs generated"] as const;

function guidedImportPhase(diagnostics: MapUploadDiagnostics): string {
  const phase = diagnostics.phases[diagnostics.phases.length - 1]?.name ?? "";

  if (phase.startsWith("Reading map") || phase.startsWith("Worker:")) {
    return "Reading map";
  }

  if (phase.startsWith("Validating") || phase.startsWith("Parsing map")) {
    return "Preparing map";
  }

  if (
    phase.startsWith("Loading existing") ||
    phase.startsWith("Converting") ||
    phase.startsWith("Preparing database")
  ) {
    return "Preparing Atlas records";
  }

  if (phase.startsWith("Saving map transaction")) return "Saving map";

  if (
    phase.startsWith("Saving developmental") ||
    phase.startsWith("Reading final Era")
  ) {
    return "Preparing history";
  }

  if (
    phase.startsWith("Reading completed map") ||
    phase.startsWith("NPC Population") ||
    phase.startsWith("Military leadership") ||
    phase.startsWith("Saving NPC population")
  ) {
    return "Generating NPCs";
  }

  if (phase.startsWith("NPC History")) return "Creating NPC history";

  if (phase.startsWith("Finalizing") || phase.startsWith("Presenting")) {
    return "Finalizing import";
  }

  return "Preparing map";
}

function withBase(pathLike: string) {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");
  const rel = String(pathLike).replace(/^\/+/, "");
  return `${base}/${rel}`;
}

const DEMO_MAP_PATH = "demo/demo.map";

function clampToastProgress(percent: number): number {
  return Math.max(0, Math.min(1, percent / 100));
}

function getUploadItemName(item: unknown, fallback: string): string {
  if (!item || typeof item !== "object") {
    return fallback;
  }

  const record = item as {
    name?: unknown;
    title?: unknown;
    id?: unknown;
    i?: unknown;
  };

  return String(
    record.name ?? record.title ?? record.id ?? record.i ?? fallback,
  );
}

function trimImportedStrings<T>(value: T): T {
  if (typeof value === "string") {
    return value.trim() as T;
  }

  if (Array.isArray(value)) {
    return value.map((item) => trimImportedStrings(item)) as T;
  }

  if (value && typeof value === "object") {
    const entries = Object.entries(value).map(([key, nestedValue]) => [
      key,
      trimImportedStrings(nestedValue),
    ]);

    return Object.fromEntries(entries) as T;
  }

  return value;
}

function isMapFile(file: File): boolean {
  return file.name.toLowerCase().endsWith(".map");
}

type UploadMapProps = {
  mode?: MapImportMode;
  onComplete?: () => void | Promise<void>;
  showDemoButton?: boolean;
};

function UploadMap({
  mode = { kind: "create" },
  onComplete,
  showDemoButton = true,
}: UploadMapProps) {
  const { setActive } = useDB();
  const [app] = useState<AppInfo | null>(null);
  const [isLoading, setLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDraggingFile, setDraggingFile] = useState(false);
  const [downloadLogs, setDownloadLogs] = useState(false);
  const [lastDiagnostics, setLastDiagnostics] =
    useState<MapUploadDiagnostics | null>(null);
  const [guidedImport, setGuidedImport] =
    useState<GuidedMapImportSession | null>(null);
  const [guidedNPCOptions, setGuidedNPCOptions] =
    useState<GuidedNPCImportOptions>(DEFAULT_GUIDED_NPC_OPTIONS);
  const [isOpeningMap, setOpeningMap] = useState(false);

  const { reloadMapsList } = useOutletContext<Context>();

  const OLDEST_SUPPORTED_VERSION = "1.105.15";
  const afmgMin = "1.105.15";
  const currentVersion = app?.application?.afmgVer ?? OLDEST_SUPPORTED_VERSION;

  const uploadToastIdRef = useRef<Id | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const generationResolverRef = useRef<
    ((options: GuidedNPCImportOptions) => void) | undefined
  >(undefined);
  const diagnosticsRef = useRef<MapUploadDiagnostics | null>(null);

  function updateGuidedImportProgress(): void {
    const diagnostics = diagnosticsRef.current;
    if (!diagnostics) return;

    const progress: GuidedImportProgress = {
      phase: guidedImportPhase(diagnostics),
      imported: GUIDED_IMPORT_ENTITY_COUNTS.flatMap(({ label, source }) => {
        const count = diagnostics.counts[source];
        return count === undefined ? [] : [{ label, count }];
      }),
      generatedNPCs: GUIDED_NPC_COUNT_LABELS.flatMap((label) => {
        const count = diagnostics.counts[label];
        return count === undefined || count === 0
          ? []
          : [{ label: "NPCs", count }];
      }),
    };

    setGuidedImport((current) =>
      current?.stage === "loading" ? { ...current, progress } : current,
    );
  }

  function startUploadToast(message = "Starting map upload..."): Id {
    const existingId = uploadToastIdRef.current;

    if (existingId !== null && toast.isActive(existingId)) {
      toast.dismiss(existingId);
    }

    const newId = toast.loading(message, {
      autoClose: false,
      closeOnClick: false,
      closeButton: false,
      draggable: false,
      progress: 0,
    });

    uploadToastIdRef.current = newId;
    return newId;
  }

  function getOrStartUploadToast(message: string): Id {
    const existingId = uploadToastIdRef.current;

    if (existingId !== null && toast.isActive(existingId)) {
      return existingId;
    }

    return startUploadToast(message);
  }

  function updateUploadToast(message: string, percent?: number) {
    const toastId = getOrStartUploadToast(message);

    toast.update(toastId, {
      render: message,
      type: "info",
      isLoading: true,
      autoClose: false,
      closeOnClick: false,
      closeButton: false,
      draggable: false,
      progress: percent == null ? undefined : clampToastProgress(percent),
    });

    setGuidedImport((current) =>
      current?.stage === "loading"
        ? {
            ...current,
            status: diagnosticsRef.current
              ? guidedImportPhase(diagnosticsRef.current)
              : message,
            percent: percent ?? current.percent,
          }
        : current,
    );
    updateGuidedImportProgress();
  }

  function finishUploadToast(
    message = "Map upload complete.",
    type: "success" | "warning" = "success",
  ) {
    const existingId = uploadToastIdRef.current;

    if (existingId === null || !toast.isActive(existingId)) {
      uploadToastIdRef.current = toast(message, {
        type,
        autoClose: 10000,
      });
      return;
    }

    toast.update(existingId, {
      render: message,
      type,
      isLoading: false,
      autoClose: 60000,
      closeOnClick: true,
      closeButton: true,
      draggable: true,
      progress: undefined,
    });

    uploadToastIdRef.current = null;
  }

  function failUploadToast(message: string) {
    const existingId = uploadToastIdRef.current;

    if (existingId === null || !toast.isActive(existingId)) {
      toast.error(message);
      return;
    }

    toast.update(existingId, {
      render: message,
      type: "error",
      isLoading: false,
      autoClose: 15000,
      closeOnClick: true,
      closeButton: true,
      draggable: true,
      progress: undefined,
    });

    uploadToastIdRef.current = null;
  }

  const reportUploadProgress: MutateProgressHandler = (progress) => {
    updateUploadToast(progress.message, progress.percent);
  };

  function currentGenerationOptions(): MapUploadGenerationOptions {
    return {
      generateNPCs: false,
      downloadLogs,
      useImportedNameBases: false,
      limitNPCsToEraYear: false,
      minimumSupportingNPCsPerCategory:
        DEFAULT_GUIDED_NPC_OPTIONS.minimumSupportingNPCsPerCategory,
      maximumSupportingNPCsPerCategory:
        DEFAULT_GUIDED_NPC_OPTIONS.maximumSupportingNPCsPerCategory,
      supportingCategoryIds: [
        ...DEFAULT_GUIDED_NPC_OPTIONS.supportingCategoryIds,
      ],
    };
  }

  function beginGuidedImport(fileName: string, isDemo: boolean): void {
    const status = isDemo ? "Fetching demo map..." : `Reading ${fileName}...`;

    setGuidedNPCOptions({
      ...DEFAULT_GUIDED_NPC_OPTIONS,
      supportingCategoryIds: [
        ...DEFAULT_GUIDED_NPC_OPTIONS.supportingCategoryIds,
      ],
    });
    setGuidedImport({
      fileName,
      isDemo,
      stage: "loading",
      status,
      percent: 0,
    });
  }

  function requestNPCGenerationOptions(
    context: Pick<
      GuidedMapImportSession,
      "mapName" | "eraName" | "eraYear" | "isDemo" | "nameBaseCount"
    >,
  ): Promise<GuidedNPCImportOptions> {
    return new Promise((resolve) => {
      generationResolverRef.current = resolve;
      setGuidedImport((current) =>
        current
          ? {
              ...current,
              ...context,
              stage: "npc-options",
              status: "Choose NPC generation options.",
              percent: 76,
            }
          : current,
      );
    });
  }

  function continueNPCGeneration(options: GuidedNPCImportOptions): void {
    const minimumSupportingNPCsPerCategory = Math.max(
      0,
      Math.min(100, Math.floor(options.minimumSupportingNPCsPerCategory || 0)),
    );
    const maximumSupportingNPCsPerCategory = Math.max(
      minimumSupportingNPCsPerCategory,
      Math.min(100, Math.floor(options.maximumSupportingNPCsPerCategory || 0)),
    );
    const selectedOptions = {
      ...options,
      limitNPCsToEraYear:
        options.generateNPCs && guidedImport?.isDemo
          ? true
          : options.limitNPCsToEraYear,
      minimumSupportingNPCsPerCategory,
      maximumSupportingNPCsPerCategory,
    };

    setGuidedNPCOptions(selectedOptions);
    generationResolverRef.current?.(selectedOptions);
    generationResolverRef.current = undefined;
    setGuidedImport((current) =>
      current
        ? {
            ...current,
            stage: "loading",
            status: selectedOptions.generateNPCs
              ? "Preparing NPC generation..."
              : "Skipping NPC generation...",
            percent: 76,
          }
        : current,
    );
  }

  type ImportMapFileOptions = {
    mode?: MapImportMode;
    initialMessage?: string;
    diagnostics?: MapUploadDiagnostics;
    isDemo?: boolean;
  };

  async function importMapFile(file: File, options: ImportMapFileOptions = {}) {
    const importMode = options.mode ?? mode;
    const generation = currentGenerationOptions();
    const diagnostics =
      options.diagnostics ??
      createMapUploadDiagnostics({
        fileName: file.name,
        mode: importMode.kind,
        options: generation,
      });

    diagnosticsRef.current = diagnostics;
    diagnostics.fileSize = file.size;
    uploadPhase(diagnostics, "Reading map");
    updateGuidedImportProgress();
    try {
      startUploadToast(options.initialMessage ?? `Reading ${file.name}...`);

      const result = await runMapImportWorker(file, {
        currentVersion,
        oldestSupportedVersion: OLDEST_SUPPORTED_VERSION,
        onProgress: (progress) => {
          uploadPhase(
            diagnostics,
            `Worker: ${progress.phase}`,
            progress.message,
          );
          updateUploadToast(
            progress.message,
            progress.percent == null
              ? undefined
              : Math.min(20, Math.round(progress.percent * 0.2)),
          );
        },
      });

      diagnostics.version = result.version;
      diagnostics.mapId = result.identity.mapId;
      diagnostics.counts["Map sections"] = result.mapFile.length;
      uploadPhase(diagnostics, "Validating map identity");
      if (
        importMode.kind === "update" &&
        result.identity.mapId !== importMode.expectedMapId
      ) {
        throw new Error(
          `Wrong map file selected. Expected ${importMode.expectedMapId}, got ${result.identity.mapId}.`,
        );
      }

      await handleLoadedWorkerResult(
        result,
        importMode,
        generation,
        diagnostics,
        options.isDemo ?? false,
      );
    } catch (error) {
      const failure = diagnostics.committed
        ? Object.assign(
            new Error(
              "The base map was saved, but post-import processing failed. Download the diagnostics, then refresh the map list before retrying.",
            ),
            { cause: error },
          )
        : error;
      recordUploadError(diagnostics, failure);
      throw failure;
    } finally {
      finishMapUploadDiagnostics(diagnostics);
      setLastDiagnostics(diagnostics);
      console.info("Map upload diagnostics", diagnostics);
      if (generation.downloadLogs) {
        try {
          downloadMapUploadDiagnostics(diagnostics);
        } catch (error) {
          console.error("Could not download upload diagnostics", error);
        }
      }
      diagnosticsRef.current = null;
    }
  }

  async function handleLoadedWorkerResult(
    result: MapImportWorkerResult,
    importMode: MapImportMode,
    generation: MapUploadGenerationOptions,
    diagnostics: MapUploadDiagnostics,
    isDemo: boolean,
  ) {
    const { mapFile, mapVersion, versionString, validation } = result;
    const { isUpdated, isNewer, isInvalid, isAncient, isOutdated } = validation;

    uploadPhase(diagnostics, "Validating map version");
    updateGuidedImportProgress();
    if (isInvalid) {
      throw new Error("Invalid map file. Please upload a valid map file.");
    }

    if (isAncient) {
      throw new Error(
        `The map version you are trying to load (${mapVersion}) is too old. Please upload a newer map file.`,
      );
    }

    if (!(isNewer || isUpdated || isOutdated)) {
      throw new Error("Map version could not be validated.");
    }

    updateUploadToast("Parsing map data...", 25);

    uploadPhase(diagnostics, "Parsing map sections");
    updateGuidedImportProgress();
    const parsedMap = await parseLoadedData(mapFile);
    const sourceEvents = parsedMap.parsedMap.chronicle ?? [];
    diagnostics.counts["Chronicle source events retained"] =
      sourceEvents.length;
    diagnostics.counts["Chronicle source notes retained"] = sourceEvents.filter(
      (event) => event.note,
    ).length;
    diagnostics.counts["Chronicle source battles retained"] =
      sourceEvents.filter((event) => event.type === "battle").length;
    diagnostics.counts["Chronicle source replays retained"] =
      sourceEvents.filter((event) => event.replay !== undefined).length;
    updateGuidedImportProgress();
    for (const message of parsedMap.chronicleIssues) {
      addUploadIssue(diagnostics, {
        severity: "warning",
        phase: "Chronicle source",
        message,
        continued: true,
      });
    }
    for (const message of parsedMap.renderingIssues) {
      addUploadIssue(diagnostics, {
        severity: "warning",
        phase: "SVG restoration",
        message,
        continued: true,
      });
    }

    const summary = await saveMapData(
      parsedMap.parsedMap,
      JSON.parse(versionString),
      parsedMap.Pack,
      reportUploadProgress,
      importMode,
      generation,
      diagnostics,
      isDemo,
    );

    uploadPhase(diagnostics, "Presenting import summary");
    if (diagnostics.issues.length > 0) {
      const errors = diagnostics.issues.filter(
        (issue) => issue.severity === "error",
      ).length;
      const warnings = diagnostics.issues.length - errors;
      toast.warning(
        `Map upload completed with ${errors} error${errors === 1 ? "" : "s"} and ${warnings} warning${warnings === 1 ? "" : "s"}.`,
      );
    }

    setGuidedImport((current) =>
      current
        ? {
            ...current,
            stage: "summary",
            status: "Map import complete.",
            percent: 100,
            summary,
          }
        : current,
    );
    finishUploadToast(
      importMode.kind === "update"
        ? "Map update complete. The map is ready."
        : "Map upload complete. The map is ready.",
      "success",
    );
  }

  async function saveMapData(
    data: MapInfo,
    VersionString: string,
    Pack: object,
    onProgress: MutateProgressHandler | undefined,
    mode: MapImportMode,
    generation: MapUploadGenerationOptions,
    diagnostics: MapUploadDiagnostics,
    isDemo: boolean,
  ): Promise<MapImportSummary> {
    const forwardProgress = onProgress;
    let stage = "Converting";
    onProgress = (progress) => {
      uploadPhase(
        diagnostics,
        `${stage}: ${progress.section}`,
        progress.item ?? progress.message,
      );
      forwardProgress?.(progress);
    };
    uploadPhase(diagnostics, "Loading existing map data");
    updateGuidedImportProgress();

    let previousEntities: ReimportEntities | undefined;
    if (mode.kind === "update") {
      const incomingMapId = `${data.info.name.trim()}-${data.info.ID.trim()}`;
      if (incomingMapId !== mode.expectedMapId) {
        throw new Error(
          `Selected map does not match uploaded .map file. Expected ${mode.expectedMapId}, got ${incomingMapId}.`,
        );
      }

      const [cities, countries, cultures, religions, notes, nameBases] =
        await Promise.all([
          queryDataFromStore<TLMapInfo["cities"][number]>(
            "cities",
            "mapIdIndex",
            incomingMapId,
          ),
          queryDataFromStore<TLMapInfo["countries"][number]>(
            "countries",
            "mapIdIndex",
            incomingMapId,
          ),
          queryDataFromStore<TLMapInfo["cultures"][number]>(
            "cultures",
            "mapIdIndex",
            incomingMapId,
          ),
          queryDataFromStore<TLMapInfo["religions"][number]>(
            "religions",
            "mapIdIndex",
            incomingMapId,
          ),
          queryDataFromStore<TLMapInfo["notes"][number]>(
            "notes",
            "mapIdIndex",
            incomingMapId,
          ),
          queryDataFromStore<TLMapInfo["nameBases"][number]>(
            "nameBases",
            "mapIdIndex",
            incomingMapId,
          ),
        ]);
      previousEntities = {
        cities,
        countries,
        cultures,
        religions,
        notes,
        nameBases,
      };
    }

    const mutatedMapData = await mutateData(
      data as unknown as MapInfo,
      Pack as unknown as Pack,
      onProgress,
      {
        diagnostics,
        prepareEntities: (map) => {
          const importedOptions = map.settings.options;
          const importedChronicle = map.chronicleSource;
          const importedBiomes = map.biomes;
          Object.assign(map, trimImportedStrings(map));
          // Preserve source option strings and biome definitions without trimming them.
          map.settings.options = importedOptions;
          map.chronicleSource = importedChronicle;
          map.biomes = importedBiomes;
          if (previousEntities) mergeMapEntities(map, previousEntities);
        },
      },
    );

    const mapData = {
      ...mutatedMapData,
      npcs: trimImportedStrings(mutatedMapData.npcs),
    };

    const {
      chronicleSource,
      renderingSource,
      biomes,
      geography,
      economy,
      cities = [],
      countries = [],
      cultures = [],
      info,
      nameBases = [],
      notes = [],
      religions = [],
      settings,
      SVG,
      svgMod,
    } = mapData;

    const mapId = `${mapData.info.name}-${mapData.info.ID}`;
    diagnostics.mapId = mapId;

    const existingNPCs =
      mode.kind === "update"
        ? await queryDataFromStore<TLNPC>("npcs", "mapIdIndex", mapId)
        : [];
    const npcs = existingNPCs;
    let retainedGenerated: TLNPC[] = [];
    diagnostics.counts["Existing NPCs preserved"] = existingNPCs.length;
    diagnostics.counts["New NPCs generated"] = 0;
    diagnostics.counts["Generated duplicates skipped"] = 0;

    if (mode.kind === "update" && mapId !== mode.expectedMapId) {
      throw new Error(
        `Selected map does not match uploaded .map file. Expected ${mode.expectedMapId}, got ${mapId}.`,
      );
    }

    const MapInf: MapInf = {
      chronicleSource,
      renderingSource,
      biomes,
      geography,
      economy,
      id: mapId,
      mapId: mapId,
      info: { ...info, ver: VersionString },
      settings: settings,
      SVG: SVG,
      svgMod: svgMod,
    };

    const mapItem = document.getElementById("map");

    if (mapItem) {
      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(mapItem.outerHTML, "image/svg+xml");
      const svgElement = svgDoc.documentElement;
      MapInf.svgMod = new XMLSerializer().serializeToString(svgElement);
    }

    diagnostics.counts["Name Bases"] = nameBases.length;
    diagnostics.counts.Biomes = biomes?.length ?? 0;
    diagnostics.counts.Goods = economy?.goods?.length ?? 0;
    diagnostics.counts.Markets = economy?.markets?.length ?? 0;
    diagnostics.counts.Deals = economy?.deals?.length ?? 0;
    diagnostics.counts["Unresolved deals"] =
      economy?.unresolvedDealIds?.length ?? 0;
    diagnostics.counts.Cities = cities.length;
    diagnostics.counts.Countries = countries.length;
    diagnostics.counts.Cultures = cultures.length;
    diagnostics.counts.Religions = religions.length;
    diagnostics.counts.Notes = notes.length;
    diagnostics.counts.NPCs = npcs.length;
    updateGuidedImportProgress();

    const importSummary: MapImportSummary = {
      mapId,
      mapName: info.name,
      imported: [
        { label: "Cities", count: cities.length },
        { label: "Countries", count: countries.length },
        { label: "Cultures", count: cultures.length },
        { label: "Religions", count: religions.length },
        { label: "Notes", count: notes.length },
        { label: "Name Bases", count: nameBases.length },
      ].filter((entry) => entry.count > 0),
      generatedNPCs: summarizeGeneratedNPCs(retainedGenerated),
      issues: summarizeUploadIssues(diagnostics.issues),
    };

    stage = "Preparing";
    uploadPhase(diagnostics, "Preparing database records");
    updateGuidedImportProgress();
    const totalRecords =
      1 +
      cities.length +
      countries.length +
      cultures.length +
      nameBases.length +
      notes.length +
      npcs.length +
      religions.length;

    let completed = 0;

    const makePercent = () => {
      if (totalRecords <= 0) {
        return 95;
      }

      const limit = 76;
      return Math.min(
        limit,
        60 + Math.round((completed / totalRecords) * (limit - 60)),
      );
    };

    const emitProgress = (section: string, item?: string) => {
      const message = item
        ? `Uploading ${section} - ${item}`
        : `Uploading ${section}`;

      onProgress?.({
        section,
        item,
        completed,
        total: totalRecords,
        percent: makePercent(),
        message,
      });
    };

    const records: {
      storeName: MapDatabaseStore;
      section: string;
      itemName: string | undefined;
      value: unknown;
    }[] = [];

    const writeRecord = async (
      storeName: MapDatabaseStore,
      section: string,
      itemName: string | undefined,
      value: unknown,
    ) => {
      // Prepare records before opening the replacement transaction.
      records.push({ storeName, section, itemName, value });
    };

    await writeRecord("maps", "Map Info", info.name, MapInf);

    for (const city of cities) {
      // Writes stay sequential so progress is accurate and IndexedDB is not flooded.
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      await writeRecord("cities", "Cities", getUploadItemName(city, "City"), {
        mapId,
        ...city,
      });
    }

    for (const country of countries) {
      // Writes stay sequential so progress is accurate and IndexedDB is not flooded.
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      await writeRecord(
        "countries",
        "Countries",
        getUploadItemName(country, "Country"),
        {
          mapId,
          ...country,
        },
      );
    }

    for (const culture of cultures) {
      // Writes stay sequential so progress is accurate and IndexedDB is not flooded.
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      await writeRecord(
        "cultures",
        "Cultures",
        getUploadItemName(culture, "Culture"),
        {
          mapId,
          ...culture,
        },
      );
    }

    for (const nameBase of nameBases) {
      // Writes stay sequential so progress is accurate and IndexedDB is not flooded.
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      await writeRecord(
        "nameBases",
        "Name Bases",
        getUploadItemName(nameBase, "Name Base"),
        {
          mapId,
          ...nameBase,
        },
      );
    }

    for (const note of notes) {
      // Writes stay sequential so progress is accurate and IndexedDB is not flooded.
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      await writeRecord("notes", "Notes", getUploadItemName(note, "Note"), {
        mapId,
        ...note,
      });
    }

    for (const npc of npcs) {
      // Writes stay sequential so progress is accurate and IndexedDB is not flooded.
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      await writeRecord("npcs", "NPCs", getUploadItemName(npc, "NPC"), {
        ...npc,
        mapId,
      });
    }

    for (const religion of religions) {
      // Writes stay sequential so progress is accurate and IndexedDB is not flooded.
      // react-doctor-disable-next-line react-doctor/async-await-in-loop
      await writeRecord(
        "religions",
        "Religions",
        getUploadItemName(religion, "Religion"),
        {
          mapId,
          ...religion,
        },
      );
    }

    stage = "Saving";
    uploadPhase(diagnostics, "Saving map transaction");
    updateGuidedImportProgress();
    const saved = await saveImportedMapRecords(
      mapId,
      mode.kind === "update",
      records,
      (index) => {
        completed += 1;
        const record = records[index];
        emitProgress(record.section, record.itemName);
      },
    );

    diagnostics.committed = true;
    diagnostics.counts["Committed import records"] = records.length;
    diagnostics.counts["Eras created by import"] = saved.erasCreated;
    diagnostics.counts["Eras preserved"] = saved.erasPreserved;
    diagnostics.counts["Shared Chronicle records after Era synchronization"] =
      saved.chronicleEvents;
    diagnostics.counts["Present imported Chronicle events"] =
      saved.chronicleSourceEvents;
    diagnostics.counts["Present Points of Interest"] = saved.pointsOfInterest;
    diagnostics.counts["Present Military entities"] = saved.military;
    diagnostics.counts["Entity Notes retired"] = saved.entityNotesRetired;
    diagnostics.counts.Notes = saved.remainingNotes;
    updateGuidedImportProgress();
    importSummary.imported = importSummary.imported
      .map((entry) =>
        entry.label === "Notes"
          ? { ...entry, count: saved.remainingNotes }
          : entry,
      )
      .filter((entry) => entry.count > 0);
    for (const message of saved.entityIssues) {
      addUploadIssue(diagnostics, {
        severity: "warning",
        phase: "POI/Military conversion",
        message,
        continued: true,
      });
    }
    for (const message of saved.chronicleIssues) {
      addUploadIssue(diagnostics, {
        severity: "warning",
        phase: "Chronicle conversion",
        message,
        continued: true,
      });
    }
    diagnostics.notes.push(
      "Base map transaction committed. Developmental summaries finish before NPC generation; NPC population and history use separate transactions.",
    );
    stage = "Finalizing";
    uploadPhase(diagnostics, "Saving developmental eras and summaries");
    updateGuidedImportProgress();
    const developmentalEras = await refreshImportedDevelopmentalEras(mapId);
    diagnostics.counts["Developmental eras"] = developmentalEras.length;
    diagnostics.counts["Classification-enabled developmental eras"] =
      developmentalEras.filter((era) => era.active).length;
    diagnostics.counts["Developmental placements"] = developmentalEras.reduce(
      (sum, era) => sum + era.placements.length,
      0,
    );
    diagnostics.counts["Estimated developmental placements"] =
      developmentalEras.reduce(
        (sum, era) =>
          sum +
          era.placements.filter((placement) => placement.estimated).length,
        0,
      );
    updateGuidedImportProgress();
    importSummary.imported.push({
      label: "Developmental eras",
      count: developmentalEras.length,
    });

    const importedEraYear = Number(settings.options.year);
    const selectedGeneration = await requestNPCGenerationOptions({
      mapName: info.name,
      eraName: settings.options.era,
      eraYear: Number.isFinite(importedEraYear)
        ? Math.max(0, Math.floor(importedEraYear))
        : undefined,
      nameBaseCount: nameBases.length,
      isDemo,
    });
    Object.assign(generation, selectedGeneration);
    diagnostics.options = generation;
    const maximumAge =
      generation.limitNPCsToEraYear && Number.isFinite(importedEraYear)
        ? Math.max(0, Math.floor(importedEraYear))
        : undefined;

    if (maximumAge !== undefined) {
      diagnostics.counts["Generated NPC maximum age"] = maximumAge;
      diagnostics.notes.push(
        `Generated NPC ages are limited to the imported era year (${maximumAge}).`,
      );
    }

    if (generation.generateNPCs) {
      uploadPhase(diagnostics, "Reading completed map for NPC generation");
      updateGuidedImportProgress();
      diagnostics.npcCommitted = false;
      const snapshot = await getNPCPopulationSnapshot(mapId);
      const populationMap: TLMapInfo = structuredClone({
        ...mapData,
        ...snapshot.records.maps[0],
        ...snapshot.records,
      });
      diagnostics.counts["Existing NPCs preserved"] =
        snapshot.records.npcs.length;
      diagnostics.counts.NPCs = snapshot.records.npcs.length;
      uploadPhase(diagnostics, "NPC Population");
      updateGuidedImportProgress();
      const generatedNPCs = trimImportedStrings(
        await generateNPCPopulation(populationMap, {
          supportingCategoryIds: generation.supportingCategoryIds,
          minimumSupportingNPCsPerCategory:
            generation.minimumSupportingNPCsPerCategory,
          maximumSupportingNPCsPerCategory:
            generation.maximumSupportingNPCsPerCategory,
          maximumAge,
          useImportedNameBases: generation.useImportedNameBases,
          onIssue: (issue) => addUploadIssue(diagnostics, issue),
          onCount: (name, amount) => {
            diagnostics.counts[name] = (diagnostics.counts[name] ?? 0) + amount;
          },
          onProgress: (progress) => {
            const phaseIndex = [
              "countries",
              "cities",
              "religions",
              "cultures",
              "supporting",
            ].indexOf(progress.phase);
            const fraction =
              progress.total > 0 ? progress.completed / progress.total : 1;
            onProgress?.({
              section: "NPC Population",
              item: progress.message,
              completed: progress.completed,
              total: progress.total,
              percent:
                80 +
                Math.round(((Math.max(0, phaseIndex) + fraction) / 5) * 14),
              message: progress.message,
            });
          },
        }),
      );
      const existingSignatures = new Set(
        snapshot.records.npcs.flatMap((npc) =>
          (npc.relationships ?? []).map(
            (rel) =>
              `${rel.relatedEntityType}:${rel.relatedEntityId}:${rel.relationshipType}:${rel.roleTitle ?? ""}`,
          ),
        ),
      );
      retainedGenerated = generatedNPCs.filter(
        (npc) =>
          !(npc.relationships ?? []).some((rel) =>
            existingSignatures.has(
              `${rel.relatedEntityType}:${rel.relatedEntityId}:${rel.relationshipType}:${rel.roleTitle ?? ""}`,
            ),
          ),
      );
      diagnostics.counts["NPC candidates prepared"] = generatedNPCs.length;
      diagnostics.counts["Generated duplicates skipped"] =
        generatedNPCs.length - retainedGenerated.length;
      uploadPhase(diagnostics, "Military leadership");
      updateGuidedImportProgress();
      const population = await generateMilitaryLeadership(
        {
          ...populationMap,
          military: snapshot.records.military,
        },
        [...snapshot.records.npcs, ...retainedGenerated],
        {
          supportingCategoryIds: generation.supportingCategoryIds,
          minimumSupportingNPCsPerCategory:
            generation.minimumSupportingNPCsPerCategory,
          maximumSupportingNPCsPerCategory:
            generation.maximumSupportingNPCsPerCategory,
          maximumAge,
          useImportedNameBases: generation.useImportedNameBases,
          onCount: (name, amount) => {
            diagnostics.counts[name] = (diagnostics.counts[name] ?? 0) + amount;
          },
          onProgress: (progress) =>
            onProgress?.({
              section: "Military leadership",
              item: progress.message,
              completed: progress.completed,
              total: progress.total,
              percent: 94,
              message: progress.message,
            }),
        },
      );
      const existingIds = new Set(snapshot.records.npcs.map((npc) => npc._id));
      retainedGenerated = population.filter((npc) => !existingIds.has(npc._id));
      uploadPhase(diagnostics, "Saving NPC population transaction");
      updateGuidedImportProgress();
      const written = await saveNPCPopulation(snapshot, population);
      diagnostics.npcCommitted = true;
      diagnostics.counts["NPC population records written"] = written;
      diagnostics.counts["New NPCs generated"] = retainedGenerated.length;
      diagnostics.counts.NPCs =
        snapshot.records.npcs.length + retainedGenerated.length;
      importSummary.generatedNPCs = summarizeGeneratedNPCs(retainedGenerated);
      diagnostics.notes.push(
        "NPC population transaction committed. NPC history generation follows separately.",
      );
    } else {
      diagnostics.notes.push("NPC generation was disabled by the user.");
    }

    if (generation.generateNPCs && retainedGenerated.length > 0) {
      const generatedIds = retainedGenerated.map((npc) => npc._id);
      onProgress?.({
        section: "NPC History",
        completed: 0,
        total: retainedGenerated.length,
        percent: 95,
        message: "Generating and persisting NPC history...",
      });
      const historyDiagnostics = await generateAndPersistNPCHistory(mapId, {
        npcIds: generatedIds,
        replaceGenerated: true,
        useImportedNameBases: generation.useImportedNameBases,
        onEraCoverageRequired: (drafts) => {
          setGuidedImport((current) =>
            current
              ? {
                  ...current,
                  stage: "loading",
                  status: `Era coverage is needed for ${drafts.length} generated NPC${drafts.length === 1 ? "" : "s"}.`,
                  percent: 95,
                }
              : current,
          );
        },
        onProgress: (historyCompleted, historyTotal, message) =>
          onProgress?.({
            section: "NPC History",
            completed: historyCompleted,
            total: historyTotal,
            percent: 95,
            message,
          }),
      });
      diagnostics.counts["NPC history entries generated"] =
        historyDiagnostics.accepted;
      diagnostics.counts["NPC history entries rejected"] =
        historyDiagnostics.rejected;
      diagnostics.notes.push(
        `NPC history diagnostics: ${JSON.stringify(historyDiagnostics)}`,
      );
    }

    onProgress?.({
      section: "Finalizing",
      completed,
      total: totalRecords,
      percent: 96,
      message: "Refreshing maps list...",
    });

    uploadPhase(diagnostics, "Reading final Era records");
    updateGuidedImportProgress();
    const eras = await queryDataFromStore<TLMapEra>(
      "eras",
      "mapIdIndex",
      mapId,
    );
    diagnostics.counts.Eras = eras.length;
    diagnostics.counts["Current eras"] = eras.filter(
      (era) => era.status === "current",
    ).length;
    diagnostics.counts["Previous eras"] = eras.filter(
      (era) => era.status === "previous",
    ).length;
    diagnostics.counts["Era notable events"] = eras.reduce(
      (sum, era) => sum + (era.events?.length ?? 0),
      0,
    );
    diagnostics.counts["Era NPC history links"] = eras.reduce(
      (sum, era) =>
        sum +
        (era.events ?? []).reduce(
          (count, event) => count + (event.npcHistory?.length ?? 0),
          0,
        ),
      0,
    );
    importSummary.imported.push({ label: "Eras", count: eras.length });
    importSummary.issues = summarizeUploadIssues(diagnostics.issues);
    onProgress?.({
      section: "Complete",
      completed,
      total: totalRecords,
      percent: 100,
      message: "Upload complete.",
    });

    return importSummary;
  }

  async function openImportedMap() {
    if (!guidedImport?.summary || isOpeningMap) return;

    setOpeningMap(true);
    const completedSummary = guidedImport.summary;

    try {
      await setActive(completedSummary.mapId);
      setGuidedImport(null);
      await onComplete?.();
      await reloadMapsList();
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error
          ? `Map imported, but it could not be opened: ${error.message}`
          : "Map imported, but it could not be opened.",
      );
    } finally {
      setOpeningMap(false);
    }
  }

  function selectMapFile(file: File | null) {
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!isMapFile(file)) {
      toast.error("Please select an Azgaar Fantasy Map Generator .map file.");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setSelectedFile(file);
  }

  const readMAP = (event: React.ChangeEvent<HTMLInputElement>) => {
    selectMapFile(event.target.files?.[0] ?? null);
  };

  function handleDragOver(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDraggingFile(true);
  }

  function handleDragLeave(event: React.DragEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null))
      return;
    setDraggingFile(false);
  }

  function handleFileDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDraggingFile(false);
    selectMapFile(event.dataTransfer.files?.[0] ?? null);
  }

  function clearSelectedFile() {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  const uploadSelectedMap = async () => {
    if (!selectedFile || isLoading) return;

    beginGuidedImport(selectedFile.name, false);
    setLoading(true);

    try {
      await importMapFile(selectedFile);
      clearSelectedFile();
      // biome-ignore lint/suspicious/noExplicitAny: error could be of any type
    } catch (err: any) {
      console.error(err);
      generationResolverRef.current = undefined;
      setGuidedImport(null);
      failUploadToast(`Failed to load map: ${err?.message ?? String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const loadDemoMap = async () => {
    beginGuidedImport("demo.map", true);
    setLoading(true);
    startUploadToast("Fetching demo map...");
    const diagnostics = createMapUploadDiagnostics({
      fileName: "demo.map",
      mode: mode.kind,
      options: currentGenerationOptions(),
    });
    uploadPhase(diagnostics, "Fetching demo map", DEMO_MAP_PATH);

    try {
      const res = await fetch(withBase(DEMO_MAP_PATH), { cache: "no-cache" });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${DEMO_MAP_PATH}`);
      }

      const ab = await res.arrayBuffer();

      const demoFile = new File([ab], "demo.map", {
        type: "application/octet-stream",
      });

      await importMapFile(demoFile, { diagnostics, isDemo: true });
      // biome-ignore lint/suspicious/noExplicitAny: error could be of any type
    } catch (err: any) {
      console.error(err);
      generationResolverRef.current = undefined;
      setGuidedImport(null);
      if (!diagnostics.completedAt) {
        recordUploadError(diagnostics, err);
        finishMapUploadDiagnostics(diagnostics);
        setLastDiagnostics(diagnostics);
        console.error("Demo upload diagnostics", diagnostics);
        if (diagnostics.options.downloadLogs)
          downloadMapUploadDiagnostics(diagnostics);
      }
      failUploadToast(
        `Failed to load demo map: ${err?.message ?? String(err)}`,
      );
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="uploadForm">
      <div>
        <div className="custom-card" data-v0-t="card">
          <div className="card-header">
            <h5 className="card-title">
              Uh Oh, Looks like there isn&apos;t anything loaded, Want to load
              an exported map file?
            </h5>
          </div>
          <div>
            <div className="file-input">
              <Alert severity="success" className="UploadBox">
                <AlertTitle>Upload your .map File</AlertTitle>

                <FormGroup sx={{ marginBottom: 2 }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={downloadLogs}
                        onChange={(event) =>
                          setDownloadLogs(event.target.checked)
                        }
                      />
                    }
                    label="Download Map Upload Logs"
                  />
                </FormGroup>
                <label htmlFor="map-file-upload">Select a MAP file</label>
                {/** biome-ignore lint/a11y/noStaticElementInteractions: why */}
                <div
                  className={`map-file-drop-zone${isDraggingFile ? " is-dragging" : ""}${selectedFile ? " has-file" : ""}`}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleFileDrop}
                >
                  <input
                    ref={fileInputRef}
                    id="map-file-upload"
                    type="file"
                    name="map-file-upload"
                    accept=".map"
                    onChange={readMAP}
                    disabled={isLoading}
                  />
                  <Typography
                    variant="body2"
                    className="map-file-selection-status"
                  >
                    {selectedFile
                      ? `Selected: ${selectedFile.name}`
                      : "Choose a .map file or drag and drop one here. Selection does not start the upload."}
                  </Typography>
                </div>

                <div className="map-upload-actions">
                  {lastDiagnostics && (
                    <Button
                      variant="outlined"
                      disabled={isLoading}
                      onClick={() =>
                        downloadMapUploadDiagnostics(lastDiagnostics)
                      }
                    >
                      Download upload logs ({lastDiagnostics.status})
                    </Button>
                  )}
                  {showDemoButton ? (
                    <Button
                      variant="outlined"
                      onClick={loadDemoMap}
                      disabled={isLoading}
                      title={`Loads ${DEMO_MAP_PATH} from public/`}
                    >
                      Load Demo Map
                    </Button>
                  ) : (
                    <span />
                  )}
                  <Button
                    variant="contained"
                    onClick={uploadSelectedMap}
                    disabled={isLoading || !selectedFile}
                  >
                    {isLoading ? "Uploading..." : "Upload"}
                  </Button>
                </div>
              </Alert>
              <Stack
                direction="row"
                sx={{ marginTop: "16px", width: "100%" }}
                spacing={2}
              >
                <Alert severity="info">
                  <AlertTitle>Notice</AlertTitle>
                  <p>
                    Please note, This will only work with maps exported from
                    versions of Azgaar&apos;s Fantasy Map Generator V{afmgMin}
                    &nbsp; and Newer.
                    <br />
                    The current maximum version supported by this program is V
                    {currentVersion}.
                  </p>
                  <Divider
                    sx={{
                      marginTop: "5px",
                      marginBottom: "5px",
                      borderBottomWidth: "thick",
                    }}
                  />
                  <p>
                    <strong>
                      Please note: This is a one-way process, any changes made
                      to exported files will not sync to your map.
                    </strong>
                  </p>
                </Alert>
                <Alert severity="info" className="uploadBox-desc">
                  <AlertTitle>
                    Why use the .map file instead of exported .json?
                  </AlertTitle>
                  <p>
                    This is a very good question, One of the main reasons to use
                    the map file instead of an exported json file is that the
                    map file itself contains a copy of what your map looked like
                    at the time of save.
                  </p>
                  <h4>Why does this matter?</h4>
                  <p>
                    The .map file is a binary file that contains all of the data
                    you need to load your map into Azgaar&apos;s Fantasy Map
                    Generator.
                    <br />
                    It also contains a lot of additional data used for various
                    generated information when used in Azgaar&apos;s Fantasy Map
                    Generator, Terra-Logger also uses this information to
                    generate accurate data for other details of the map.
                  </p>
                </Alert>
              </Stack>
            </div>
          </div>
        </div>
      </div>
      <div style={{ display: "none" }} className="alert custom-alert">
        <p className="alertMessage">Warning!</p>
      </div>

      <GuidedMapImportDialog
        session={guidedImport}
        npcOptions={guidedNPCOptions}
        isOpeningMap={isOpeningMap}
        onContinueNPCs={continueNPCGeneration}
        onOpenMap={() => void openImportedMap()}
      />
    </div>
  );
}

export default UploadMap;
