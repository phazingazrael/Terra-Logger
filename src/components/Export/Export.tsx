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

export function formatExportLogLines(type: string, text: string, now = new Date()): string[] {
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

const defaultExports: Array<string> = [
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

function useMarkdownExportPanelModel(props: {
	data: DataSets;
	templates?: PartialTemplates;
	zipName?: string;
	className?: string;
}) {
	const { data, templates, zipName = "", className } = props;

	// State
	const [showExportOptions, setShowExportOptions] = useState(false);
	const [defaultexports, setDefaultexports] =
		useState<Array<string>>(defaultExports);
	const [status, setStatus] = useState<string>("Idle");
	const [percent, setPercent] = useState<number>(0);
	const [logs, setLogs] = useState<string[]>([]);
	const exportingRef = useRef(false);
	const exported = useRef(false);
	const [zipDownloaded, setZipDownloaded] = useState(false);

	const [hideBotiWarning, setHideBotiWarning] = useState(false);

	const lastPctRef = useRef(0);
	const lastFileRef = useRef<string | undefined>(undefined);
	const termRef = useRef<HTMLDivElement | null>(null);
	const lastZipNameRef = useRef<string>("export.zip");

	const markdownTemplates = getMarkdownDocumentTemplates();

	const defaultTemplateId = markdownTemplates[0]?.id ?? "default";

	const [tplId, setTplId] = useState<string>(defaultTemplateId);

	const legacyTemplateConfigs = LegacyTemplates as LegacyTemplateConfig[];

	const selectedMarkdownTemplate =
		markdownTemplates.find((template) => template.id === tplId) ??
		markdownTemplates[0];

	const tplName = selectedMarkdownTemplate?.label ?? "Default";

	const tplCfg =
		legacyTemplateConfigs.find((template) => template.Name === tplName) ??
		legacyTemplateConfigs[0] ??
		null;

	const isBOTI =
		isBotiTemplate(selectedMarkdownTemplate?.id) ||
		isBotiTemplate(selectedMarkdownTemplate?.label) ||
		isBotiTemplate(tplName);

	type LegacyTemplateConfig = {
		Name: string;
		Files: PartialTemplates;
	};

	const allDefaultsSelected = defaultExports.every((option) =>
		defaultexports.includes(option),
	);

	const someDefaultsSelected =
		defaultexports.length > 0 && !allDefaultsSelected;

	const handleSelectAllDefaults = () => {
		setDefaultexports(allDefaultsSelected ? [] : [...defaultExports]);
	};

	const handleSelectDefault = (option: string) => {
		const updatedDefaults = defaultexports.includes(option)
			? defaultexports.filter((item) => item !== option)
			: [...defaultexports, option];

		setDefaultexports(updatedDefaults);
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: Must update each time logs change
	useEffect(() => {
		const el = termRef.current;
		if (el) el.scrollTo({ top: el.scrollHeight });
	}, [logs]);

	const log = (type: string, line: string) => {
		const entries = formatExportLogLines(type, line);
		setLogs((previous) => [...previous, ...entries]);
	};

	// Main export
	const run = async () => {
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
			log("PHASE", `${phase}: completed in ${Date.now() - phaseStartedAt} ms`);
			phase = next;
			phaseStartedAt = Date.now();
			log("PHASE", `${phase}: started`);
		};
		const reportProgress = (next: number) => {
			const value = Math.max(lastPctRef.current, Math.min(100, Math.round(next)));
			lastPctRef.current = value;
			setPercent(value);
			return value;
		};
		lastPctRef.current = 0;
		lastFileRef.current = undefined;

		const counts = {
			cities: data.Cities?.length,
			countries: data.Countries?.length,
			cultures: data.Cultures?.length,
			notes: data.Notes?.length,
			religions: data.Religions?.length,
			npcs: data.NPCs?.length,
			eras: data.Eras?.length,
			historicalEvents: data.ChronicleEvents?.filter((event) => !event.deleted && !event.source?.deleted).length ?? 0,
			developmentalEras: data.DevelopmentalEras?.length,
			pointsOfInterest: data.PointsOfInterest?.length ?? 0,
			military: data.Military?.length ?? 0,
		};

		try {
			lastZipNameRef.current = makeZipName(isBOTI ? "" : zipName, isBOTI ? "boti" : tplName, data.MapInfo.info.name, new Date());
			log("INFO", `Map: ${data.MapInfo.mapId}; selections: ${defaultexports.join(", ")}; archive: ${lastZipNameRef.current}`);
			log("INFO", "▶ export started");
			log("INFO", `• Selected Template: ${tplName}`);
			log(
				"INFO",
				`• counts:${defaultexports.includes("Cities") ? `cities=${counts.cities}, ` : ""}${defaultexports.includes("Countries") ? `countries=${counts.countries}, ` : ""}${defaultexports.includes("Cultures") ? `cultures=${counts.cultures}, ` : ""}${defaultexports.includes("Notes") ? `notes=${counts.notes}, ` : ""}${defaultexports.includes("Religions") ? `religions=${counts.religions}, ` : ""}${defaultexports.includes("NPCs") ? `npcs=${counts.npcs}, ` : ""}${defaultexports.includes("Eras") ? `eras=${counts.eras}` : ""}`,
			);

			if (defaultexports.includes("Points of Interest")) log("INFO", `Points of Interest selected: ${counts.pointsOfInterest}`);
			if (defaultexports.includes("Military")) log("INFO", `Military entities selected: ${counts.military}`);
			if (defaultexports.includes("Historical Events")) log("INFO", `Historical Events selected: ${counts.historicalEvents}`);
			if (defaultexports.includes("Developmental Eras")) log("INFO", `Developmental eras selected: ${counts.developmentalEras}`);

			setStatus("Preparing templates…");
			reportProgress(2);
			const loadedFiles = tplCfg?.Files
				? await resolveTemplateFilesFromJson(tplCfg.Files)
				: {};
			const tpls = fillMissingTemplates({
				...loadedFiles,
				...(templates || {}),
			});
			log("INFO", `✔ templates ready (${tplCfg?.Name ?? "Defaults"})`);
			reportProgress(5);

			reportPhase("Starting export worker");
			setStatus("Starting export worker…");

			const result = await runExportArchiveWorker({
				data,
				templates: tpls,
				renderOptions: {
					templateName: tplName,
				},
				selectedExports: defaultexports,
				isBOTI,
				finalZipName: lastZipNameRef.current,
				botiBaseZipPath: BOTI_BASE_ZIP,

				onProgress: ({ message, percent, currentFile, details }) => {
					reportPhase(message);
					if (details) {
						warningCount += details.filter((line) => line.startsWith("WARNING:")).length;
						log("REPORT", details.join("\n"));
					}
					const displayedPercent = percent != null ? reportProgress(percent) : undefined;
					setStatus(displayedPercent != null ? `${message} ${displayedPercent}%` : message);

					if (currentFile && currentFile !== lastFileRef.current) {
						lastFileRef.current = currentFile;
						log("FILE", `… writing ${currentFile}`);
					}
				},
			});

			const finalZipName = result.finalZipName;

			lastZipNameRef.current = finalZipName;
			reportProgress(100);
			setStatus("Archive ready. Preparing download...");
			await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

			log("INFO", `✔ rendered ${result.fileCount} files`);

			log(
				"INFO",
				`• Filename debug: id="${selectedMarkdownTemplate?.id}", label="${selectedMarkdownTemplate?.label}", tplName="${tplName}", isBOTI=${String(isBOTI)}, propZipName="${zipName}", finalZipName="${finalZipName}"`,
			);

			reportPhase("Triggering archive download");
			downloadBlob(result.blob, finalZipName);
			reportPhase("Complete");
			log(warningCount ? "WARNING" : "SUCCESS", `Export ${warningCount ? "completed with warnings" : "succeeded"}; ${warningCount} warnings; ${Date.now() - startedAt} ms. Browser download triggered; saving to disk is controlled by the browser.`);

			log(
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
			log("ERROR", `FAILED during ${phase} after ${Date.now() - startedAt} ms. No successful download was confirmed.\n${JSON.stringify(errorDetails(e), null, 2)}`);
			setStatus(`Error: ${msg}`);
		} finally {
			exportingRef.current = false;
		}
	};

	const downloadLogs = () => {
		const logsText = logs.join("\n");
		const blob = new Blob(["\uFEFF", logsText], { type: "text/plain;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `${lastZipNameRef.current.replace(/\.zip$/i, "")} export log.txt`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		URL.revokeObjectURL(url);
	};
	return { className, showExportOptions, setShowExportOptions, defaultexports, status, percent, logs, exportingRef, exported, zipDownloaded, hideBotiWarning, setHideBotiWarning, termRef, markdownTemplates, tplId, setTplId, isBOTI, allDefaultsSelected, someDefaultsSelected, handleSelectAllDefaults, handleSelectDefault, run, downloadLogs };
}

function MarkdownExportPanelView(model: ReturnType<typeof useMarkdownExportPanelModel>) {
	const { className, showExportOptions, setShowExportOptions, defaultexports, status, percent, logs, exportingRef, exported, hideBotiWarning, setHideBotiWarning, termRef, markdownTemplates, tplId, setTplId, isBOTI, allDefaultsSelected, someDefaultsSelected, handleSelectAllDefaults, handleSelectDefault, run, downloadLogs } = model;
	return (
		<div className={className ?? "p-2 border rounded"}>
			<FormControl size="small" sx={{ minWidth: 240, mr: 2 }}>
				<InputLabel id="tpl-label">Template</InputLabel>
				<Select
					labelId="tpl-label"
					label="Template"
					value={tplId}
					disabled={exportingRef.current}
					onChange={(event: SelectChangeEvent<string>) => {
						exported.current = false;
						setHideBotiWarning(false);
						setTplId(event.target.value);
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
					onClick={run}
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
							{defaultExports.map((option) => (
								<FormControlLabel
									key={option}
									control={
										<Checkbox
											checked={defaultexports.includes(option)}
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
			{isBOTI &&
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
