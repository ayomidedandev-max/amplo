import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/brand";

// Lets people "Add to Home Screen" so the app opens like a normal app (needed for notifications on iPhone).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: "Plan and post to all your organization's social accounts in one place.",
    start_url: "/home",
    display: "standalone",
    background_color: "#6c3bff", // the phone's own launch screen matches the Amplo splash
    theme_color: "#6c3bff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
