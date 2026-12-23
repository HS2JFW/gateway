import { getPublicSiteConfig } from "@/data/config-store";
import { getCurrentSessionUser } from "@/data/session";
import { getGatewayDataset } from "@/data/sheets-repository";
import { GatewayExplorer } from "@/components/GatewayExplorer";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [dataset, siteConfig, sessionUser] = await Promise.all([
    getGatewayDataset(),
    Promise.resolve(getPublicSiteConfig()),
    getCurrentSessionUser(),
  ]);
  return (
    <GatewayExplorer
      initialDataset={dataset}
      siteConfig={siteConfig}
      currentUser={
        sessionUser
          ? { name: sessionUser.name, role: sessionUser.role }
          : null
      }
    />
  );
}
