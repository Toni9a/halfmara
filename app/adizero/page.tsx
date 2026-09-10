import type { Metadata } from "next";
import ShoeExperience from "./shoe-experience";

export const metadata: Metadata = {
  title: "Adizero — Race Lab",
  description: "An interactive Three.js exploration of an Adizero-inspired racing shoe.",
};

export default function AdizeroPage() {
  return <ShoeExperience />;
}
