import { Router } from "express";
import { handleCreateContact } from "../controllers/contact.controller.js";
import { limitarContactos } from "../middlewares/rate-limit.js";

export function createContactRouter() {
  const router = Router();

  router.post("/", limitarContactos(), handleCreateContact);

  return router;
}
