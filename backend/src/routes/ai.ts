import { Router } from 'express';
import { z } from 'zod';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { StoreProduct } from '../models/StoreProduct';
import { aiChatLimiter } from '../middleware/security';

const router = Router();

const chatSchema = z.object({
  message: z.string().min(1).max(1000),
  cityId: z.string().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1000),
      })
    )
    .max(12)
    .optional()
    .default([]),
});

interface AiStructuredResponse {
  reply: string;
  sentiment: {
    mood: string;
    label: string;
    emoji: string;
  };
  productIds: string[];
}

function parseAiJson(raw: string): AiStructuredResponse | null {
  try {
    const cleaned = raw
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as Partial<AiStructuredResponse>;
    if (!parsed || typeof parsed.reply !== 'string') return null;
    return {
      reply: parsed.reply,
      sentiment: {
        mood: parsed.sentiment?.mood || 'curious',
        label: parsed.sentiment?.label || 'Helpful Mode',
        emoji: parsed.sentiment?.emoji || '✨',
      },
      productIds: Array.isArray(parsed.productIds)
        ? parsed.productIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return null;
  }
}

function localFallbackAssistant(
  message: string,
  catalog: Array<{
    _id: string;
    name: string;
    brand: string;
    category: string;
    priceRupees: number;
    description: string;
  }>
): AiStructuredResponse {
  const lower = message.toLowerCase();
  let mood = 'curious';
  let label = 'Exploring Options';
  let emoji = '🛍️';
  let intro = 'Here are some great picks available in your area right now:';

  if (/tired|exhausted|sleepy|stress|sad|down|headache|long day/.test(lower)) {
    mood = 'tired';
    label = 'Comfort & Recharge';
    emoji = '☕';
    intro =
      'Sounds like you need something comforting and easy! Here are quick, feel-good picks you can get in ~15 mins:';
  } else if (/confus|unsure|which|help|decide|suggest|recommend|what should/.test(lower)) {
    mood = 'confused';
    label = 'Helping You Decide';
    emoji = '🤔';
    intro =
      'No worries at all — I picked a few top-rated local favorites to make choosing easy:';
  } else if (/sweet|dessert|mithai|chocolate|cake|celebrat|party|happy/.test(lower)) {
    mood = 'celebrating';
    label = 'Sweet & Celebratory';
    emoji = '🎉';
    intro = 'Love the vibe! These treats and festive picks are ready for fast local delivery:';
  } else if (/hungry|snack|chips|food|dinner|lunch|meal|spicy|crav/.test(lower)) {
    mood = 'hungry';
    label = 'Craving & Hungry';
    emoji = '😋';
    intro = 'Got your cravings covered! Check out these fresh picks available right now:';
  } else if (/cheap|budget|offer|discount|save|under/.test(lower)) {
    mood = 'budget_conscious';
    label = 'Value & Deals';
    emoji = '💸';
    intro = 'Here are the best-value items currently in stock near you:';
  }

  const tokens = lower.split(/\W+/).filter((t) => t.length > 2);
  const scored = catalog
    .map((item) => {
      const hay = `${item.name} ${item.brand} ${item.category} ${item.description}`.toLowerCase();
      let score = 0;
      tokens.forEach((tok) => {
        if (hay.includes(tok)) score += 3;
      });
      if (mood === 'tired' && /tea|coffee|snack|sweet|paneer|dal/.test(hay)) score += 2;
      if (mood === 'celebrating' && /sweet|mithai|cake|chocolate|snack/.test(hay)) score += 2;
      if (mood === 'hungry' && /paneer|masala|chips|meal|snack|sweet/.test(hay)) score += 2;
      return { id: item._id, score };
    })
    .sort((a, b) => b.score - a.score);

  return {
    reply: intro,
    sentiment: { mood, label, emoji },
    productIds: scored.slice(0, 3).map((s) => s.id),
  };
}

router.post('/chat', aiChatLimiter, async (req, res, next) => {
  try {
    const { message, cityId, history } = chatSchema.parse(req.body);

    const filter: Record<string, unknown> = { isAvailable: true };
    if (cityId && Types.ObjectId.isValid(cityId)) {
      filter.cityId = new Types.ObjectId(cityId);
    }

    const products = await StoreProduct.find(filter)
      .populate('storeId', 'name address phone location isOpen avgPrepMinutes')
      .populate('categoryId', 'name slug')
      .sort({ ratingAvg: -1, createdAt: -1 })
      .limit(60)
      .lean();

    const catalogSummary = products.map((p) => {
      const cat =
        p.categoryId && typeof p.categoryId === 'object'
          ? (p.categoryId as { name?: string }).name || ''
          : '';
      const store =
        p.storeId && typeof p.storeId === 'object'
          ? (p.storeId as { name?: string }).name || ''
          : '';
      const pricePaise = p.variants?.[0]?.pricePaise ?? 0;
      return {
        _id: String(p._id),
        name: p.name,
        brand: p.brand,
        category: cat,
        storeName: store,
        priceRupees: Math.round(pricePaise / 100),
        description: (p.description || '').slice(0, 120),
      };
    });

    const systemPrompt = `You are YaarAI, TownYaar's friendly hyperlocal shopping & mood assistant.
Your job:
1. Analyze the customer's sentiment/mood from their message (e.g., happy, tired, stressed, hungry, craving_sweet, celebrating, confused, budget_conscious, curious, neutral).
2. Reply warmly, concisely (2-4 sentences), and answer any question they ask (mood-based food/product ideas, comparing options if confused, recipes, quick gift ideas, or general shopping help).
3. Recommend 1 to 4 REAL products from the available catalog below that best fit their mood or question. ONLY use exact "_id" values from the catalog. If no products exist, return [].

Return STRICT JSON matching this exact schema (no markdown fences):
{
  "reply": "string",
  "sentiment": {
    "mood": "string",
    "label": "short 2-4 word mood label",
    "emoji": "single emoji"
  },
  "productIds": ["exact_id_1", "exact_id_2"]
}

Available live products in customer's location:
${JSON.stringify(catalogSummary)}`;

    let structured: AiStructuredResponse | null = null;
    let provider: 'gemini' | 'openai' | 'local' = 'local';

    // 1. Try Gemini API if configured
    if (env.geminiApiKey) {
      try {
        const contents = [
          ...history.map((h) => ({
            role: h.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: h.text }],
          })),
          { role: 'user', parts: [{ text: message }] },
        ];
        const gemRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
            env.geminiApiKey
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
              generationConfig: {
                temperature: 0.6,
                responseMimeType: 'application/json',
              },
            }),
            signal: AbortSignal.timeout(15000),
          }
        );
        if (gemRes.ok) {
          const gemJson = (await gemRes.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const rawText = gemJson.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const parsed = parseAiJson(rawText);
          if (parsed) {
            structured = parsed;
            provider = 'gemini';
          }
        }
      } catch {
        // fall through to OpenAI / local
      }
    }

    // 2. Fallback to OpenAI API if configured
    if (!structured && env.openaiApiKey) {
      try {
        const oaiRes = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.openaiApiKey}`,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            temperature: 0.6,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              ...history.map((h) => ({ role: h.role, content: h.text })),
              { role: 'user', content: message },
            ],
          }),
          signal: AbortSignal.timeout(15000),
        });
        if (oaiRes.ok) {
          const oaiJson = (await oaiRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const rawText = oaiJson.choices?.[0]?.message?.content || '';
          const parsed = parseAiJson(rawText);
          if (parsed) {
            structured = parsed;
            provider = 'openai';
          }
        }
      } catch {
        // fall through to local
      }
    }

    // 3. Smart local fallback
    if (!structured) {
      structured = localFallbackAssistant(message, catalogSummary);
      provider = 'local';
    }

    const byId = new Map(products.map((p) => [String(p._id), p]));
    const suggestedProducts = structured.productIds
      .map((id) => byId.get(id))
      .filter(Boolean)
      .slice(0, 4);

    res.json({
      reply: structured.reply,
      sentiment: structured.sentiment,
      suggestedProducts,
      provider,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
