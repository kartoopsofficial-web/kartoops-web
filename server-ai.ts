import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface AiProviderConfig {
  geminiKey: string;
  openaiKey: string;
}

export function getAiProviderKeys(): AiProviderConfig {
  return {
    geminiKey: (process.env.GEMINI_API_KEY || '').trim(),
    openaiKey: (process.env.OPENAI_API_KEY || '').trim(),
  };
}

export async function callOpenAiText(params: {
  openaiKey: string;
  system: string;
  user: string;
  jsonMode?: boolean;
}): Promise<string | null> {
  if (!params.openaiKey) return null;
  try {
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.openaiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.4,
        ...(params.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: params.system },
          { role: 'user', content: params.user },
        ],
      }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

export async function callGeminiText(params: {
  geminiKey: string;
  prompt: string;
  schema?: Record<string, unknown>;
}): Promise<string | null> {
  if (!params.geminiKey) return null;
  try {
    const ai = new GoogleGenAI({
      apiKey: params.geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [{ role: 'user', parts: [{ text: params.prompt }] }],
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        ...(params.schema
          ? {
              responseMimeType: 'application/json',
              responseSchema: params.schema,
            }
          : {}),
      },
    });
    return response.text?.trim() || null;
  } catch {
    return null;
  }
}

export function buildDeterministicAdminPlan(instruction: string): Record<string, unknown> {
  const lower = instruction.toLowerCase();
  const plan: Record<string, unknown> = {
    summary: 'Admin AI changes applied cleanly across storefront.',
  };

  if (/(fix|bug|glitch|repair|error|scan|theek|sahi)/i.test(lower)) {
    plan.runAutoRepair = true;
    plan.summary = 'Auto-scan aur repair run kar diya gaya hai — sab glitches check ho gaye.';
  }

  const configUpdates: Record<string, unknown> = {};
  if (/black\s*&?\s*gold|luxury|dark\s*gold/i.test(lower)) {
    configUpdates.themePreset = 'black-gold';
    configUpdates.accentColor = 'amber';
    configUpdates.darkMode = true;
    plan.summary = 'Theme ko Black & Gold Luxury mode me upgrade kar diya gaya hai!';
  } else if (/diwali|festival|festive/i.test(lower)) {
    configUpdates.themePreset = 'diwali';
    configUpdates.accentColor = 'amber';
    configUpdates.heroBadge = 'Great Indian Festival Sale Live';
    plan.summary = 'Great Indian Festival / Diwali festive theme activate kar diya gaya hai!';
  } else if (/emerald|green/i.test(lower)) {
    configUpdates.themePreset = 'emerald';
    configUpdates.accentColor = 'emerald';
  } else if (/flipkart|blue|default/i.test(lower)) {
    configUpdates.themePreset = 'flipkart-hybrid';
    configUpdates.accentColor = 'blue';
  }

  if (/dark\s*mode\s*(on|enable|kar)|night\s*mode/i.test(lower)) {
    configUpdates.darkMode = true;
  } else if (/light\s*mode/i.test(lower)) {
    configUpdates.darkMode = false;
  }

  // Banner HTML injection request
  if (/banner|html|hero/i.test(lower) && /(diwali|sale|off|promo|festival|custom)/i.test(lower)) {
    const titleMatch = instruction.match(/["']([^"']{4,90})["']/);
    const title = titleMatch?.[1] || '⚡ Maha Flash Sale — Flat 20% OFF + Instant Oops Coins!';
    configUpdates.customBannerHtml = `<div style="background:linear-gradient(135deg,#1e3a8a,#2874f0,#d97706);color:#fff;padding:18px 22px;border-radius:14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;"><div><p style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#fde68a;margin:0 0 4px;">Admin AI Spotlight Banner</p><h3 style="font-size:20px;font-weight:800;margin:0;">${title}</h3></div><span style="background:#ff9f00;color:#111827;font-weight:800;font-size:12px;padding:8px 14px;border-radius:8px;">Use Code: WELCOME100</span></div>`;
    plan.summary = 'Custom promotional HTML/CSS banner storefront par live inject kar diya gaya hai!';
  }

  // Bulk Steam / Gift Card discount command
  const pctMatch = lower.match(/(\d{1,2})\s*%\s*(discount|off|kam|sasta)/i);
  if (/(steam|gift\s*card|bgmi|robux|google\s*play)/i.test(lower) && pctMatch) {
    const pct = Math.min(50, Math.max(1, Number(pctMatch[1])));
    const brand = /steam/i.test(lower)
      ? 'Steam Wallet'
      : /bgmi/i.test(lower)
        ? 'BGMI UC'
        : /robux|roblox/i.test(lower)
          ? 'Roblox Robux'
          : /google\s*play/i.test(lower)
            ? 'Google Play'
            : 'ALL';
    plan.giftCardUpdates = {
      brand,
      discountPercent: pct,
    };
    plan.summary = `${brand} gift cards par ${pct}% instant discount apply kar diya gaya hai!`;
  }

  // Reward Oops Coins command
  const coinMatch = lower.match(/(\d{1,4})\s*(oops\s*coin|coin|coins)/i);
  if (coinMatch) {
    const bonus = Math.min(2000, Math.max(5, Number(coinMatch[1])));
    plan.oopsCoinsBonus = bonus;
    plan.summary = `Sabhi active customer wallet me +${bonus} Bonus Oops Coins credit kar diye gaye!`;
  }

  if (Object.keys(configUpdates).length > 0) {
    plan.configUpdates = configUpdates;
  }

  return plan;
}

