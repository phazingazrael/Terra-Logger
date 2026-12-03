import { Stack, Typography } from "@mui/material";
import type { AtlasBlockPlugin } from "../../../../definitions/Atlas";
import type { TLCity } from "../../../../definitions/TerraLogger";
import { CapitalBadge } from "../../../../styles";
import { SvgImage } from "../../../Util/svgImage";
import { Link } from "react-router-dom";
import { formatNameMeaning, getAtlasEntityReference } from "../pluginUtils";

export const cityBlockPlugins: Record<string, AtlasBlockPlugin> = {
  cityMapLink: {
    type: "cityMapLink",
    label: "City Map Link",
    shouldRender: ({ context }) => {
      const city = context.entity as TLCity;
      return Boolean(city.mapLink?.trim());
    },
    Render: ({ block, context }) => {
      const city = context.entity as TLCity;
      if (!city.mapLink) return <p>No map link available.</p>;
      return (
        <div>
          <a
            style={{ alignSelf: "center" }}
            href={city.mapLink}
            target="_blank"
            rel="noreferrer"
          >
            {(block.props.text ?? "View Map") as string}
          </a>
          <object
            data={`${city.mapLink}&preview=1`}
            style={{
              width: "100%",
              minHeight: "9vh",
            }}
          >
            <p>Alternative content description: This is a map of the city.</p>
          </object>
        </div>
      );
    },
  },
  cityHeader: {
    type: "cityHeader",
    label: "City Header",
    Render: ({ context }) => {
      const city = context.entity as TLCity;
      const countryReference = getAtlasEntityReference(
        context,
        city.country,
        "country",
      );
      return (
        <div className="header content-grid">
          <div className="image">
            <SvgImage
              className="image"
              svg={city?.coaSVG}
              alt={`${city?.name ?? "City"} coat of arms`}
            />
          </div>
          <div className="info">
            <Typography color="text.secondary" variant="h1">
              {city?.name}
            </Typography>
            <div className="meta">
              <Stack direction="column" spacing={1} sx={{ width: "100%" }}>
                <Typography color="text.secondary" component="h3">
                  {city.country?.id === 0 ? (
                    "A neutral city"
                  ) : (
                    <>
                      Country:{" "}
                      {countryReference ? (
                        <Link to={countryReference.href}>
                          {city.country?.name || countryReference.label}
                        </Link>
                      ) : (
                        city.country?.name
                      )}
                    </>
                  )}
                </Typography>
                {city.country?.id === 0 && city.government ? (
                  <Typography color="text.secondary" component="h3">
                    Local government: {city.government.formName}
                  </Typography>
                ) : null}
                <Typography color="text.secondary" component="h3">
                  Population: {city?.population}
                </Typography>
                <Typography color="text.secondary" component="h3">
                  Size: {city?.size}
                </Typography>
                {city.nameMeaning ? (
                  <Stack
                    direction="row"
                    spacing={0.75}
                    useFlexGap
                    flexWrap="wrap"
                  >
                    <Typography
                      color="text.secondary"
                      component="h3"
                      sx={{ fontWeight: 700 }}
                    >
                      Name meaning
                    </Typography>
                    <Typography
                      color="text.secondary"
                      component="span"
                      sx={{ fontStyle: "italic" }}
                    >
                      {formatNameMeaning(city.nameMeaning)}
                    </Typography>
                  </Stack>
                ) : null}
                {city?.capital && city.country?.id !== 0 && (
                  <Typography
                    color="text.secondary"
                    component="h3"
                    style={CapitalBadge}
                    className="capital-badge"
                  >
                    🏛️ Capital
                  </Typography>
                )}
              </Stack>
            </div>
          </div>
        </div>
      );
    },
  },
};
