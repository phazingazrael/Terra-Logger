import { handleSvgReplace, resizeSvgMap } from "../Util/handleSvgReplace";

type LegacyMap = {
  id: string;
  svg: string;
  width: number;
  height: number;
};

export class MapSceneController {
  private host: HTMLElement | null = null;
  private map: LegacyMap | null = null;
  private resizeFrame: number | null = null;

  attach(host: HTMLElement): void {
    this.detach();
    this.host = host;
    window.addEventListener("resize", this.scheduleResize);
    if (this.map) handleSvgReplace(host, this.map);
  }

  setMap(map: LegacyMap | null): void {
    if (
      this.map?.id === map?.id &&
      this.map?.svg === map?.svg &&
      this.map?.width === map?.width &&
      this.map?.height === map?.height
    ) return;

    this.cancelResize();
    this.map = map;
    if (!this.host) return;
    if (map) handleSvgReplace(this.host, map);
    else this.host.replaceChildren();
  }

  detach(): void {
    window.removeEventListener("resize", this.scheduleResize);
    this.cancelResize();
    this.host?.replaceChildren();
    this.host = null;
  }

  private scheduleResize = (): void => {
    if (this.resizeFrame !== null || !this.host || !this.map) return;
    this.resizeFrame = requestAnimationFrame(() => {
      this.resizeFrame = null;
      if (this.host && this.map) {
        resizeSvgMap(this.host, this.map.width, this.map.height);
      }
    });
  };

  private cancelResize(): void {
    if (this.resizeFrame === null) return;
    cancelAnimationFrame(this.resizeFrame);
    this.resizeFrame = null;
  }
}
