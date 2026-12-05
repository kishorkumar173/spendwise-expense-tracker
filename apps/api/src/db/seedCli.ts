import "dotenv/config";
import { initDatabase } from "./store.js";

initDatabase()
  .then((mode) => {
    console.log(`Seed/init complete in ${mode} mode.`);
    process.exit(0);
  })
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
