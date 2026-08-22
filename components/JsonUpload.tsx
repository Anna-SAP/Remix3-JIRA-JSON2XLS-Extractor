import React, { useCallback, useState } from 'react';
import { Upload, FileJson, AlertCircle, Lightbulb } from 'lucide-react';

interface JsonUploadProps {
  onFileSelect: (file: File) => void;
  disabled?: boolean;
}

const JsonUpload: React.FC<JsonUploadProps> = ({ onFileSelect, disabled }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  }, [disabled]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const validateAndPassFile = (file: File) => {
    setError(null);
    if (file.type === "application/json" || file.name.toLowerCase().endsWith('.json')) {
      onFileSelect(file);
    } else {
      setError("Please upload a valid JSON file.");
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      validateAndPassFile(e.dataTransfer.files[0]);
    }
  }, [disabled, onFileSelect]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      validateAndPassFile(e.target.files[0]);
    }
  };

  return (
    <div className="w-full mt-4">
      <div className="relative">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-slate-200"></div>
        </div>
        <div className="relative flex justify-center">
          <span className="bg-white px-3 text-sm text-slate-400 font-medium uppercase tracking-wider">or</span>
        </div>
      </div>
      
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`
          mt-4 relative border-2 border-dashed rounded-xl p-6 transition-all duration-200 ease-in-out text-center cursor-pointer
          ${disabled ? 'opacity-50 cursor-not-allowed bg-slate-50 border-slate-200' : 
             isDragging 
               ? 'border-indigo-500 bg-indigo-50 shadow-inner scale-[0.99]' 
               : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'
          }
        `}
      >
        <input
          type="file"
          accept=".json"
          onChange={handleInputChange}
          disabled={disabled}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
        />
        
        <div className="flex items-center justify-center space-x-4 pointer-events-none">
          <div className={`p-3 rounded-full ${isDragging ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-500'}`}>
            <FileJson size={24} strokeWidth={1.5} />
          </div>
          <div className="text-left">
            <h3 className="text-base font-semibold text-slate-900">
              {isDragging ? 'Drop JSON file here' : 'Direct JSON Upload'}
            </h3>
            <p className="text-sm text-slate-500">
              Upload processed flat source JSON
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-3 flex items-center gap-2 text-sm text-red-600 bg-red-50 p-3 rounded-lg border border-red-100">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Quick Reminder for Large Files */}
      <div className="mt-5 flex items-start gap-3 px-2">
        <Lightbulb size={18} className="text-amber-500 shrink-0 mt-0.5" />
        <p className="text-sm text-slate-500 leading-relaxed">
          <strong className="font-semibold text-slate-700">Quick Reminder:</strong> For large JSON files (&gt;20MB), you will be prompted to select specific languages to preserve browser memory. For optimal performance with massive datasets, please compress your file and use the ZIP upload option.
        </p>
      </div>
    </div>
  );
};

export default JsonUpload;
