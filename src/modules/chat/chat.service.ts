import { GoogleGenAI } from "@google/genai";
import { productCollection } from "../products/products.model.js";

const apiKey = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_AI_MODEL || "gemini-2.5-flash";

const getAIClient = () => {
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing in environment variables");
  }

  return new GoogleGenAI({ apiKey });
};

export interface ChatHistory {
  role: "user" | "model";
  text: string;
}

export interface RecommendedProduct {
  _id: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  discountPrice: number;
  discountPercentage: number;
  stock: number;
  isAvailable: boolean;
  storeName: string;
  image: string[];
}

export interface ChatResult {
  reply: string;
  products: RecommendedProduct[];
}

type CatalogueProduct = RecommendedProduct & { description: string; isActive: boolean };

const toRecommendedProduct = (product: CatalogueProduct): RecommendedProduct => ({
  _id: product._id,
  name: product.name,
  category: product.category,
  unit: product.unit,
  price: product.price,
  discountPrice: product.discountPrice,
  discountPercentage: product.discountPercentage,
  stock: product.stock,
  isAvailable: product.isAvailable,
  storeName: product.storeName,
  image: Array.isArray(product.image) ? product.image : [],
});

const loadCatalogue = async (): Promise<CatalogueProduct[]> => {
  const products = await productCollection
    .find(
      { isActive: true },
      {
        projection: {
          name: 1,
          description: 1,
          category: 1,
          unit: 1,
          price: 1,
          discountPrice: 1,
          discountPercentage: 1,
          stock: 1,
          isAvailable: 1,
          storeName: 1,
          image: 1,
          isActive: 1,
        },
      }
    )
    .limit(120)
    .toArray();

  return products.map((product) => ({
    _id: String(product._id),
    name: String(product.name ?? ""),
    description: String(product.description ?? ""),
    category: String(product.category ?? ""),
    unit: String(product.unit ?? ""),
    price: Number(product.price ?? 0),
    discountPrice: Number(product.discountPrice ?? 0),
    discountPercentage: Number(product.discountPercentage ?? 0),
    stock: Number(product.stock ?? 0),
    isAvailable: Boolean(product.isAvailable),
    isActive: Boolean(product.isActive),
    storeName: String(product.storeName ?? "GreenBasket"),
    image: Array.isArray(product.image) ? product.image.map(String) : [],
  }));
};

const buildCataloguePrompt = (products: CatalogueProduct[]): string => {
  if (products.length === 0) {
    return "No products are currently available in the catalogue.";
  }

  return products
    .map((product, index) => {
      const effectivePrice =
        product.discountPrice > 0 ? product.discountPrice : product.price;
      const availability = !product.isAvailable
        ? "unavailable"
        : product.stock > 0
          ? `in stock (${product.stock})`
          : "out of stock";
      const discount =
        product.discountPercentage > 0
          ? `, discount: ${product.discountPercentage}%`
          : "";

      return `${index + 1}. ID: ${product._id} | ${product.name} | category: ${product.category} | price: ${product.price} BDT | current price: ${effectivePrice} BDT | unit: ${product.unit} | availability: ${availability}${discount} | store: ${product.storeName}`;
    })
    .join("\n");
};

const extractRecommendedIds = (text: string): string[] => {
  const match = text.match(/RECOMMENDED_PRODUCT_IDS\s*:\s*(\[[^\]]*\])/i);
  if (!match) return [];

  try {
    const parsed = JSON.parse(match[1]);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
};

const stripRecommendationMeta = (text: string): string => {
  return text
    .replace(/\n?\s*RECOMMENDED_PRODUCT_IDS\s*:\s*\[[^\]]*\]\s*/gi, "")
    .trim();
};

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  return String(error);
};

const isRateLimitError = (error: unknown): boolean => {
  const message = getErrorMessage(error).toLowerCase();
  return (
    message.includes("429") ||
    message.includes("resource_exhausted") ||
    message.includes("quota") ||
    message.includes("rate limit") ||
    message.includes("too many requests")
  );
};

export const generateChatResponse = async (
  message: string,
  history: ChatHistory[] = []
): Promise<ChatResult> => {
  try {
    if (!message || !message.trim()) {
      throw new Error("Message cannot be empty");
    }

    const catalogue = await loadCatalogue();
    const cataloguePrompt = buildCataloguePrompt(catalogue);

    const systemPrompt = `
You are GreenBasket AI, a friendly grocery shopping assistant for the GreenBasket store.

You must use ONLY the real product catalogue provided below when recommending or mentioning specific products.
Never invent product names, prices, stock, units, stores, or availability.
If a requested product is not in the catalogue, clearly say it is not currently available in GreenBasket and suggest the closest real alternatives from the catalogue.
If there is no good match, say so honestly.

You can help with:
1. Grocery-related questions.
2. Product recommendations from the catalogue.
3. Alternative grocery products from the catalogue.
4. Weekly grocery shopping lists using catalogue products.
5. Meal suggestions and the ingredients to buy from the catalogue.
6. Explaining product units and quantities.
7. Budget-friendly shopping using real catalogue prices.

Rules:
- Be friendly, practical, and concise.
- Use simple language and clear formatting.
- When recommending products, mention the exact product name and current price in BDT.
- Consider the customer's budget when they mention one.
- Do not mention products that are unavailable/out of stock as purchasable; if you mention them, label them clearly as unavailable/out of stock.
- If a question is unrelated to groceries, politely redirect the customer back to grocery help.
- At the very end of your response, add a final line in this exact format:
RECOMMENDED_PRODUCT_IDS: ["id1","id2"]
- Include IDs only for real catalogue products you explicitly recommended (max 6). Use [] when you are not recommending specific catalogue products.

Real GreenBasket product catalogue:
${cataloguePrompt}
`.trim();

    const contents = [
      ...history.slice(-10).map((item) => ({
        role: item.role,
        parts: [{ text: item.text }],
      })),
      {
        role: "user" as const,
        parts: [{ text: message.trim() }],
      },
    ];

    const ai = getAIClient();
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.4,
      },
    });

    const answer = response.text?.trim();

    if (!answer) {
      throw new Error("Gemini returned an empty response");
    }

    const recommendedIds = extractRecommendedIds(answer);
    const reply = stripRecommendationMeta(answer);
    const productsById = new Map(catalogue.map((product) => [product._id, product]));

    const products = recommendedIds
      .map((id) => productsById.get(id))
      .filter((product): product is CatalogueProduct => Boolean(product))
      .slice(0, 6)
      .map(toRecommendedProduct);

    return {
      reply: reply || "I couldn't generate a response. Please try again.",
      products,
    };
  } catch (error) {
    console.error("GreenBasket AI Error:", error);

    if (isRateLimitError(error)) {
      throw new Error(
        "AI_USAGE_LIMIT: The AI assistant has reached its usage limit right now. Please wait a moment and try again."
      );
    }

    const messageText = getErrorMessage(error);
    if (messageText.includes("GEMINI_API_KEY")) {
      throw new Error("AI_CONFIG: The AI assistant is not configured correctly.");
    }

    throw new Error(
      error instanceof Error ? error.message : "Failed to generate AI response"
    );
  }
};
