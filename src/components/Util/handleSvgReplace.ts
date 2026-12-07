import { defaultMapTransform, viewportToMap } from "../Map/camera";

type svgData = {
  svg: string;
  height: number;
  width: number;
};

export const handleSvgReplace = (host: HTMLElement, data: svgData) => {
  host.innerHTML = data.svg;

  resizeSvgMap(host, data.width, data.height);

  return data;
};

export function resizeSvgMap(host: HTMLElement, width: number, height: number): void {
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const transform = defaultMapTransform({ width, height }, viewport);
  if (!transform) return;

  // assign SVG elements to variables
  const mapItem = host.querySelector("#map");
  const viewBox = mapItem?.querySelector("#viewbox");

  if (!mapItem || !viewBox) return;

  mapItem.setAttribute("height", String(viewport.height));
  mapItem.setAttribute("width", String(viewport.width));
  viewBox.setAttribute("height", String(viewport.height));
  viewBox.setAttribute("width", String(viewport.width));
  viewBox.setAttribute(
    "transform",
    `translate(${transform.x} ${transform.y}) scale(${transform.scale})`,
  );

  // Keep the imported ocean texture aligned in map coordinates on resize.
  const topLeft = viewportToMap({ x: 0, y: 0 }, transform);
  const bottomRight = viewportToMap({ x: viewport.width, y: viewport.height }, transform);
  const x = Math.min(0, topLeft.x);
  const y = Math.min(0, topLeft.y);
  const right = Math.max(width, bottomRight.x);
  const bottom = Math.max(height, bottomRight.y);
  const oceanBase = mapItem.querySelector("#oceanBase");
  const oceanPattern = mapItem.querySelector("#oceanPattern > rect");
  for (const rect of [oceanBase, oceanPattern]) {
    if (!rect) continue;
    rect.setAttribute("x", String(x));
    rect.setAttribute("y", String(y));
    rect.setAttribute("width", String(right - x));
    rect.setAttribute("height", String(bottom - y));
  }
}
