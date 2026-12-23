import { getPublicSiteConfig } from "@/data/config-store";
import { getGatewayDataset } from "@/data/sheets-repository";
import { GatewayExplorer } from "@/components/GatewayExplorer";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [dataset, siteConfig] = await Promise.all([
    getGatewayDataset(),
    Promise.resolve(getPublicSiteConfig()),
  ]);
  return (
    <GatewayExplorer initialDataset={dataset} siteConfig={siteConfig} />
  );
}
