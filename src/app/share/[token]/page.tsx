import { SharePlanViewer } from "@/components/share-plan-viewer";

export default async function SharePlanPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <SharePlanViewer token={token} />;
}
