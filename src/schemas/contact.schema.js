import { z } from "zod";

export const createContactSchema = z.object(
  {
    nombres: z
      .string({ error: "Escribe tus nombres." })
      .trim()
      .min(2, "Los nombres deben tener al menos 2 caracteres.")
      .max(100, "Los nombres no pueden superar los 100 caracteres."),
    telefono: z
      .string({ error: "Escribe tu teléfono." })
      .trim()
      .regex(/^[0-9 ()+-]{6,20}$/, "El teléfono no es válido."),
    correo: z
      .string({ error: "Escribe tu correo." })
      .trim()
      .toLowerCase()
      .max(254, "El correo es demasiado largo.")
      .email("El correo no es válido."),
    mensaje: z
      .string({ error: "Escribe tu mensaje." })
      .trim()
      .min(5, "El mensaje debe tener al menos 5 caracteres.")
      .max(2000, "El mensaje no puede superar los 2000 caracteres."),
    privacidad: z.boolean({
      error: "Indica si aceptas o rechazas el aviso de privacidad.",
    }),
  },
  { error: "Los datos enviados no son válidos." },
);
