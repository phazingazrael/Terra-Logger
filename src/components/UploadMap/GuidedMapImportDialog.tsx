import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  FormGroup,
  LinearProgress,
  Slider,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import ImportSummaryContent from "./ImportSummaryContent";
import {
  SUPPORTING_NPC_CATEGORIES,
  type SupportingNPCCategoryId,
} from "../NPC/population/supportingCategories";
import type { MapImportSummary } from "./utils";

export type GuidedMapImportStage = "loading" | "npc-options" | "summary";

export type GuidedImportProgress = {
  phase: string;
  imported: MapImportSummary["imported"];
  generatedNPCs: MapImportSummary["generatedNPCs"];
};

export type GuidedMapImportSession = {
  fileName: string;
  isDemo: boolean;
  stage: GuidedMapImportStage;
  status: string;
  percent: number;
  mapName?: string;
  eraName?: string;
  eraYear?: number;
  nameBaseCount?: number;
  progress?: GuidedImportProgress;
  summary?: MapImportSummary;
};

export type GuidedNPCImportOptions = {
  generateNPCs: boolean;
  useImportedNameBases: boolean;
  limitNPCsToEraYear: boolean;
  minimumSupportingNPCsPerCategory: number;
  maximumSupportingNPCsPerCategory: number;
  supportingCategoryIds: SupportingNPCCategoryId[];
};

type GuidedMapImportDialogProps = {
  session: GuidedMapImportSession | null;
  npcOptions: GuidedNPCImportOptions;
  isOpeningMap: boolean;
  onContinueNPCs: (options: GuidedNPCImportOptions) => void;
  onOpenMap: () => void;
};

function toggleCategory(
  options: GuidedNPCImportOptions,
  id: SupportingNPCCategoryId,
): GuidedNPCImportOptions {
  const supportingCategoryIds = options.supportingCategoryIds.includes(id)
    ? options.supportingCategoryIds.filter((entry) => entry !== id)
    : [...options.supportingCategoryIds, id];

  return { ...options, supportingCategoryIds };
}

function NPCOptions({
  session,
  options,
  onContinue,
}: {
  session: GuidedMapImportSession;
  options: GuidedNPCImportOptions;
  onContinue: (options: GuidedNPCImportOptions) => void;
}) {
  const [draft, setDraft] = useState(options);

  useEffect(() => setDraft(options), [options]);

  function setGenerateNPCs(generateNPCs: boolean): void {
    setDraft((current) => ({
      ...current,
      generateNPCs,
      limitNPCsToEraYear:
        generateNPCs && session.isDemo ? true : current.limitNPCsToEraYear,
    }));
  }

  return (
    <Stack spacing={2.5} className="guided-npc-generation">
      <Typography>
        The base map is saved. Choose whether to generate a population before
        Terra-Logger creates NPC history.
      </Typography>
      <FormControlLabel
        className="guided-npc-generation-toggle"
        control={
          <Switch
            checked={draft.generateNPCs}
            onChange={(event) => setGenerateNPCs(event.target.checked)}
          />
        }
        label={
          <Box>
            <Typography variant="subtitle1">Generate NPCs</Typography>
            <Typography variant="body2" color="text.secondary">
              Create leadership, military, and optional supporting NPCs from
              this map&apos;s imported data.
            </Typography>
          </Box>
        }
      />
      {draft.generateNPCs ? (
        <Stack spacing={2} className="guided-map-import-options">
          <Alert severity="info">
            Leadership NPCs are always generated for Countries, Cities,
            Religions, Cultures, and Military command where source data is
            available.
          </Alert>
          <Box className="guided-npc-generation-option">
            {session.nameBaseCount ? (
              <FormControlLabel
                className="guided-npc-generation-option-label"
                control={
                  <Switch
                    checked={draft.useImportedNameBases}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        useImportedNameBases: event.target.checked,
                      }))
                    }
                  />
                }
                label={
                  <Box>
                    <Typography variant="subtitle2">
                      Use imported namebases
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Use this map&apos;s {session.nameBaseCount} imported
                      namebase
                      {session.nameBaseCount === 1 ? "" : "s"} for generated
                      names when a matching culture is available.
                    </Typography>
                  </Box>
                }
              />
            ) : null}
            <FormControlLabel
              className="guided-npc-generation-option-label"
              control={
                <Checkbox
                  checked={draft.limitNPCsToEraYear}
                  disabled={session.isDemo}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      limitNPCsToEraYear: event.target.checked,
                    }))
                  }
                />
              }
              label={
                <Box>
                  <Typography variant="subtitle2">
                    Imported-era age limit
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {session.eraYear === undefined
                      ? "Do not generate an NPC older than the imported era year."
                      : `Limit generated NPCs to Year ${session.eraYear.toLocaleString()}${session.eraName ? ` of ${session.eraName}` : ""}.`}
                  </Typography>
                </Box>
              }
            />
            {session.isDemo ? (
              <Typography
                variant="body2"
                color="text.secondary"
                className="guided-npc-generation-option-note"
              >
                Demo-map NPC generation always uses this limit.
              </Typography>
            ) : null}
          </Box>
          <Divider />
          <Stack spacing={1.5}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1.5}
              alignItems={{ sm: "center" }}
              justifyContent="space-between"
            >
              <Box>
                <Typography variant="subtitle1">
                  Supporting population
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Add optional NPCs to each selected category.
                </Typography>
              </Box>
              <Typography variant="subtitle2" color="text.secondary">
                {draft.minimumSupportingNPCsPerCategory}–
                {draft.maximumSupportingNPCsPerCategory} per category
              </Typography>
            </Stack>
            <Slider
              value={[
                draft.minimumSupportingNPCsPerCategory,
                draft.maximumSupportingNPCsPerCategory,
              ]}
              min={0}
              max={100}
              step={1}
              marks={[0, 5, 10, 25, 50, 100].map((value) => ({ value }))}
              valueLabelDisplay="auto"
              getAriaLabel={(index) =>
                index === 0
                  ? "Minimum NPCs per category"
                  : "Maximum NPCs per category"
              }
              onChange={(_, value) => {
                if (!Array.isArray(value) || value.length !== 2) return;
                setDraft((current) => ({
                  ...current,
                  minimumSupportingNPCsPerCategory: Math.min(
                    value[0],
                    value[1],
                  ),
                  maximumSupportingNPCsPerCategory: Math.max(
                    value[0],
                    value[1],
                  ),
                }));
              }}
            />
            <FormGroup className="guided-npc-generation-categories">
              {SUPPORTING_NPC_CATEGORIES.map((category) => (
                <FormControlLabel
                  key={category.id}
                  className="guided-npc-generation-category"
                  control={
                    <Checkbox
                      checked={draft.supportingCategoryIds.includes(
                        category.id,
                      )}
                      onChange={() =>
                        setDraft((current) =>
                          toggleCategory(current, category.id),
                        )
                      }
                    />
                  }
                  label={
                    <Box>
                      <Typography variant="body2">{category.label}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {category.professionNames.join(" · ")}
                      </Typography>
                    </Box>
                  }
                />
              ))}
            </FormGroup>
          </Stack>
        </Stack>
      ) : null}
      <Box>
        <Button variant="contained" onClick={() => onContinue(draft)}>
          {draft.generateNPCs
            ? "Continue to generation"
            : "Skip NPC generation"}
        </Button>
      </Box>
    </Stack>
  );
}

