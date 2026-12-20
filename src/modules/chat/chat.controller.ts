import { Request, Response } from "express";
import { generateChatResponse } from "./chat.service.js";

export const chatController = async (
  req: Request,
  res: Response
) => {
  try {
    const { message, history = [] } = req.body;

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 2000
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid message (max 2000 characters).",
      });
    }

    if (
      !Array.isArray(history) ||
      history.length > 20 ||
      history.some(
        (item) =>
          !item ||
          !["user", "model"].includes(item.role) ||
          typeof item.text !== "string" ||
          item.text.length > 4000
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid chat history.",
      });
    }

    const result = await generateChatResponse(
      message.trim(),
      history
    );

    return res.status(200).json({
      success: true,
      message: "AI response generated successfully",
      data: result,
    });
  } catch (error) {
    console.error("Chat Controller Error:", error);

    const message =
      error instanceof Error ? error.message : "AI assistant is temporarily unavailable.";

    if (message.startsWith("AI_USAGE_LIMIT:")) {
      return res.status(429).json({
        success: false,
        message: message.replace("AI_USAGE_LIMIT:", "").trim(),
      });
    }

    if (message.startsWith("AI_CONFIG:")) {
      return res.status(503).json({
        success: false,
        message: message.replace("AI_CONFIG:", "").trim(),
      });
    }

    return res.status(500).json({
      success: false,
      message: "AI assistant is temporarily unavailable. Please try again.",
    });
  }
};
