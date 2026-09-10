import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "raw.githubusercontent.com",
        pathname: "/hasaneyldrm/exercises-dataset/main/videos/**",
      },
    ],
  },
  outputFileTracingIncludes: {
    "/api/wallpaper/live": ["./assets/wallpaper-base.png"],
    "/api/wallpaper/demo": ["./assets/wallpaper-base.png"],
  },
};

export default nextConfig;
