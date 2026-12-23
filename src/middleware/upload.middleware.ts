import type { RequestHandler } from "express";
import multer from "multer";

import { ApiError } from "../utils/api-error.js";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
    fields: 12,
    parts: 13,
    fieldSize: 64 * 1024,
  },

  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(
        new ApiError(
          400,
          "Only JPG, PNG and WEBP images are allowed.",
        ),
      );

      return;
    }

    callback(null, true);
  },
});

export const uploadCourseThumbnail: RequestHandler = (
  req,
  res,
  next,
) => {
  upload.single("thumbnail")(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return next(
          new ApiError(413, "Image size must not exceed 5 MB."),
        );
      }

      return next(
        new ApiError(400, "Invalid image upload request."),
      );
    }

    if (error) {
      return next(error);
    }

    next();
  });
};