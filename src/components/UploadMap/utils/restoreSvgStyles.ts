// Adapted from the pinned AFMG style writer:
// https://github.com/Azgaar/Fantasy-Map-Generator/blob/386e0f447bc9d3b945e40b0bb123179662734284/src/generators/styles.ts
type StoredStyleNode = {
  attrs?: Record<string, string | number | boolean | null>;
  options?: Record<string, unknown>;
  [key: string]: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateNode(
  value: unknown,
  path: string,
): asserts value is StoredStyleNode {
  if (!isRecord(value)) {
    throw new Error(
      `Invalid AFMG styles section (48): ${path} must be an object.`,
    );
  }
  for (const [key, child] of Object.entries(value)) {
    if (key === "attrs") {
      if (
        !isRecord(child) ||
        !Object.values(child).every(
          (attribute) =>
            attribute === null ||
            typeof attribute === "string" ||
            typeof attribute === "boolean" ||
            (typeof attribute === "number" && Number.isFinite(attribute)),
        )
      ) {
        throw new Error(
          `Invalid AFMG styles section (48): ${path}.attrs contains invalid attributes.`,
        );
      }
    } else if (key === "options") {
      if (!isRecord(child)) {
        throw new Error(
          `Invalid AFMG styles section (48): ${path}.options must be an object.`,
        );
      }
    } else {
      validateNode(child, `${path}.${key}`);
    }
  }
}

export function readStoredSvgStyles(
  section: string | undefined,
  version: string,
): Record<string, StoredStyleNode> | undefined {
  const [major, minor] = version.split(".").map(Number);
  if (!(major > 1 || (major === 1 && minor >= 150))) return undefined;
  if (!section?.trim()) {
    throw new Error(
      `Missing AFMG styles section (48) for map version ${version}.`,
    );
  }
  let value: unknown;
  try {
    value = JSON.parse(section);
  } catch {
    throw new Error("Invalid AFMG styles section (48): malformed JSON.");
  }
  if (!isRecord(value)) {
    throw new Error(
      "Invalid AFMG styles section (48): expected a layer-style object.",
    );
  }
  for (const [layer, node] of Object.entries(value)) validateNode(node, layer);
  return value as Record<string, StoredStyleNode>;
}

export function restoreSvgStyles(
  svg: SVGSVGElement,
  styles: Record<string, StoredStyleNode> | undefined,
): string[] {
  const issues: string[] = [];
  const layers = Array.from(svg.querySelectorAll("[data-layer]"));
  // These renderer-owned elements do not carry data-group markers.
  // https://github.com/Azgaar/Fantasy-Map-Generator/blob/386e0f447bc9d3b945e40b0bb123179662734284/src/renderers/draw-ocean.ts
  // https://github.com/Azgaar/Fantasy-Map-Generator/blob/386e0f447bc9d3b945e40b0bb123179662734284/src/renderers/draw-scalebar.ts
  // https://github.com/Azgaar/Fantasy-Map-Generator/blob/4dd8da5464d9b5879eb06bdfce84afc38fcbebf0/src/renderers/draw-legend.ts
  const fixedTargets: Record<string, string> = {
    "ocean.base": "#oceanBase",
    "scaleBar.back": "#scaleBarBack",
    "legend.box": "#legendBox",
  };

  const write = (element: Element, node: StoredStyleNode, path: string) => {
    for (const [name, value] of Object.entries(node.attrs ?? {})) {
      if (value === null) element.removeAttribute(name);
      else element.setAttribute(name, String(value));
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === "attrs" || key === "options") continue;
      const groups =
        key === "groups"
          ? Object.entries(value as Record<string, StoredStyleNode>)
          : ([[key, value as StoredStyleNode]] as const);
      for (const [group, child] of groups) {
        const fixedTarget = fixedTargets[`${path}.${group}`];
        const matches = Array.from(
          element.querySelectorAll("[data-group]"),
        ).filter((candidate) => candidate.getAttribute("data-group") === group);
        // 1.152.1 keeps one background per legend box; other groups retain first-match behavior.
        const targets =
          path === "legend" && group === "box" ? matches : matches.slice(0, 1);
        if (!targets.length && fixedTarget) {
          const target = element.querySelector(fixedTarget);
          if (target) targets.push(target);
        }
        // AFMG leaves the legend empty when no legend has been drawn.
        if (
          !targets.length &&
          path === "legend" &&
          group === "box" &&
          !element.hasChildNodes()
        )
          continue;
        if (targets.length) {
          for (const target of targets)
            write(target, child, `${path}.${group}`);
        } else if (child.attrs && Object.keys(child.attrs).length) {
          issues.push(
            `Saved SVG style "${path}.${group}" has no matching group; its source data is retained.`,
          );
        }
      }
    }
  };

  for (const [layer, node] of Object.entries(styles ?? {})) {
    const target =
      layer === "map"
        ? svg
        : layers.find(
            (element) => element.getAttribute("data-layer") === layer,
          );
    if (target) write(target, node, layer);
    else {
      issues.push(
        `Saved SVG style layer "${layer}" has no matching element; its source data is retained.`,
      );
    }
  }
  issues.push(...restoreHatchPatterns(svg));
  return issues;
}

// Adapted from the pinned AFMG coloured-hatch restorer; keep all lookups map-local.
// https://github.com/Azgaar/Fantasy-Map-Generator/blob/4536054599811565ee63fff365f28644ddcd29b7/src/renderers/hatches.ts
function restoreHatchPatterns(svg: SVGSVGElement): string[] {
  const issues: string[] = [];
  const definitions = new Map(
    Array.from(svg.querySelectorAll("[id]")).map((element) => [
      element.id,
      element,
    ]),
  );
  const fills = new Set<string>();
  for (const element of svg.querySelectorAll<SVGElement>("[fill], [style]")) {
    const attribute = element.getAttribute("fill");
    if (attribute) fills.add(attribute);
    if (element.style.fill) fills.add(element.style.fill);
  }
  for (const fill of fills) {
    const match = /^url\(#(hatch\d+)(?:-([\da-f]{6}))?\)$/.exec(fill);
    if (!match) continue;
    const id = fill.slice(5, -1);
    if (definitions.has(id)) continue;
    const base = definitions.get(match[1]);
    if (
      !base ||
      base.localName !== "pattern" ||
      !base.parentNode ||
      !match[2]
    ) {
      issues.push(
        `Saved SVG hatch "${id}" could not be restored: its base pattern is missing.`,
      );
      continue;
    }
    const pattern = base.cloneNode(true) as SVGPatternElement;
    pattern.id = id;
    const color = `#${match[2]}`;
    for (const element of pattern.querySelectorAll<SVGElement>("*")) {
      if (element.style.stroke) element.style.stroke = color;
      if (element.style.fill) element.style.fill = color;
    }
    base.parentNode.appendChild(pattern);
    definitions.set(id, pattern);
  }
  return issues;
}
