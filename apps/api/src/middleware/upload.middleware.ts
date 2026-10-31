import multer from "multer";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

// Reads a form with an optional "file".
// Kept in memory and only saved after validation passes
export const singleFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
}).single("file");
