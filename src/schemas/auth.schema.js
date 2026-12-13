import { z } from "zod";

export const loginSchema = z.object(
  {
    email: z
      .string({ error: "Escribe tu correo." })
      .trim()
      .toLowerCase()
      .max(254, "El correo es demasiado largo.")
      .email("El correo no es válido."),
    password: z
      .string({ error: "Escribe tu contraseña." })
      .min(12, "Escribe tu contraseña.")
      .max(128, "La contraseña no puede superar los 128 caracteres."),
  },
  { error: "Los datos enviados no son válidos." },
);
