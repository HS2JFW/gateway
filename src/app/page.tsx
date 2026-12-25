import { listStationApplications } from "@/data/applications-repo";
import { getPublicSiteConfig } from "@/data/config-store";
import { getCurrentSessionUser } from "@/data/session";
import { getGatewayDataset } from "@/data/sheets-repository";
import { mergeApplicationsIntoStations } from "@/domain/ar01-map-merge";
import { applyPdpaLocationPrivacy } from "@/domain/location-privacy";
import { GatewayExplorer } from "@/components/GatewayExplorer";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [dataset, siteConfig, sessionUser, applications] = await Promise.all([
    getGatewayDataset(),
    Promise.resolve(getPublicSiteConfig()),
    getCurrentSessionUser(),
    Promise.resolve(listStationApplications()),
  ]);

  const mergedStations = mergeApplicationsIntoStations(
    dataset.stations,
    applications,
  );
  const publicStations = siteConfig.map.pdpaLocationPrivacy
    ? applyPdpaLocationPrivacy(mergedStations, siteConfig.map.pdpaBlurRadiusKm)
    : mergedStations;

  const mergedDataset = {
    ...dataset,
    stations: publicStations,
  };

  return (
    <GatewayExplorer
      initialDataset={mergedDataset}
      siteConfig={siteConfig}
      currentUser={
        sessionUser
          ? { name: sessionUser.name, role: sessionUser.role }
          : null
      }
    />
  );
}
