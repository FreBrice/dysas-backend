import { Router } from "express";
import {
  handleCreateContact,
  handleListContacts,
} from "../controllers/contact.controller.js";
import { requireAuth } from "../middlewares/require-auth.js";
import { limitarContactos } from "../middlewares/rate-limit.js";

export function createContactRouter() {
  const router = Router();

  router.post("/", limitarContactos(), handleCreateContact);
  router.get("/", requireAuth, handleListContacts);

  return router;
}
