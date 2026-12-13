import { AlertCircle, CheckCircle2, Cpu, Crosshair, Info, MapPin, Sparkles, Upload } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client.ts';
import { LeafletMap } from '../components/LeafletMap.tsx';
import type { Dustbin, WasteCategory } from '../types.ts';

interface ClassificationResponse {
  classification: {
    category: string;
    confidence: number | null;
    mode: 'gemini_vision' | 'demo_heuristic';
    mode_label: string;
    reasoning: string;
    recyclable: boolean;
    disposal_guidance: string;
  };
}

interface ReportGarbagePageProps {
  onSuccess: () => void;
}

export const ReportGarbagePage: React.FC<ReportGarbagePageProps> = ({ onSuccess }) => {
  const [categories, setCategories] = useState<WasteCategory[]>([]);
  const [dustbins, setDustbins] = useState<Dustbin[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sampleKey, setSampleKey] = useState<string>('');
  const [previewUrl, setPreviewUrl] = useState<string>('');

  const [classifierMode, setClassifierMode] = useState<'gemini_vision' | 'demo_heuristic'>('gemini_vision');
  const [classifying, setClassifying] = useState(false);
  const [classification, setClassification] = useState<ClassificationResponse['classification'] | null>(null);
  const [aiError, setAiError] = useState('');

  const [categoryId, setCategoryId] = useState<number>(0);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: 9.9252, lng: 78.1198 });
  const [locationDescription, setLocationDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [showModelGuide, setShowModelGuide] = useState(false);

  useEffect(() => {
    Promise.all([
      apiRequest<{ categories: WasteCategory[] }>('/api/categories'),
      apiRequest<{ dustbins: Dustbin[] }>('/api/dustbins'),
    ])
      .then(([catRes, binRes]) => {
        setCategories(catRes.categories);
        if (catRes.categories.length > 0) {
          setCategoryId(catRes.categories[0].id);
        }
        setDustbins(binRes.dustbins);
      })
      .catch(() => {});
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setSubmitError('Image exceeds the 5 MB limit.');
      return;
    }
    setSubmitError('');
    setSelectedFile(file);
    setSampleKey('');
    setClassification(null);
    setAiError('');
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleUseSampleImage = (key: string, url: string) => {
    setSelectedFile(null);
    setSampleKey(key);
    setPreviewUrl(url);
    setClassification(null);
    setAiError('');
  };

  const handleAnalyzeImage = async () => {
    if (!selectedFile && !sampleKey) {
      setAiError('Upload a waste photo or pick a sample photo first.');
      return;
    }
    setAiError('');
    setClassifying(true);
    try {
      const formData = new FormData();
      formData.append('mode', classifierMode);
      if (selectedFile) {
        formData.append('image', selectedFile);
      } else {
        formData.append('sampleImage', sampleKey);
      }
      const res = await apiRequest<ClassificationResponse>('/api/ai/classify', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
      setClassification(res.classification);
      const matched = categories.find(
        (c) => c.name.toLowerCase() === res.classification.category.toLowerCase()
      );
      if (matched) {
        setCategoryId(matched.id);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Classification failed.');
    } finally {
      setClassifying(false);
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setSubmitError('Geolocation is not supported in this browser. Click the map to set coordinates.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsLoading(false);
      },
      () => {
        setSubmitError('Could not retrieve device GPS. You can click directly on the map to pin the location.');
        setGpsLoading(false);
      },
      { timeout: 6000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitSuccess('');

    if (!selectedFile && !sampleKey) {
      setSubmitError('Please upload a photo or select a sample photo.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      if (selectedFile) {
        formData.append('image', selectedFile);
      } else {
        formData.append('sample_image_url', previewUrl);
      }
      formData.append('category_id', String(categoryId));
      formData.append('latitude', String(coords.lat));
      formData.append('longitude', String(coords.lng));
      formData.append('location_description', locationDescription);
      formData.append('notes', notes);

      if (classification) {
        formData.append('ai_predicted_category', classification.category);
        if (classification.confidence !== null) {
          formData.append('ai_confidence', String(classification.confidence));
        }
        formData.append('ai_classifier_mode', classification.mode);
        formData.append('ai_reasoning', classification.reasoning);
      }

      await apiRequest('/api/reports', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });

      setSubmitSuccess('Garbage report submitted! Status is Pending admin verification.');
      setTimeout(() => {
        onSuccess();
      }, 1200);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Report Garbage &amp; AI Waste Sorting</h1>
          <p className="text-sm text-slate-600 mt-1">
            Upload a waste image, run material classification, capture GPS coordinates, and submit for admin verification.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModelGuide(!showModelGuide)}
          className="py-2 px-3.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 self-start whitespace-nowrap"
        >
          <Cpu className="w-4 h-4 text-[#14532D]" />
          <span>TensorFlow / PyTorch Integration Guide</span>
        </button>
      </div>

      {showModelGuide && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 text-xs text-slate-700 space-y-2">
          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
            <Info className="w-4 h-4 text-[#14532D]" />
            <span>Custom ML Model Integration Architecture</span>
          </div>
          <p>
            Bin2Clean supports plugging in a trained TensorFlow (`.h5`/SavedModel) or PyTorch (`.pt` MobileNetV3/ResNet50) image classifier trained on TrashNet / TACO datasets across the 6 classes: <span className="font-mono">Plastic, Paper, Metal, Glass, Organic Waste, General Waste</span>.
          </p>
          <p className="text-slate-500">
            In production, point <span className="font-mono">Bin2Clean/ai/waste_classifier.py</span> to your local model weights or switch between Gemini Vision AI and the clearly labeled Demo Heuristic Classifier below.
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Image Upload + AI Classifier */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">1. Garbage Photo &amp; AI Classification</h2>

            <label className="block border-2 border-dashed border-slate-300 hover:border-[#14532D] rounded-xl p-5 text-center cursor-pointer transition-colors bg-slate-50/50">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              {previewUrl ? (
                <div className="space-y-2">
                  <img
                    src={previewUrl}
                    alt="Uploaded waste preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-56 object-cover rounded-lg border border-slate-200"
                  />
                  <div className="text-xs text-slate-600">
                    {selectedFile ? `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(0)} KB)` : 'Sample Demonstration Photo'} · Click to replace
                  </div>
                </div>
              ) : (
                <div className="py-6 space-y-2">
                  <Upload className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="text-sm font-semibold text-slate-800">Click to upload waste photo</div>
                  <div className="text-xs text-slate-500">JPG, PNG, or WebP · Max 5 MB</div>
                </div>
              )}
            </label>

            <div>
              <div className="text-[11px] font-semibold text-slate-500 mb-2">Or test with verified sample photos:</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleUseSampleImage('plastic', '/src/assets/images/sample_plastic_waste_1796289228412.jpg')}
                  className="py-1.5 px-3 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md"
                >
                  Sample: Plastic Curb
                </button>
                <button
                  type="button"
                  onClick={() => handleUseSampleImage('organic', '/src/assets/images/sample_organic_waste_1796289227846.jpg')}
                  className="py-1.5 px-3 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md"
                >
                  Sample: Organic Bin
                </button>
                <button
                  type="button"
                  onClick={() => handleUseSampleImage('metal_glass', '/src/assets/images/sample_metal_glass_waste_1796289227399.jpg')}
                  className="py-1.5 px-3 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md"
                >
                  Sample: Metal &amp; Glass
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">Classifier Engine</span>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setClassifierMode('gemini_vision')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      classifierMode === 'gemini_vision' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Gemini Vision AI
                  </button>
                  <button
                    type="button"
                    onClick={() => setClassifierMode('demo_heuristic')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      classifierMode === 'demo_heuristic' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Demo Heuristic (Simulated)
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={classifying || (!selectedFile && !sampleKey)}
                onClick={handleAnalyzeImage}
                className="w-full py-2.5 px-4 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>{classifying ? 'Analyzing Image...' : 'Analyze Waste Image'}</span>
              </button>

              {aiError && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{aiError}</span>
                  </div>
                  {classifierMode === 'gemini_vision' && (
                    <button
                      type="button"
                      onClick={() => setClassifierMode('demo_heuristic')}
                      className="text-xs font-semibold text-[#14532D] underline"
                    >
                      Switch to clearly labeled Demo Heuristic Classifier
                    </button>
                  )}
                </div>
              )}

              {classification && (
                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#14532D]">
                      {classification.mode_label}
                    </span>
                    {classification.confidence !== null && (
                      <span className="text-xs font-mono tabular-nums font-bold text-[#14532D]">
                        {Math.round(classification.confidence * 100)}% confidence
                      </span>
                    )}
                  </div>
                  <div className="text-base font-bold text-slate-900">
                    Predicted Category: {classification.category}
                  </div>
                  <p className="text-xs text-slate-700">{classification.reasoning}</p>
                  <p className="text-xs text-slate-600 pt-1 border-t border-emerald-200/70">
                    Guidance: {classification.disposal_guidance}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: GPS Location + Category + Submit */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">2. GPS Coordinates &amp; Report Details</h2>
              <button
                type="button"
                onClick={handleCaptureGps}
                disabled={gpsLoading}
                className="py-1.5 px-3 text-xs font-semibold text-[#14532D] bg-emerald-50 hover:bg-emerald-100 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{gpsLoading ? 'Locating...' : 'Capture GPS'}</span>
              </button>
            </div>

            <div>
              <p className="text-xs text-slate-500 mb-2">
                Click anywhere on the OpenStreetMap below to refine the exact cleanup pin.
              </p>
              <LeafletMap
                dustbins={dustbins}
                selectedCoords={coords}
                onSelectCoords={(lat, lng) => setCoords({ lat, lng })}
                center={[coords.lat, coords.lng]}
                height="240px"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Latitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={coords.lat}
                  onChange={(e) => setCoords({ ...coords, lat: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Longitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={coords.lng}
                  onChange={(e) => setCoords({ ...coords, lng: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Location Description
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={locationDescription}
                  onChange={(e) => setLocationDescription(e.target.value)}
                  placeholder="e.g., Corner of Market St & 7th Ave near bus shelter"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Waste Category (Verified Selection)
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (+{c.base_xp} XP on approval)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Additional Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Describe access constraints, volume, or hazard details..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>

            {submitError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                {submitError}
              </div>
            )}
            {submitSuccess && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{submitSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50"
            >
              {submitting ? 'Submitting Report...' : 'Submit Garbage Report'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
