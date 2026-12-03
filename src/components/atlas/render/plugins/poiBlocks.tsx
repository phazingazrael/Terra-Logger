import { Box, Chip, Typography } from "@mui/material";
import type { AtlasBlockPlugin } from "../../../../definitions/Atlas";
import type { TLPointOfInterest } from "../../../../definitions/TerraLogger";
import { MapIcon } from "../../../icons/MapIcon";

export const poiBlockPlugins: Record<string, AtlasBlockPlugin> = {
  poiHeader: {
    type: "poiHeader",
    label: "Point of Interest Header",
    Render: ({ context }) => {
      if (context.sourceType !== "poi") return null;
      const poi = context.entity as TLPointOfInterest;
      return (
        <div>
          <Typography
            variant="h3"
            component="h1"
            gutterBottom
            sx={{ fontWeight: "bold", textAlign: "center" }}
          >
            {poi.name}
          </Typography>
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1,
              mb: 2,
            }}
          >
            {poi.icon ? (
              <MapIcon icon={poi.icon} label={poi.name} size={32} />
            ) : null}
            <Chip label="Point of Interest" />
          </Box>
        </div>
      );
    },
  },
};
