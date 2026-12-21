import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";

// HTTPS (self-signed) so phones on your Wi-Fi can use the camera and motion sensors.
// NO_SSL=1 serves plain HTTP for desktop previews: localhost is already a secure context.
export default defineConfig({
  plugins: [react(), ...(process.env.NO_SSL ? [] : [basicSsl()])],
  server: { host: true },
});