export const ADMIN_AI_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    runAutoRepair: { type: Type.BOOLEAN },
    oopsCoinsBonus: { type: Type.INTEGER },
    giftCardUpdates: {
      type: Type.OBJECT,
      properties: {
        brand: {
          type: Type.STRING,
          enum: ['Steam Wallet', 'Google Play', 'Roblox Robux', 'BGMI UC', 'ALL'],
        },
        discountPercent: { type: Type.INTEGER },
        priceDelta: { type: Type.INTEGER },
        inStock: { type: Type.BOOLEAN },
      },
    },
    addCoupon: {
      type: Type.OBJECT,
      properties: {
        code: { type: Type.STRING },
        title: { type: Type.STRING },
        type: { type: Type.STRING, enum: ['flat', 'percent', 'freeship'] },
        value: { type: Type.INTEGER },
        minOrder: { type: Type.INTEGER },
        active: { type: Type.BOOLEAN },
      },
      required: ['code', 'title', 'type', 'value'],
    },
    configUpdates: {
      type: Type.OBJECT,
      properties: {
        brandName: { type: Type.STRING },
        announcement: { type: Type.STRING },
        heroBadge: { type: Type.STRING },
        heroHeadline: { type: Type.STRING },
        heroSubcopy: { type: Type.STRING },
        primaryCtaLabel: { type: Type.STRING },
        accentColor: {
          type: Type.STRING,
          enum: ['blue', 'emerald', 'indigo', 'amber', 'rose'],
        },
        themePreset: {
          type: Type.STRING,
          enum: ['flipkart-hybrid', 'black-gold', 'diwali', 'emerald'],
        },
        customBannerHtml: { type: Type.STRING },
        razorpayKeyId: { type: Type.STRING },
        storeUpiId: { type: Type.STRING },
        footerNote: { type: Type.STRING },
        freeShippingThreshold: { type: Type.INTEGER },
        darkMode: { type: Type.BOOLEAN },
        showPromoBanner: { type: Type.BOOLEAN },
        searchPlaceholders: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
    },
    addProducts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          brand: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: [
              'Fashion', 'Mobiles', 'Electronics', 'Beauty', 'Home', 'Appliances',
              'Toys & Baby', 'Food & Health', 'Auto Acc', 'Sports', 'Furniture',
              'Books', '2 Wheelers', 'Audio', 'Wearables', 'Hardware', 'Carry',
              'Home Lab', 'Accessories',
            ],
          },
          price: { type: Type.INTEGER },
          originalPrice: { type: Type.INTEGER },
          stock: { type: Type.INTEGER },
          highlightBadge: {
            type: Type.STRING,
            enum: ['None', 'Best Seller', 'Hot Deal', 'Limited Stock'],
          },
          description: { type: Type.STRING },
        },
        required: ['name', 'category', 'price'],
      },
    },
    updateProducts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          brand: { type: Type.STRING },
          category: { type: Type.STRING },
          price: { type: Type.INTEGER },
          originalPrice: { type: Type.INTEGER },
          stock: { type: Type.INTEGER },
          highlightBadge: {
            type: Type.STRING,
            enum: ['None', 'Best Seller', 'Hot Deal', 'Limited Stock'],
          },
          description: { type: Type.STRING },
          published: { type: Type.BOOLEAN },
        },
        required: ['id'],
      },
    },
    deleteProductIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    updateOrders: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          orderNumber: { type: Type.STRING },
          deliveryStatus: {
            type: Type.STRING,
            enum: ['Order Placed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'],
          },
          paymentStatus: {
            type: Type.STRING,
            enum: ['Pending', 'Authorized', 'Paid', 'COD Due'],
          },
          etaLabel: { type: Type.STRING },
        },
        required: ['orderNumber'],
      },
    },
    deleteOrderIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    sendNotification: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        message: { type: Type.STRING },
        category: {
          type: Type.STRING,
          enum: ['Order', 'Payment', 'Project', 'Security'],
        },
      },
      required: ['title', 'message'],
    },
    clearNotifications: { type: Type.BOOLEAN },
    navigateSection: {
      type: Type.STRING,
      enum: ['store', 'gift-cards', 'projects', 'billing', 'tracking', 'support', 'admin'],
    },
  },
  required: ['summary'],
};
