import { handleCatalog } from "./handle.js";

export default function handler(req, res) {
  return handleCatalog(req, res, "notifications");
}
