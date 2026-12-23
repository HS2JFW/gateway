import { redirect } from "next/navigation";
import { getDecryptedOAuthConfig } from "@/data/config-store";
import { getCurrentSessionUser } from "@/data/session";
import { LoginCard } from "@/components/auth/LoginCard";

export const dynamic = "force-dynamic";

export default async function LoginPage(props: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const user = await getCurrentSessionUser();
  const params = await props.searchParams;

  if (user) {
    if (params.next && params.next.startsWith("/") && !params.next.startsWith("//")) {
      redirect(params.next);
    }
    redirect(user.role === "applicant" ? "/my-applications" : "/admin");
  }

  const oauth = getDecryptedOAuthConfig();

  return (
    <LoginCard
      googleEnabled={Boolean(oauth.googleClientId && oauth.googleClientSecret)}
      lineEnabled={Boolean(oauth.lineChannelId && oauth.lineChannelSecret)}
      initialError={params.error}
      nextPath={params.next}
    />
  );
}
