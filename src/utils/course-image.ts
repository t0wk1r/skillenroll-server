import "dotenv/config";

import path from "node:path";
import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";

import {
  v2 as cloudinary,
  type UploadApiResponse,
} from "cloudinary";

import { fileTypeFromBuffer } from "file-type";

import {
  COURSE_UPLOAD_DIR,
  COURSE_IMAGE_PATH,
} from "../config/storage.js";

import { ApiError } from "./api-error.js";

// ================================
// Image Configuration
// ================================

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const CLOUD_FOLDER = "skillenroll/courses";

const allowedImageTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

// ================================
// Cloudinary Configuration
// ================================

function configureCloudinary() {
  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME?.trim();

  const apiKey =
    process.env.CLOUDINARY_API_KEY?.trim();

  const apiSecret =
    process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new ApiError(
      503,
      "Image storage is not configured.",
    );
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  return cloudName;
}

// ================================
// Extract Managed Cloudinary ID
// ================================

function getManagedPublicId(
  thumbnailUrl: string,
  cloudName: string,
): string | null {
  let url: URL;

  try {
    url = new URL(thumbnailUrl);
  } catch {
    return null;
  }

  if (
    url.protocol !== "https:" ||
    url.hostname !== "res.cloudinary.com" ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    return null;
  }

  const prefix = `/${cloudName}/image/upload/`;

  if (!url.pathname.startsWith(prefix)) {
    return null;
  }

  const relativePath =
    url.pathname.slice(prefix.length);

  const match =
    /^v\d+\/skillenroll\/courses\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|jpeg|png|webp)$/i.exec(
      relativePath,
    );

  return match
    ? `${CLOUD_FOLDER}/${match[1]}`
    : null;
}

// ================================
// Save Course Thumbnail
// ================================

export async function saveCourseThumbnail(
  file: Express.Multer.File,
): Promise<string> {
  if (!file.buffer?.length) {
    throw new ApiError(
      400,
      "The uploaded image is empty.",
    );
  }

  if (file.buffer.length > MAX_IMAGE_SIZE) {
    throw new ApiError(
      413,
      "Image size must not exceed 5 MB.",
    );
  }

  // Verify actual file signature
  const fileType = await fileTypeFromBuffer(
    file.buffer,
  ).catch(() => undefined);

  if (
    !fileType ||
    !allowedImageTypes.has(fileType.mime) ||
    fileType.mime !== file.mimetype
  ) {
    throw new ApiError(
      400,
      "Invalid image. Please upload a JPG, PNG or WEBP file.",
    );
  }

  const cloudName = configureCloudinary();

  // Generate unique image ID
  const publicId =
    `${CLOUD_FOLDER}/${randomUUID()}`;

  let result: UploadApiResponse;

  try {
    // Upload directly from memory
    result = await new Promise<UploadApiResponse>(
      (resolve, reject) => {
        const stream =
          cloudinary.uploader.upload_stream(
            {
              resource_type: "image",
              type: "upload",
              public_id: publicId,
              overwrite: false,
              allowed_formats: [
                "jpg",
                "jpeg",
                "png",
                "webp",
              ],
            },
            (error, uploaded) => {
              if (error || !uploaded) {
                reject(
                  error ??
                    new Error("No upload result."),
                );

                return;
              }

              resolve(uploaded);
            },
          );

        stream.once("error", reject);
        stream.end(file.buffer);
      },
    );
  } catch {
    throw new ApiError(
      502,
      "Image upload failed. Please try again.",
    );
  }

  // Verify returned Cloudinary image URL
  if (
    result.public_id !== publicId ||
    getManagedPublicId(
      result.secure_url,
      cloudName,
    ) !== publicId
  ) {
    if (result.public_id === publicId) {
      await cloudinary.uploader
        .destroy(publicId, {
          resource_type: "image",
          type: "upload",
          invalidate: true,
        })
        .catch(() => undefined);
    }

    throw new ApiError(
      502,
      "Image storage returned an unexpected URL.",
    );
  }

  return result.secure_url;
}

// ================================
// Delete Course Thumbnail
// ================================

export async function deleteCourseThumbnail(
  thumbnailUrl?: string | null,
): Promise<void> {
  if (!thumbnailUrl) return;

  // ================================
  // Delete Legacy Local Image
  // ================================

  const localPrefix = `${COURSE_IMAGE_PATH}/`;

  if (thumbnailUrl.startsWith(localPrefix)) {
    const filename =
      thumbnailUrl.slice(localPrefix.length);

    const validFilename =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/i;

    if (validFilename.test(filename)) {
      await rm(
        path.join(COURSE_UPLOAD_DIR, filename),
        { force: true },
      );
    }

    return;
  }

  // ================================
  // Delete Cloudinary Image
  // ================================

  if (
    !thumbnailUrl.startsWith(
      "https://res.cloudinary.com/",
    )
  ) {
    return;
  }

  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME?.trim();

  if (!cloudName) {
    throw new ApiError(
      503,
      "Image storage is not configured.",
    );
  }

  const publicId = getManagedPublicId(
    thumbnailUrl,
    cloudName,
  );

  // Ignore images not managed by this app
  if (!publicId) return;

  configureCloudinary();

  try {
    const result =
      await cloudinary.uploader.destroy(
        publicId,
        {
          resource_type: "image",
          type: "upload",
          invalidate: true,
        },
      );

    if (
      result.result !== "ok" &&
      result.result !== "not found"
    ) {
      throw new Error(
        "Unexpected deletion result.",
      );
    }
  } catch {
    throw new ApiError(
      502,
      "Image cleanup failed.",
    );
  }
}