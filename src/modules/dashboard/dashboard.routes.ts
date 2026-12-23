import { Router } from "express";

import {
  requireAuth,
} from "../../middleware/auth.middleware.js";

import {
  getOverview,
} from "./dashboard.controller.js";

const router = Router();

router.use(requireAuth);

router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

router.get("/overview", getOverview);

export default router;