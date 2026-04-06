import React, { useState, useRef } from 'react';
import { Upload, Download, Loader2, Image as ImageIcon, Sparkles, Settings2, Check, AlertCircle, RefreshCw, Shirt, X } from 'lucide-react';
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

type Size = '2x3' | '3x4' | '4x6';
type Background = 'blue' | 'white' | 'red';
type Attire = 'original' | 'white-shirt' | 'black-suit' | 'navy-suit' | 'blazer' | 'ao-dai';

const clothingOptions = [
  { id: 'original', label: 'Giữ Nguyên Bản', desc: 'Sử dụng trang phục gốc trong ảnh' },
  { id: 'white-shirt', label: 'Sơ Mi Trắng', desc: 'Trang phục lịch sự, phổ biến nhất', recommended: true },
  { id: 'black-suit', label: 'Vest Đen', desc: 'Trang trọng, chuyên nghiệp', recommended: true },
  { id: 'navy-suit', label: 'Vest Xanh Navy', desc: 'Lịch lãm, hiện đại' },
  { id: 'blazer', label: 'Áo Blazer', desc: 'Chuyên nghiệp nhưng thoải mái' },
  { id: 'ao-dai', label: 'Áo Dài Truyền Thống', desc: 'Trang phục truyền thống Việt Nam' },
];

