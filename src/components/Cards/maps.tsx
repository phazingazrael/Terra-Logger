import { Card, CardContent, CardMedia, Typography } from "@mui/material";
import { useOutletContext } from "react-router-dom";

import rgbToRgba from "../Util/rgb2rgba";

import "./cards.css";
import type { Context } from "../../definitions/Common";

const MapsCard: React.FC<MapsCardProps> = ({
  handleMapSelect,
  selected,
  id,
  info,
}) => {
  const { Theme }: Context = useOutletContext();

  let themeColor = null;

  if (Theme.palette.mode === "dark") {
    themeColor = Theme.palette.primary.dark;
  } else if (Theme.palette.mode === "light") {
    themeColor = Theme.palette.primary.light;
  }

  return (
    <Card>
      <CardMedia
        sx={{
          backgroundColor: Theme
            ? rgbToRgba(themeColor as string, 0.5 as number)
            : "",
        }}
        title={info.name}
      >
        <input
          type="checkbox"
          aria-label={`Select map ${info.name}`}
          checked={selected}
          onChange={(event) => handleMapSelect(id, event.target.checked)}
        />
      </CardMedia>
      <CardContent>
        <Typography gutterBottom variant="h5" component="div">
          {info.name}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Seed: {info.seed}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Map Version: {info.ver}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Width: {info.width} x Height: {info.height}
        </Typography>
      </CardContent>
    </Card>
  );
};
type MapsCardProps = {
  handleMapSelect: (mapId: string, checked: boolean) => void;
  selected: boolean;
  id: string;
  info: {
    name: string;
    seed: string;
    width: number;
    height: number;
    ID: string;
    ver: string;
  };
  mapId: string;
  settings: {
    mapName: string;
    distanceUnit: string;
  };
  SVG: string;
  svgMod: string;
};
export default MapsCard;
