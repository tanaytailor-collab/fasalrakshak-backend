import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { GoogleGenAI, Type } from '@google/genai';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '15mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const diagnosisSchema = {
  type: Type.OBJECT,
  properties: {
    is_crop_or_plant: { type: Type.BOOLEAN },
    crop_name: { type: Type.STRING },
    disease_name: { type: Type.STRING },
    confidence: { type: Type.INTEGER },
    severity: { type: Type.STRING, enum: ['Healthy', 'Low', 'Moderate', 'High'] },
    symptoms: { type: Type.STRING },
    organic_treatment: { type: Type.STRING },
    chemical_treatment: { type: Type.STRING },
    prevention: { type: Type.STRING },
    regional_note: { type: Type.STRING }
  },
  required: ['is_crop_or_plant', 'crop_name', 'disease_name', 'confidence', 'severity', 'symptoms', 'organic_treatment', 'chemical_treatment', 'prevention', 'regional_note']
};

app.get('/', (req, res) => res.json({ ok: true, service: 'FasalRakshak Backend' }));

app.post('/api/analyze-crop', upload.single('image'), async (req, res) => {
  try {
    let base64Data = null;
    let mimeType = 'image/jpeg';
    if (req.file) {
      base64Data = req.file.buffer.toString('base64');
      mimeType = req.file.mimetype || 'image/jpeg';
    } else if (req.body?.imageBase64) {
      base64Data = req.body.imageBase64;
      mimeType = req.body.mimeType || 'image/jpeg';
    }
    if (!base64Data) return res.status(400).json({ error: 'No image provided.' });
    const cropHint = (req.body?.cropHint || '').trim();
    const state = (req.body?.state || '').trim();
    const language = (req.body?.language || 'English').trim();
    const prompt = [
      'You are an agricultural plant pathologist for FasalRakshak in India.',
      'Inspect the image carefully.',
      'If the photo is NOT a crop, plant, leaf, fruit, or agricultural specimen, set is_crop_or_plant to false, crop_name to "Not a plant", disease_name to "Unrecognized Image", confidence to 0, severity to "Low", and explain in symptoms that no crop or plant was detected.',
      'If it IS a crop or plant, identify the crop and any visible disease, pest issue, or nutrient deficiency, or use "Healthy" if no disease symptoms appear.',
      cropHint ? `Optional user crop hint: ${cropHint}` : '',
      state ? `Farmer state: ${state}` : '',
      language === 'Hindi' ? 'Write explanations in clear Hindi (Devanagari), keeping crop_name and disease_name clear.' : 'Write explanations in clear, practical English.'
    ].filter(Boolean).join('\n');
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{ inlineData: { mimeType, data: base64Data } }, prompt],
      config: { responseMimeType: 'application/json', responseSchema: diagnosisSchema, temperature: 0.2 }
    });
    return res.json(JSON.parse(response.text));
  } catch (err) {
    console.error('Error analyzing crop image:', err);
    return res.status(500).json({ error: 'Failed to analyze crop image.' });
  }
});

app.listen(PORT, () => console.log(`FasalRakshak backend running on http://localhost:${PORT}`));
