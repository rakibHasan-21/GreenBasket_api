
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  throw new Error("GEMINI_API_KEY is missing in environment variables");
}

const ai = new GoogleGenAI({ apiKey });

const model = process.env.GEMINI_AI_MODEL || "gemini-2.5-flash";

export interface ChatHistory {
  role: "user" | "model";
  text: string;
}

export const generateChatResponse = async (
  message: string,
  history: ChatHistory[] = []
): Promise<string> => {
  try {
    if (!message || !message.trim()) {
      throw new Error("Message cannot be empty");
    }

    const systemPrompt = `
You are GreenBasket AI, a friendly grocery shopping assistant.

Your responsibilities:
1. Answer grocery-related questions.
2. Recommend grocery products.
3. Suggest alternative grocery products.
4. Create weekly grocery shopping lists.
5. Suggest ingredients for different meals.
6. Explain product units and quantities.
7. Answer general grocery questions.

Rules:
- Be friendly and helpful.
- Use simple and clear language.
- Consider the customer's budget.
- Never invent product prices or availability.
- Do not claim access to the live product catalogue.
- If a question is unrelated to groceries, politely redirect the customer.
- Keep answers concise and useful.
`;

    const contents = [
      ...history.slice(-10).map((item) => ({
        role: item.role,
        parts: [{ text: item.text }],
      })),
      {
        role: "user" as const,
        parts: [{ text: `${systemPrompt}\n\nCustomer question:\n${message}` }],
      },
    ];

    const response = await ai.models.generateContent({
      model,
      contents,
    });

    const answer = response.text;

    if (!answer) {
      throw new Error("Gemini returned an empty response");
    }

    return answer;
  } catch (error) {
    console.error("GreenBasket AI Error:", error);

    throw new Error(
      error instanceof Error
        ? error.message
        : "Failed to generate AI response"
    );
  }
};
