// import { Request, Response, Router } from "express";
// import { GoogleGenAI } from "@google/genai";
// import "dotenv/config";

// export const chatRouter = Router();

// const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// chatRouter.get("/general", async (req: Request, res: Response) => {
//   const interaction = await ai.interactions.create({
//     model: process.env.GEMINI_AI_MODEL,
//     input: "how earth rotates",
//   });
//   console.log(interaction.output_text);
//   res.send(interaction.output_text);
// });

// chatRouter.get("/stream", async (req, res) => {
// //   res.setHeader("Content-Type");
//   const stream = await ai.interactions.create({
//     model: process.env.GEMINI_AI_MODEL,
//     input: "Explain how AI works",
//     stream: true,
//   });
//   console.log('object')
//   for await (const event of stream) {
//   console.log(event);
//   res.end()
// }
// });





// ----------------------------------------------------------------------------------------------------



import { Router, type NextFunction, type Request, type Response } from "express";
import { chatController } from "./chat.controller.js";

const chatRouter = Router();
const webUrl = process.env.WEB_URL ?? "http://localhost:3000";

const requireAuth = async (
  req: Request & { user?: { id: string; role?: string } },
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const cookie = req.headers.cookie;

    if (!cookie) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }

    const response = await fetch(`${webUrl}/api/auth/get-session`, {
      headers: { cookie },
    });

    const session = (await response.json()) as {
      user?: { id?: string; role?: string };
    } | null;

    if (!response.ok || !session?.user?.id) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }

    const role =
      typeof session.user.role === "string"
        ? session.user.role.trim().toLowerCase()
        : "";

    if (role && role !== "customer") {
      res.status(403).json({ success: false, message: "Forbidden" });
      return;
    }

    req.user = {
      id: session.user.id,
      ...(role ? { role } : {}),
    };
    next();
  } catch (error) {
    console.error("Chat Auth Error:", error);
    res.status(401).json({ success: false, message: "Unauthorized" });
  }
};

chatRouter.post("/general", requireAuth, chatController);

export default chatRouter;
