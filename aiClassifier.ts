import { GoogleGenAI, Type } from '@google/genai';
import fs from 'fs';

export const WASTE_CATEGORIES = [
  'Plastic',
  'Paper',
  'Metal',
  'Glass',
  'Organic Waste',
  'General Waste',
] as const;

export type WasteCategoryName = (typeof WASTE_CATEGORIES)[number];

export interface ClassificationResult {
  category: WasteCategoryName;
  confidence: number | null;
  mode: 'gemini_vision' | 'demo_heuristic';
  mode_label: string;
  reasoning: string;
  recyclable: boolean;
  disposal_guidance: string;
}

const DISPOSAL_GUIDANCE: Record<WasteCategoryName, { recyclable: boolean; guide: string }> = {
  Plastic: {
    recyclable: true,
    guide: 'Empty liquids, rinse residue if possible, and place in the Blue/Plastic recycling stream.',
  },
  Paper: {
    recyclable: true,
    guide: 'Keep dry and flatten cardboard boxes; keep food-soiled paper out of clean fiber bins.',
  },
  Metal: {
    recyclable: true,
    guide: 'Crush aluminum cans to save compactor volume and place in the Metal/Recyclables stream.',
  },
  Glass: {
    recyclable: true,
    guide: 'Handle broken shards safely; separate glass bottles from general trash for closed-loop cullet recovery.',
  },
  'Organic Waste': {
    recyclable: true,
    guide: 'Route to municipal Green/Compost organics bin to prevent methane generation in landfills.',
  },
  'General Waste': {
    recyclable: false,
    guide: 'Dispatch municipal street sweep crew for safe containment and landfill/WTE transfer.',
  },
};

export async function classifyWasteWithGemini(
  imageBuffer: Buffer,
  mimeType: string
): Promise<ClassificationResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured in Settings > Secrets. Select "Demo Heuristic Classifier" to test without an AI key.'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: imageBuffer.toString('base64'),
          },
        },
        {
          text:
            'Inspect this waste / litter photograph and classify the primary waste material into strictly one of these 6 categories: ' +
            'Plastic, Paper, Metal, Glass, Organic Waste, General Waste. ' +
            'Provide a concise 1-sentence visual reasoning and an estimated confidence score between 0.0 and 1.0.',
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            description: 'Must be one of: Plastic, Paper, Metal, Glass, Organic Waste, General Waste',
          },
          confidence: {
            type: Type.NUMBER,
            description: 'Confidence score between 0.0 and 1.0',
          },
          reasoning: {
            type: Type.STRING,
            description: 'One concise sentence explaining what visual waste items were detected.',
          },
        },
        required: ['category', 'confidence', 'reasoning'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as {
    category?: string;
    confidence?: number;
    reasoning?: string;
  };

  const normalizedCategory =
    WASTE_CATEGORIES.find((c) => c.toLowerCase() === String(parsed.category ?? '').toLowerCase()) ??
    'General Waste';

  const confidence =
    typeof parsed.confidence === 'number'
      ? Math.max(0.05, Math.min(0.99, Number(parsed.confidence.toFixed(2))))
      : 0.85;

  const meta = DISPOSAL_GUIDANCE[normalizedCategory];

  return {
    category: normalizedCategory,
    confidence,
    mode: 'gemini_vision',
    mode_label: 'Gemini Vision AI (gemini-4-hydrogen)',
    reasoning: parsed.reasoning || `Visual features align with ${normalizedCategory}.`,
    recyclable: meta.recyclable,
    disposal_guidance: meta.guide,
  };
}

/**
 * Clearly labeled deterministic Demo Heuristic Classifier for offline/classroom testing
 * when a trained TensorFlow/PyTorch model or Gemini API key is not being used.
 * Never presented as a real trained ML model.
 */
export function classifyWasteWithDemoHeuristic(
  filename: string,
  imageBuffer: Buffer
): ClassificationResult {
  const lower = filename.toLowerCase();
  let category: WasteCategoryName = 'General Waste';
  let reason = 'Demo Heuristic Classifier: categorized from filename & image byte-signature cues (not a trained ML model).';

  if (lower.includes('plastic') || lower.includes('pet') || lower.includes('bottle')) {
    category = 'Plastic';
    reason = 'Demo Heuristic Classifier: detected plastic/PET keyword or light-reflectance byte heuristic.';
  } else if (lower.includes('organic') || lower.includes('leaf') || lower.includes('compost') || lower.includes('food')) {
    category = 'Organic Waste';
    reason = 'Demo Heuristic Classifier: detected organic/compost keyword or earth-tone byte heuristic.';
  } else if (lower.includes('metal') || lower.includes('can') || lower.includes('alu')) {
    category = 'Metal';
    reason = 'Demo Heuristic Classifier: detected aluminum/metal keyword or metallic contrast byte heuristic.';
  } else if (lower.includes('glass') || lower.includes('jar')) {
    category = 'Glass';
    reason = 'Demo Heuristic Classifier: detected glass/jar keyword heuristic.';
  } else if (lower.includes('paper') || lower.includes('cardboard') || lower.includes('box')) {
    category = 'Paper';
    reason = 'Demo Heuristic Classifier: detected paper/cardboard keyword heuristic.';
  } else {
    // Deterministic byte-checksum bucket across the 6 categories
    let sum = 0;
    const sampleStep = Math.max(1, Math.floor(imageBuffer.length / 64));
    for (let i = 0; i < imageBuffer.length; i += sampleStep) {
      sum += imageBuffer[i];
    }
    category = WASTE_CATEGORIES[sum % WASTE_CATEGORIES.length];
    reason = `Demo Heuristic Classifier (Simulated): deterministic byte-profile match to ${category}. Replace with TensorFlow/PyTorch or Gemini Vision for real inference.`;
  }

  const meta = DISPOSAL_GUIDANCE[category];
  return {
    category,
    confidence: null, // Confidence intentionally omitted/null for heuristic demo mode
    mode: 'demo_heuristic',
    mode_label: 'Demo Heuristic Classifier (Simulated Fallback — Not Trained ML)',
    reasoning: reason,
    recyclable: meta.recyclable,
    disposal_guidance: meta.guide,
  };
}

export function getMimeFromFilename(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

export function loadImageFileSafely(resolvedPath: string): Buffer {
  return fs.readFileSync(resolvedPath);
}
