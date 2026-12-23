import "dotenv/config";

import path from "node:path";
import { mkdirSync } from "node:fs";

// Root storage directory
export const UPLOAD_ROOT = path.resolve(
  process.env.UPLOAD_DIR || "uploads",
);

// Course image directory
export const COURSE_UPLOAD_DIR = path.join(
  UPLOAD_ROOT,
  "courses",
);

// Public image URL prefix
export const COURSE_IMAGE_PATH = "/api/uploads/courses";

// Create directory automatically
mkdirSync(COURSE_UPLOAD_DIR, {
  recursive: true,
});