import { errorDetails } from "../Util/errorDetails";
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Checkbox,
  FormControl,
  FormControlLabel,
  FormGroup,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { v7 as uuidv7 } from "uuid";

import LegacyTemplates from "./templates.json";
import { getMarkdownDocumentTemplates } from "./builder/templateRegistry";

import { BOTI_BASE_ZIP } from "./Constants";
import { isBotiTemplate, makeZipName } from "./BotiUtils";
import { downloadBlob } from "./zipUtils";
import { runExportArchiveWorker } from "./workers/exportArchiveClient";
import {
  resolveTemplateFilesFromJson,
  fillMissingTemplates,
} from "./templateUtils";

import type { DataSets, PartialTemplates } from "../../definitions/Export";
import type { SelectChangeEvent } from "@mui/material/Select";

export function formatExportLogLines(
  type: string,
  text: string,
  now = new Date(),
): string[] {
  const timestamp = now.toISOString().slice(0, 19).replace("T", " ");
  return text.split(/\r?\n/).map((line) => {
    const detail = /^(FILE|WARNING|ERROR):\s?(.*)$/.exec(line);
    return `[${timestamp}] [${detail?.[1] ?? type}] ${detail?.[2] ?? line}`;
  });
}

function LinearProgressWithLabel(props: { value: number }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center" }}>
      <Box sx={{ width: "100%", mr: 1 }}>
        <LinearProgress variant="determinate" {...props} />
      </Box>
      <Box sx={{ minWidth: 35 }}>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {`${Math.round(props.value)}%`}
        </Typography>
      </Box>
    </Box>
  );
}

const DEFAULT_EXPORTS: string[] = [
  "Cities",
  "Countries",
  "Cultures",
  "Map",
  "Notes",
  "Religions",
  "NPCs",
  "Eras",
  "Historical Events",
  "Developmental Eras",
  "Points of Interest",
  "Military",
];

type ExportCounts = {
  cities: number | undefined;
  countries: number | undefined;
  cultures: number | undefined;
  notes: number | undefined;
  religions: number | undefined;
  npcs: number | undefined;
  eras: number | undefined;
  historicalEvents: number;
  developmentalEras: number | undefined;
  pointsOfInterest: number;
  military: number;
};

function getExportCounts(data: DataSets): ExportCounts {
  return {
    cities: data.Cities?.length,
    countries: data.Countries?.length,
    cultures: data.Cultures?.length,
    notes: data.Notes?.length,
    religions: data.Religions?.length,
    npcs: data.NPCs?.length,
    eras: data.Eras?.length,
    historicalEvents:
      data.ChronicleEvents?.filter(
        (event) => !event.deleted && !event.source?.deleted,
      ).length ?? 0,
    developmentalEras: data.DevelopmentalEras?.length,
    pointsOfInterest: data.PointsOfInterest?.length ?? 0,
    military: data.Military?.length ?? 0,
  };
}

function selectedCountLog(
  selectedExports: readonly string[],
  counts: ExportCounts,
): string {
  const selectedCount = (
    selection: string,
    label: string,
    count: number | undefined,
  ) => (selectedExports.includes(selection) ? `${label}=${count}, ` : "");

  return `• counts:${selectedCount("Cities", "cities", counts.cities)}${selectedCount("Countries", "countries", counts.countries)}${selectedCount("Cultures", "cultures", counts.cultures)}${selectedCount("Notes", "notes", counts.notes)}${selectedCount("Religions", "religions", counts.religions)}${selectedCount("NPCs", "npcs", counts.npcs)}${selectedExports.includes("Eras") ? `eras=${counts.eras}` : ""}`;
}

