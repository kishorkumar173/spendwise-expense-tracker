import "dotenv/config";
import { createApp } from "./app.js";
import { initDatabase } from "./db/store.js";
import { startRecurringWorker } from "./services/recurring.js";

const PORT = Number(process.env.PORT || 3001);

async function bootstrap() {
  await initDatabase();
  startRecurringWorker();

  const app = createApp();
  app.listen(PORT, () => {
    console.log(`SpendWise API running on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error("Failed to start SpendWise API:", err);
  process.exit(1);
});
