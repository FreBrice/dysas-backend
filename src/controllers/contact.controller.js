import { createContactSchema } from "../schemas/contact.schema.js";
import { createContact } from "../models/contact.model.js";

export async function handleCreateContact(req, res) {
  const parsed = createContactSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0].message });
  }

  const { id } = await createContact(parsed.data);
  res.status(201).json({ id });
}