function useMarkdownExportPanelModel(props: {
  data: DataSets;
  templates?: PartialTemplates;
  zipName?: string;
  className?: string;
}) {
  const { data, templates, zipName = "", className } = props;

  // State
  const [showExportOptions, setShowExportOptions] = useState(false);
  const [selectedExports, setSelectedExports] =
    useState<string[]>(DEFAULT_EXPORTS);
  const [status, setStatus] = useState<string>("Idle");
  const [percent, setPercent] = useState<number>(0);
  const [logs, setLogs] = useState<string[]>([]);
  const exportingRef = useRef(false);
  const exported = useRef(false);
  const [_zipDownloaded, setZipDownloaded] = useState(false);

  const [hideBotiWarning, setHideBotiWarning] = useState(false);

  const lastPctRef = useRef(0);
  const lastFileRef = useRef<string | undefined>(undefined);
  const termRef = useRef<HTMLDivElement | null>(null);
  const lastZipNameRef = useRef<string>("export.zip");

  const markdownTemplates = getMarkdownDocumentTemplates();

  const defaultTemplateId = markdownTemplates[0]?.id ?? "default";

  const [selectedTemplateId, setSelectedTemplateId] =
    useState<string>(defaultTemplateId);

  const legacyTemplateConfigs = LegacyTemplates as LegacyTemplateConfig[];

  const selectedMarkdownTemplate =
    markdownTemplates.find((template) => template.id === selectedTemplateId) ??
    markdownTemplates[0];

  const templateName = selectedMarkdownTemplate?.label ?? "Default";

  const legacyTemplateConfig =
    legacyTemplateConfigs.find((template) => template.Name === templateName) ??
    legacyTemplateConfigs[0] ??
    null;

  const isBoti =
    isBotiTemplate(selectedMarkdownTemplate?.id) ||
    isBotiTemplate(selectedMarkdownTemplate?.label) ||
    isBotiTemplate(templateName);

  type LegacyTemplateConfig = {
    Name: string;
    Files: PartialTemplates;
  };

  const allDefaultsSelected = DEFAULT_EXPORTS.every((option) =>
    selectedExports.includes(option),
  );

  const someDefaultsSelected =
    selectedExports.length > 0 && !allDefaultsSelected;

  const handleSelectAllDefaults = () => {
    setSelectedExports(allDefaultsSelected ? [] : [...DEFAULT_EXPORTS]);
  };

  const handleSelectDefault = (option: string) => {
    const nextSelectedExports = selectedExports.includes(option)
      ? selectedExports.filter((item) => item !== option)
      : [...selectedExports, option];

    setSelectedExports(nextSelectedExports);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: Must update each time logs change
  useEffect(() => {
    const el = termRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
  }, [logs]);

  const appendLog = (type: string, line: string) => {
    const entries = formatExportLogLines(type, line);
    setLogs((previous) => [...previous, ...entries]);
  };

  // Main export
  const runExport = async () => {
    setShowExportOptions(false);
    if (exportingRef.current) return;
    exportingRef.current = true;
    exported.current = false;
    setPercent(0);
    setLogs([]);
    setZipDownloaded(false);
    const startedAt = Date.now();
    let phase = "Preparing templates";
    let phaseStartedAt = startedAt;
    let warningCount = 0;
    const reportPhase = (next: string) => {
      if (phase === next) return;
      appendLog(
        "PHASE",
        `${phase}: completed in ${Date.now() - phaseStartedAt} ms`,
      );
      phase = next;
      phaseStartedAt = Date.now();
      appendLog("PHASE", `${phase}: started`);
    };
    const reportProgress = (next: number) => {
      const value = Math.max(
        lastPctRef.current,
        Math.min(100, Math.round(next)),
      );
      lastPctRef.current = value;
      setPercent(value);
      return value;
    };
    lastPctRef.current = 0;
    lastFileRef.current = undefined;

    const counts = getExportCounts(data);

    try {
      lastZipNameRef.current = makeZipName(
        isBoti ? "" : zipName,
        isBoti ? "boti" : templateName,
        data.MapInfo.info.name,
        new Date(),
      );
      appendLog(
        "INFO",
        `Map: ${data.MapInfo.mapId}; selections: ${selectedExports.join(", ")}; archive: ${lastZipNameRef.current}`,
      );
      appendLog("INFO", "▶ export started");
      appendLog("INFO", `• Selected Template: ${templateName}`);
      appendLog("INFO", selectedCountLog(selectedExports, counts));

      if (selectedExports.includes("Points of Interest"))
        appendLog(
          "INFO",
          `Points of Interest selected: ${counts.pointsOfInterest}`,
        );
      if (selectedExports.includes("Military"))
        appendLog("INFO", `Military entities selected: ${counts.military}`);
      if (selectedExports.includes("Historical Events"))
        appendLog(
          "INFO",
          `Historical Events selected: ${counts.historicalEvents}`,
        );
      if (selectedExports.includes("Developmental Eras"))
        appendLog(
          "INFO",
          `Developmental eras selected: ${counts.developmentalEras}`,
        );

      setStatus("Preparing templates…");
      reportProgress(2);
      const loadedFiles = legacyTemplateConfig?.Files
        ? await resolveTemplateFilesFromJson(legacyTemplateConfig.Files)
        : {};
      const tpls = fillMissingTemplates({
        ...loadedFiles,
        ...(templates || {}),
      });
      appendLog(
        "INFO",
        `✔ templates ready (${legacyTemplateConfig?.Name ?? "Defaults"})`,
      );
      reportProgress(5);

      reportPhase("Starting export worker");
      setStatus("Starting export worker…");

      const result = await runExportArchiveWorker({
        data,
        templates: tpls,
        renderOptions: {
          templateName,
        },
        selectedExports,
        isBOTI: isBoti,
        finalZipName: lastZipNameRef.current,
        botiBaseZipPath: BOTI_BASE_ZIP,

        onProgress: ({ message, percent, currentFile, details }) => {
          reportPhase(message);
          if (details) {
            warningCount += details.filter((line) =>
              line.startsWith("WARNING:"),
            ).length;
            appendLog("REPORT", details.join("\n"));
          }
          const displayedPercent =
            percent != null ? reportProgress(percent) : undefined;
          setStatus(
            displayedPercent != null
              ? `${message} ${displayedPercent}%`
              : message,
          );

          if (currentFile && currentFile !== lastFileRef.current) {
            lastFileRef.current = currentFile;
            appendLog("FILE", `… writing ${currentFile}`);
          }
        },
      });

      const finalZipName = result.finalZipName;

      lastZipNameRef.current = finalZipName;
      reportProgress(100);
      setStatus("Archive ready. Preparing download...");
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );

      appendLog("INFO", `✔ rendered ${result.fileCount} files`);

      appendLog(
        "INFO",
        `• Filename debug: id="${selectedMarkdownTemplate?.id}", label="${selectedMarkdownTemplate?.label}", tplName="${templateName}", isBOTI=${String(isBoti)}, propZipName="${zipName}", finalZipName="${finalZipName}"`,
      );

      reportPhase("Triggering archive download");
      downloadBlob(result.blob, finalZipName);
      reportPhase("Complete");
      appendLog(
        warningCount ? "WARNING" : "SUCCESS",
        `Export ${warningCount ? "completed with warnings" : "succeeded"}; ${warningCount} warnings; ${Date.now() - startedAt} ms. Browser download triggered; saving to disk is controlled by the browser.`,
      );

      appendLog(
        "INFO",
        `✔ zip generated (${(result.blob.size / (1024 * 1024)).toFixed(
          2,
        )} MB), download triggered`,
      );

      setStatus("Done. Download started.");
      setZipDownloaded(true);
      exported.current = true;
      // biome-ignore lint/suspicious/noExplicitAny: error could be of any type
    } catch (e: any) {
      const msg = e?.message ?? String(e);
      appendLog(
        "ERROR",
        `FAILED during ${phase} after ${Date.now() - startedAt} ms. No successful download was confirmed.\n${JSON.stringify(errorDetails(e), null, 2)}`,
      );
      setStatus(`Error: ${msg}`);
    } finally {
      exportingRef.current = false;
    }
  };

  const downloadLogs = () => {
    const logsText = logs.join("\n");
    const blob = new Blob(["\uFEFF", logsText], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${lastZipNameRef.current.replace(/\.zip$/i, "")} export log.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };
  return {
    className,
    showExportOptions,
    setShowExportOptions,
    selectedExports,
    status,
    percent,
    logs,
    exportingRef,
    exported,
    hideBotiWarning,
    setHideBotiWarning,
    termRef,
    markdownTemplates,
    selectedTemplateId,
    setSelectedTemplateId,
    isBoti,
    allDefaultsSelected,
    someDefaultsSelected,
    handleSelectAllDefaults,
    handleSelectDefault,
    runExport,
    downloadLogs,
  };
}

function MarkdownExportPanelView(
  model: ReturnType<typeof useMarkdownExportPanelModel>,
) {
  const {
    className,
    showExportOptions,
    setShowExportOptions,
    selectedExports,
    status,
    percent,
    logs,
    exportingRef,
    exported,
    hideBotiWarning,
    setHideBotiWarning,
    termRef,
    markdownTemplates,
    selectedTemplateId,
    setSelectedTemplateId,
    isBoti,
    allDefaultsSelected,
    someDefaultsSelected,
    handleSelectAllDefaults,
    handleSelectDefault,
    runExport,
    downloadLogs,
  } = model;
  return (
    <div className={className ?? "p-2 border rounded"}>
      <FormControl size="small" sx={{ minWidth: 240, mr: 2 }}>
        <InputLabel id="tpl-label">Template</InputLabel>
        <Select
          labelId="tpl-label"
          label="Template"
          value={selectedTemplateId}
          disabled={exportingRef.current}
          onChange={(event: SelectChangeEvent<string>) => {
            exported.current = false;
            setHideBotiWarning(false);
            setSelectedTemplateId(event.target.value);
          }}
        >
          {markdownTemplates.map((template) => (
            <MenuItem key={template.id} value={template.id}>
              {template.label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControl size="small" sx={{ minWidth: 240, mr: 2 }}>
        <Button
          variant="contained"
          onClick={() => setShowExportOptions(!showExportOptions)}
          color={showExportOptions ? "error" : "primary"}
        >
          {showExportOptions ? "Hide Export Options" : "Show Export Options"}
        </Button>
      </FormControl>

      {/* Export button */}
      <FormControl size="small" sx={{ minWidth: 240, mr: 2 }}>
        <Button
          type="button"
          onClick={runExport}
          variant="contained"
          color="success"
          disabled={exportingRef.current}
        >
          {exportingRef.current ? "Exporting…" : "Export Markdown"}
        </Button>
      </FormControl>

      {showExportOptions && (
        <Box
          sx={{
            border: "1px solid #ccc",
            borderRadius: 2,
            p: 2,
            backgroundColor: "#f9f9f9",
            my: 2,
          }}
        >
          <FormGroup>
            <FormControlLabel
              control={
                <Checkbox
                  checked={allDefaultsSelected}
                  indeterminate={someDefaultsSelected}
                  onChange={handleSelectAllDefaults}
                />
              }
              label="Select All"
            />
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  sm: "1fr 1fr",
                  md: "1fr 1fr 1fr",
                },
              }}
            >
              {DEFAULT_EXPORTS.map((option) => (
                <FormControlLabel
                  key={option}
                  control={
                    <Checkbox
                      checked={selectedExports.includes(option)}
                      onChange={() => handleSelectDefault(option)}
                    />
                  }
                  label={option}
                />
              ))}
            </Box>
          </FormGroup>
        </Box>
      )}

      {/* Warning box shown BEFORE export when BOTI is selected */}
      {isBoti &&
        !exportingRef.current &&
        !exported.current &&
        !hideBotiWarning && (
          <Alert
            severity="warning"
            sx={{ my: 2, position: "relative" }}
            action={
              <Button
                onClick={() => setHideBotiWarning(true)}
                sx={{
                  position: "absolute",
                  top: 8,
                  right: 8,
                  minWidth: "auto",
                  padding: "2px 6px",
                  fontSize: "0.75rem",
                }}
              >
                x
              </Button>
            }
          >
            <AlertTitle>
              Bag of Tips Inspired Vault Export - Vault may take time to index
              at initial load.
            </AlertTitle>
            <strong>
              This Template has a large initial file size. Core assets zipped
              are 22.7MB.
            </strong>
            <div>
              <p>This template will:</p>

              <ul style={{ margin: 0, paddingLeft: 18 }}>
                <li>Create a custom Obsidian Vault folder structure</li>
                <li>
                  Contain Custom CSS Snippets
                  <ul>
                    <li>Terra-Logger Styles to tweak Obsidian's appearance</li>
                    <li>ITS Theme Callouts, Such as Infoboxes etc.</li>
                    <li>Bag Of Tips Inspired Callouts</li>
                    <li>Custom Terra-Logger Callouts</li>
                    <li>A Small Collection of Community Callouts</li>
                  </ul>
                </li>
                <li>
                  Include several basic file templates for use in your vault
                  <ul>
                    <li>Look under z_Templates for more info</li>
                  </ul>
                </li>
              </ul>
            </div>
          </Alert>
        )}

      {logs.length > 0 && (
        <Button
          type="button"
          color="secondary"
          variant="contained"
          disabled={exportingRef.current}
          onClick={downloadLogs}
          style={{ float: "right" }}
        >
          Download Logs
        </Button>
      )}
      <div>
        <LinearProgressWithLabel value={percent} />

        <div
          ref={termRef}
          role="log"
          aria-live="polite"
          style={{
            fontFamily:
              'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
            background: "#111827",
            color: "#e5e7eb",
            border: "1px solid #1f2937",
            borderRadius: 8,
            padding: 12,
            height: 220,
            overflow: "auto",
            whiteSpace: "pre-wrap",
            lineHeight: 1.35,
            marginTop: 8,
          }}
        >
          {logs.length === 0 ? (
            <div>{`[${new Date().toISOString().slice(0, 19).replace("T", " ")}] [{Ready}] ready. click “Export Markdown”.`}</div>
          ) : (
            logs.map((line) => <div key={uuidv7()}>{line}</div>)
          )}
        </div>
        <div style={{ marginTop: 8, fontSize: 12, color: "#374151" }}>
          {status} {percent ? `(${percent}%)` : ""}
        </div>
      </div>
    </div>
  );
}

export function MarkdownExportPanel(props: {
  data: DataSets;
  templates?: PartialTemplates;
  zipName?: string;
  className?: string;
}) {
  const model = useMarkdownExportPanelModel(props);
  return <MarkdownExportPanelView {...model} />;
}
