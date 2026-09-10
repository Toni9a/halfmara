import Link from "next/link";
import type { Metadata } from "next";
import { getPublicProfiles } from "@/lib/public-profile-data";
import styles from "./public-profile.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Public Profiles | The Full Week",
  description: "View shared training progress from The Full Week community.",
};

export default async function PublicProfilesPage() {
  const profiles = await getPublicProfiles();

  return (
    <main className={styles.publicShell}>
      <header className={styles.publicNav}>
        <Link href="/">THE FULL WEEK</Link>
        <span>VIEW ONLY</span>
      </header>
      <section className={styles.directoryHero}>
        <p>PUBLIC TRAINING PROFILES</p>
        <h1>PROGRESS,<br />SHARED.</h1>
        <span>Weekly runs, lifts and exercise progression. No login required.</span>
      </section>
      <section className={styles.profileDirectory} aria-labelledby="available-profiles">
        <div className={styles.sectionHeading}>
          <h2 id="available-profiles">AVAILABLE PROFILES</h2>
          <span>{profiles.length.toString().padStart(2, "0")}</span>
        </div>
        {profiles.length > 0 ? (
          <div className={styles.profileGrid}>
            {profiles.map((profile, index) => (
              <Link className={styles.profileCard} href={`/profiles/${profile.slug}`} key={profile.slug}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <h3>{profile.name}</h3>
                <div>
                  <strong>{profile.weeksLogged}</strong><small>WEEKS LOGGED</small>
                  <strong>{profile.completedSessions}</strong><small>TASKS COMPLETE</small>
                </div>
                <b>VIEW PROFILE →</b>
              </Link>
            ))}
          </div>
        ) : (
          <div className={styles.emptyProfiles}>
            <strong>NO PUBLIC PROFILES YET.</strong>
            <span>Signed-in athletes can enable sharing from the Share menu.</span>
          </div>
        )}
      </section>
    </main>
  );
}