export default function GuidedMapImportDialog({
  session,
  npcOptions,
  isOpeningMap,
  onContinueNPCs,
  onOpenMap,
}: Readonly<GuidedMapImportDialogProps>) {
  return (
    <Dialog
      open={session !== null}
      disableEscapeKeyDown
      fullWidth
      maxWidth="lg"
      scroll="paper"
      aria-labelledby="guided-map-import-title"
      slotProps={{
        paper: { sx: { maxHeight: "calc(100dvh - 48px)" } },
      }}
    >
      <DialogTitle id="guided-map-import-title">Guided Map Import</DialogTitle>
      <DialogContent dividers>
        {session ? (
          <Stack spacing={3} className="guided-map-import-dialog">
            <Stack spacing={0.5}>
              <Typography variant="h5">{session.fileName}</Typography>
              {session.mapName ? (
                <Typography color="text.secondary">
                  {session.mapName}
                </Typography>
              ) : null}
            </Stack>
            {session.stage === "loading" ? (
              <ImportSummaryContent progress={session.progress} />
            ) : null}
            {session.stage === "npc-options" ? (
              <NPCOptions
                session={session}
                options={npcOptions}
                onContinue={onContinueNPCs}
              />
            ) : null}
            {session.stage === "summary" ? (
              <ImportSummaryContent summary={session.summary ?? null} />
            ) : null}
          </Stack>
        ) : null}
      </DialogContent>
      {session ? (
        <DialogActions className="guided-map-import-footer">
          <Stack spacing={0.75} sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2">{session.status}</Typography>
            <LinearProgress
              variant="determinate"
              value={Math.max(0, Math.min(100, session.percent))}
            />
            <Typography variant="caption" color="text.secondary">
              {Math.round(session.percent)}% complete
            </Typography>
          </Stack>
          {session.stage === "summary" ? (
            <Button
              variant="contained"
              onClick={onOpenMap}
              disabled={isOpeningMap}
            >
              {isOpeningMap ? "Opening Map..." : "Open Map"}
            </Button>
          ) : null}
        </DialogActions>
      ) : null}
    </Dialog>
  );
}
