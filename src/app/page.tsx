import { getGatewayDataset } from "@/data/sheets-repository";
import { GatewayExplorer } from "@/components/GatewayExplorer";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const dataset = await getGatewayDataset();
  return <GatewayExplorer initialDataset={dataset} />;
}
