import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import ImportArchive from "./import-archive";

export const dynamic = "force-dynamic";

export default async function HealthArchiveImport() {
  const user = await getCurrentUser();
  if (!user) redirect("/");

  return (
    <main style={{ maxWidth: 580, margin: "60px auto", padding: "0 24px" }}>
      <h1>Import health history</h1>
      <p>Signed in as {user.name}. This fills gaps in your daily measurements and adds workout history to your private feed.</p>
      <ImportArchive />
    </main>
  );
}
