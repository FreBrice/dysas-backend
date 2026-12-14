import { Router } from "express";
import {
  handleLogin,
  handleLogout,
  handleRefresh,
} from "../controllers/auth.controller.js";
import { limitarLogin } from "../middlewares/rate-limit.js";

export function createAuthRouter() {
  const router = Router();

  router.post("/login", limitarLogin(), handleLogin);
  // Sin rate limit: el refresh es un opaco de 256 bits, adivinarlo es inviable.
  router.post("/refresh", handleRefresh);
  router.post("/logout", handleLogout);

  return router;
}
