import { Router } from "express";
import { handleLogin } from "../controllers/auth.controller.js";
import { limitarLogin } from "../middlewares/rate-limit.js";

export function createAuthRouter() {
  const router = Router();

  router.post("/login", limitarLogin(), handleLogin);

  return router;
}
