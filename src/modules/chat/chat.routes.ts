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



import { Router } from "express";
import { chatController } from "./chat.controller.js";
// import { chatController } from "./chat.controller";

const chatRouter = Router();

chatRouter.post("/general", chatController);

export default chatRouter;
