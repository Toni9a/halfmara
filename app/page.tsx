import AuthLanding from "./auth-landing";
import Planner from "./planner";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getCurrentUser();
  return user ? <Planner user={user} /> : <AuthLanding />;
}