export default function App() {
  const [sourceImage, setSourceImage] = useState<string | null>(null);
  const [sourceMimeType, setSourceMimeType] = useState<string | null>(null);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [size, setSize] = useState<Size>('3x4');
  const [background, setBackground] = useState<Background>('blue');
  const [brighten, setBrighten] = useState(true);
  const [smooth, setSmooth] = useState(true);
  const [attire, setAttire] = useState<Attire>('original');
  const [isClothingModalOpen, setIsClothingModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64String = event.target?.result as string;
      setSourceImage(base64String);
      setSourceMimeType(file.type);
      setResultImage(null);
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const generateIDPhoto = async () => {
    if (!sourceImage || !sourceMimeType) return;

    setIsGenerating(true);
    setError(null);

    try {
      const base64Data = sourceImage.split(',')[1];

      let prompt = "Edit this photo to be a professional ID portrait. ";
      prompt += `Remove the current background and replace it with a perfectly solid ${background} background. `;
      if (brighten) prompt += "Brighten the face and ensure professional studio lighting. ";
      if (smooth) prompt += "Smooth the skin slightly for a clean look. ";
      
      if (attire !== 'original') {
        const attirePrompts: Record<string, string> = {
          'white-shirt': "Change the person's clothing to a crisp, formal white button-down shirt.",
          'black-suit': "Change the person's clothing to a formal black suit with a white shirt.",
          'navy-suit': "Change the person's clothing to a professional navy blue suit with a white shirt.",
          'blazer': "Change the person's clothing to a smart casual professional blazer.",
          'ao-dai': "Change the person's clothing to a traditional Vietnamese Ao Dai (white or light color), suitable for a formal portrait."
        };
        prompt += attirePrompts[attire] + " ";
      }
      
      prompt += "The person must be looking straight at the camera, centered in the frame. Maintain the person's original identity and facial features exactly.";

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            {
              inlineData: {
                data: base64Data,
                mimeType: sourceMimeType,
              },
            },
            {
              text: prompt,
            },
          ],
        },
        config: {
          imageConfig: {
            aspectRatio: "3:4",
          }
        }
      });

      let generatedBase64 = null;
      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          generatedBase64 = `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (!generatedBase64) {
        throw new Error("Không tạo được ảnh. Vui lòng thử lại.");
      }

      // Crop if necessary
      if (size === '2x3' || size === '4x6') {
        const cropped = await cropImage(generatedBase64, 2 / 3);
        setResultImage(cropped);
      } else {
        setResultImage(generatedBase64);
      }

    } catch (err: any) {
      console.error(err);
      setError(err.message || "Đã xảy ra lỗi khi tạo ảnh. Vui lòng thử một ảnh khác.");
    } finally {
      setIsGenerating(false);
    }
  };

  const cropImage = (base64: string, targetAspectRatio: number): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error("Could not get canvas context"));
          return;
        }

        const currentAspectRatio = img.width / img.height;
        let cropWidth = img.width;
        let cropHeight = img.height;
        let offsetX = 0;
        let offsetY = 0;

        if (currentAspectRatio > targetAspectRatio) {
          // Image is too wide, crop sides
          cropWidth = img.height * targetAspectRatio;
          offsetX = (img.width - cropWidth) / 2;
        } else if (currentAspectRatio < targetAspectRatio) {
          // Image is too tall, crop top/bottom
          cropHeight = img.width / targetAspectRatio;
          offsetY = (img.height - cropHeight) / 2;
        }

        canvas.width = cropWidth;
        canvas.height = cropHeight;

        ctx.drawImage(img, offsetX, offsetY, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
        resolve(canvas.toDataURL('image/jpeg', 0.95));
      };
      img.onerror = reject;
      img.src = base64;
    });
  };

  const handleDownload = () => {
    if (!resultImage) return;
    const a = document.createElement('a');
    a.href = resultImage;
    a.download = `anh-the-${size}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const selectedAttireLabel = clothingOptions.find(o => o.id === attire)?.label || 'Giữ Nguyên Bản';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-indigo-100">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white">
              <ImageIcon size={18} />
            </div>
            <h1 className="font-semibold text-lg tracking-tight">Studio Ảnh Thẻ</h1>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Preview */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
              <h2 className="text-sm font-medium text-slate-500 uppercase tracking-wider mb-4">Xem Trước Ảnh</h2>
              
              <div className="flex flex-col sm:flex-row gap-6 items-center justify-center min-h-[400px] bg-slate-50 rounded-xl border-2 border-dashed border-slate-200 p-6">
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleImageUpload} 
                  accept="image/*" 
                  className="hidden" 
                />
                {!sourceImage ? (
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white rounded-full shadow-sm flex items-center justify-center mx-auto mb-4">
                      <Upload className="text-indigo-600" size={24} />
                    </div>
                    <h3 className="text-lg font-medium text-slate-900 mb-1">Tải ảnh lên</h3>
                    <p className="text-slate-500 text-sm mb-6 max-w-xs mx-auto">
                      Chọn một bức ảnh rõ nét, chụp thẳng mặt. Chúng tôi sẽ xử lý nền và kích thước.
                    </p>
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-full font-medium transition-colors"
                    >
                      Chọn Ảnh
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-8 w-full items-center justify-center">
                    <div className="flex flex-col items-center gap-3">
                      <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Ảnh Gốc</span>
                      <div className="relative w-48 h-64 rounded-lg overflow-hidden shadow-md bg-white">
                        <img src={sourceImage} alt="Original" className="w-full h-full object-cover" />
                      </div>
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="text-sm text-indigo-600 hover:text-indigo-700 font-medium flex items-center gap-1"
                      >
                        <RefreshCw size={14} /> Đổi Ảnh
                      </button>
                    </div>

                    {resultImage ? (
                      <div className="flex flex-col items-center gap-3">
                        <span className="text-xs font-medium text-emerald-600 uppercase tracking-wider">Kết Quả ({size})</span>
                        <div className="relative rounded-lg overflow-hidden shadow-lg bg-white ring-4 ring-emerald-50"
                             style={{
                               width: size === '3x4' ? '192px' : '170px',
                               height: size === '3x4' ? '256px' : '255px'
                             }}>
                          <img src={resultImage} alt="Result" className="w-full h-full object-cover" />
                        </div>
                        <button 
                          onClick={handleDownload}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 rounded-full text-sm font-medium transition-colors flex items-center gap-2"
                        >
                          <Download size={16} /> Tải Xuống
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center w-48 h-64 rounded-lg border-2 border-dashed border-slate-200 bg-slate-50">
                        {isGenerating ? (
                          <div className="flex flex-col items-center text-indigo-600">
                            <Loader2 className="animate-spin mb-2" size={28} />
                            <span className="text-sm font-medium">Đang xử lý...</span>
                          </div>
                        ) : (
                          <span className="text-sm text-slate-400 font-medium">Sẵn sàng tạo ảnh</span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {error && (
                <div className="mt-4 p-4 bg-red-50 text-red-700 rounded-xl flex items-start gap-3 text-sm">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <p>{error}</p>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Settings */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
              <div className="flex items-center gap-2 mb-6">
                <Settings2 className="text-slate-400" size={20} />
                <h2 className="text-lg font-semibold">Cài Đặt Ảnh</h2>
              </div>

              <div className="space-y-6">
                {/* Size Selection */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-3">Kích Thước</label>
                  <div className="grid grid-cols-3 gap-3">
                    {(['2x3', '3x4', '4x6'] as Size[]).map((s) => (
                      <button
                        key={s}
                        onClick={() => setSize(s)}
                        className={`py-2.5 rounded-xl border text-sm font-medium transition-all ${
                          size === s 
                            ? 'bg-indigo-50 border-indigo-200 text-indigo-700 ring-1 ring-indigo-600' 
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Background Selection */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-3">Màu Nền</label>
                  <div className="grid grid-cols-3 gap-3">
                    <button
                      onClick={() => setBackground('blue')}
                      className={`py-2.5 rounded-xl border text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                        background === 'blue' ? 'ring-2 ring-indigo-600 border-transparent' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="w-4 h-4 rounded-full bg-[#0052A5] shadow-sm"></div>
                      Xanh
                    </button>
                    <button
                      onClick={() => setBackground('white')}
                      className={`py-2.5 rounded-xl border text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                        background === 'white' ? 'ring-2 ring-indigo-600 border-transparent' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="w-4 h-4 rounded-full bg-white border border-slate-200 shadow-sm"></div>
                      Trắng
                    </button>
                    <button
                      onClick={() => setBackground('red')}
                      className={`py-2.5 rounded-xl border text-sm font-medium transition-all flex items-center justify-center gap-2 ${
                        background === 'red' ? 'ring-2 ring-indigo-600 border-transparent' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="w-4 h-4 rounded-full bg-[#DA251D] shadow-sm"></div>
                      Đỏ
                    </button>
                  </div>
                </div>

                {/* Enhancements */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-3 flex items-center gap-2">
                    <Sparkles size={16} className="text-amber-500" /> Làm Đẹp Bằng AI
                  </label>
                  <div className="space-y-3">
                    <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50 transition-colors">
                      <div>
                        <div className="text-sm font-medium text-slate-900">Làm Sáng Mặt</div>
                        <div className="text-xs text-slate-500">Cải thiện ánh sáng và độ rõ nét</div>
                      </div>
                      <div className={`w-10 h-6 rounded-full transition-colors relative ${brighten ? 'bg-indigo-600' : 'bg-slate-200'}`}>
                        <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${brighten ? 'left-5' : 'left-1'}`}></div>
                      </div>
                      <input type="checkbox" className="hidden" checked={brighten} onChange={(e) => setBrighten(e.target.checked)} />
                    </label>

                    <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50 transition-colors">
                      <div>
                        <div className="text-sm font-medium text-slate-900">Làm Mịn Da</div>
                        <div className="text-xs text-slate-500">Xóa khuyết điểm và làm mịn da</div>
                      </div>
                      <div className={`w-10 h-6 rounded-full transition-colors relative ${smooth ? 'bg-indigo-600' : 'bg-slate-200'}`}>
                        <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${smooth ? 'left-5' : 'left-1'}`}></div>
                      </div>
                      <input type="checkbox" className="hidden" checked={smooth} onChange={(e) => setSmooth(e.target.checked)} />
                    </label>
                  </div>
                </div>

                {/* Clothing Selection */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-3 flex items-center gap-2">
                    <Shirt size={16} className="text-indigo-500" /> Trang Phục
                  </label>
                  <button
                    onClick={() => setIsClothingModalOpen(true)}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50 transition-colors text-left"
                  >
                    <span className="text-sm font-medium text-slate-900">{selectedAttireLabel}</span>
                    <span className="text-xs font-medium text-indigo-600 bg-indigo-100 px-2 py-1 rounded-md">Thay đổi</span>
                  </button>
                </div>

                {/* Generate Button */}
                <div className="pt-4">
                  <button
                    onClick={generateIDPhoto}
                    disabled={!sourceImage || isGenerating}
                    className={`w-full py-3.5 rounded-xl font-medium text-white flex items-center justify-center gap-2 transition-all ${
                      !sourceImage 
                        ? 'bg-slate-300 cursor-not-allowed' 
                        : isGenerating 
                          ? 'bg-indigo-500 cursor-wait' 
                          : 'bg-indigo-600 hover:bg-indigo-700 shadow-md hover:shadow-lg'
                    }`}
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="animate-spin" size={20} />
                        Đang Xử Lý Ảnh...
                      </>
                    ) : (
                      <>
                        <Sparkles size={20} />
                        Tạo Ảnh Thẻ
                      </>
                    )}
                  </button>
                </div>

              </div>
            </div>
          </div>

        </div>
      </main>

      {/* Clothing Modal */}
      {isClothingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <h3 className="text-lg font-semibold text-slate-900">Chọn Trang Phục</h3>
              <button 
                onClick={() => setIsClothingModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-4 max-h-[60vh] overflow-y-auto space-y-3">
              {clothingOptions.map((option) => (
                <button
                  key={option.id}
                  onClick={() => {
                    setAttire(option.id as Attire);
                    setIsClothingModalOpen(false);
                  }}
                  className={`w-full flex items-start p-3 rounded-xl border transition-all text-left ${
                    attire === option.id
                      ? 'bg-indigo-50 border-indigo-200 ring-1 ring-indigo-600'
                      : 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-medium ${attire === option.id ? 'text-indigo-900' : 'text-slate-900'}`}>
                        {option.label}
                      </span>
                      {option.recommended && (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                          Đề xuất
                        </span>
                      )}
                    </div>
                    <p className={`text-xs mt-1 ${attire === option.id ? 'text-indigo-700' : 'text-slate-500'}`}>
                      {option.desc}
                    </p>
                  </div>
                  {attire === option.id && (
                    <Check size={18} className="text-indigo-600 shrink-0 mt-0.5" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
