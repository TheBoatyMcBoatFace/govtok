// assets/js/generator.js
import { initGenerator } from "./form.js";

(async () => {
  try {
    await initGenerator();
  } catch (e) {
    console.error("Generator init failed:", e);
  }
})();
