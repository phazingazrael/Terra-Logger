import { createDefaultAtlasContent } from "../../atlas/adapters/registry";
import type { AtlasEntityBySource } from "../../../definitions/Atlas";
import { withExportTags } from "./markdownUtils";
import {
  renderBotiInfobox,
  renderSavedAtlasContent,
} from "./atlasContentMarkdown";
import { getNPCExportPortraitPath } from "../../NPC/portraits/export";
import { getBotiExportPath } from "../BotiUtils";
import type { TLNPC } from "../../../definitions/TerraLogger";
import { renderDevelopmentSummary } from "./eraMarkdown";
import type { ExportContext, MarkdownDocumentTemplate } from "./exportTypes";

export function buildExportDocument({
  template,
  context,
}: {
  template: MarkdownDocumentTemplate;
  context: ExportContext;
}): string {
  const exportContext = withDefaultAtlasContent(context);
  const blocks = template.getBlocks(exportContext.sourceType);

  // Historical Event documents merge their structured Chronicle details with
  // authored Atlas sections in their dedicated builder.
  const savedContent =
    exportContext.sourceType === "historicalEvent"
      ? null
      : renderSavedAtlasContent(exportContext);

  if (savedContent !== null) {
    return renderSavedExportDocument(
      template,
      exportContext,
      blocks,
      savedContent,
    );
  }

  return renderTemplateExportDocument(template, exportContext, blocks);
}

function withDefaultAtlasContent(context: ExportContext): ExportContext {
  // Reuse Atlas defaults only when no saved document exists.
  if (
    context.entity.content != null ||
    (context.sourceType !== "npc" &&
      context.sourceType !== "poi" &&
      context.sourceType !== "military")
  ) {
    return context;
  }

  const content = createDefaultAtlasContent(
    context.sourceType,
    context.entity as unknown as AtlasEntityBySource[
      | "npc"
      | "poi"
      | "military"],
  );

  return {
    ...context,
    entity: {
      ...context.entity,
      content,
    },
  };
}

function renderSavedExportDocument(
  template: MarkdownDocumentTemplate,
  context: ExportContext,
  blocks: ReturnType<MarkdownDocumentTemplate["getBlocks"]>,
  savedContent: string,
): string {
  const markdown = withExportTags(
    `${[
      renderExportMetadata(blocks, context),
      template.id === "boti" ? renderBotiInfobox(context) : "",
      `# ${String(context.entity.fullName || context.entity.name || "").replace(/[\r\n]/g, " ")}`,
      ...renderExportAssets(template, context),
      savedContent,
      renderDevelopmentSummary(context),
    ]
      .filter(Boolean)
      .join("\n\n")}\n`,
    context.entity.tags,
  );

  return template.id === "boti" ? finishBotiCallouts(markdown) : markdown;
}

function renderExportMetadata(
  blocks: ReturnType<MarkdownDocumentTemplate["getBlocks"]>,
  context: ExportContext,
): string {
  // Keep template metadata, but never render template body defaults over saved
  // Atlas content. Notes and developmental eras package their metadata and body
  // in one block.
  const metadataBlock =
    blocks.find((block) => block.id.endsWith(".frontmatter")) ?? blocks[0];

  return (
    metadataBlock
      ?.render(context)
      .match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0]
      .trim() ?? ""
  );
}

function renderExportAssets(
  template: MarkdownDocumentTemplate,
  context: ExportContext,
): string[] {
  if (template.id === "boti") return [];

  const assets: string[] = [];
  const { entity } = context;

  if (
    (context.sourceType === "city" || context.sourceType === "country") &&
    typeof entity.coaSVG === "string" &&
    entity.coaSVG.trim() &&
    typeof entity.coaFilename === "string" &&
    entity.coaFilename
  ) {
    const root = "../".repeat(
      (context.documentPath ?? "").split("/").length - 1,
    );
    const path = (root + entity.coaFilename)
      .split("/")
      .map((part) => (part === ".." ? part : encodeURIComponent(part)))
      .join("/");

    assets.push(`![Coat of arms](${path})`);
  }

  if (context.sourceType === "npc") {
    const npc = entity as unknown as TLNPC;
    const path = getNPCExportPortraitPath(
      npc,
      context.documentPath,
      context.templateId === "boti" ? getBotiExportPath : undefined,
    );

    assets.push(`![Portrait](${path})`);
  }

  return assets;
}

function renderTemplateExportDocument(
  template: MarkdownDocumentTemplate,
  context: ExportContext,
  blocks: ReturnType<MarkdownDocumentTemplate["getBlocks"]>,
): string {
  const renderedBlocks = blocks.flatMap((block) => {
    const rendered = block.render(context).trim();
    return rendered ? [rendered] : [];
  });

  const development = renderDevelopmentSummary(context);
  if (development) renderedBlocks.push(development);
  const body = renderedBlocks.join("\n\n");
  const designed =
    template.id === "boti" && !/^[ \t]*>[ \t]*\[!infobox\b/im.test(body)
      ? body.replace(
          /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/,
          (metadata) => `${metadata}\n\n${renderBotiInfobox(context)}\n\n`,
        )
      : body;
  const markdown = withExportTags(`${designed}\n`, context.entity.tags);

  return template.id === "boti" ? finishBotiCallouts(markdown) : markdown;
}

/** Reorder only exported top-level callouts; quoted examples and nested callouts stay intact. */
function finishBotiCallouts(markdown: string): string {
  const closingTitles = new Set([
    "plot hooks",
    "hidden details",
    "general notes",
    "dm secrets",
    "secrets",
    "notes",
    "gm notes",
    "dm notes",
    "secrets / gm notes",
  ]);
  const lines = markdown.split(/\r?\n/);
  const chunks: Array<{ text: string; rank: number }> = [];
  let plain: string[] = [];
  let fence = "";
  const flush = () => {
    if (plain.length) chunks.push({ text: plain.join("\n"), rank: 0 });
    plain = [];
  };
  for (let index = 0; index < lines.length; ) {
    const marker = lines[index].match(/^(`{3,}|~{3,})/);
    if (marker && (!fence || fence === marker[1][0]))
      fence = fence ? "" : marker[1][0];
    const callout =
      !fence && lines[index].match(/^>[ \t]*\[![^\]]+\][+-]?[ \t]*(.*)$/);
    if (!callout) {
      plain.push(lines[index++]);
      continue;
    }
    flush();
    const block = [lines[index++]];
    let quotedFence = "";
    while (index < lines.length) {
      const line = lines[index];
      if (line.trim() && !line.startsWith(">")) break;
      if (!quotedFence && /^>[ \t]*\[!/.test(line)) break;
      const marker = line.match(/^>[ \t]?(`{3,}|~{3,})/);
      if (marker && (!quotedFence || quotedFence === marker[1][0]))
        quotedFence = quotedFence ? "" : marker[1][0];
      block.push(line);
      index++;
    }
    while (block.length > 1 && !block[block.length - 1].trim()) block.pop();
    if (
      block.slice(1).every((line) => !line.trim() || /^>[ \t]*$/.test(line))
    ) {
      block.splice(1, block.length - 1, "> ");
    }
    const title = callout[1].trim().toLowerCase().replace(/\s+/g, " ");
    chunks.push({
      text: block.join("\n"),
      rank: title === "tags" ? 2 : closingTitles.has(title) ? 1 : 0,
    });
  }
  flush();
  const body = chunks
    .sort((left, right) => left.rank - right.rank)
    .map((chunk) => chunk.text.replace(/^\n+|\n+$/g, ""))
    .filter(Boolean)
    .join("\n\n");
  return `${body}\n`;
}
