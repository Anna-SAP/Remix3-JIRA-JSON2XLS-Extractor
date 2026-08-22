import React, { useState } from 'react';
import { FileJson, Info, AlertTriangle, Loader2, Languages, Check, X } from 'lucide-react';
import FileUpload from './components/FileUpload';
import JsonUpload from './components/JsonUpload';
import ResultCard from './components/ResultCard';
import { processZipFile } from './services/zipProcessor';
import { processJsonFile, scanJsonForLanguages } from './services/jsonProcessor';
import { ProcessStatus, ProcessingResult } from './types';

const App: React.FC = () => {
  const [status, setStatus] = useState<ProcessStatus>(ProcessStatus.IDLE);
  const [result, setResult] = useState<ProcessingResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasSearchResults, setHasSearchResults] = useState(false);
  
  // Large JSON specific state
  const [detectedLanguages, setDetectedLanguages] = useState<string[]>([]);
  const [selectedLanguages, setSelectedLanguages] = useState<Set<string>>(new Set());
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<{ processed: number, total: number }>({ processed: 0, total: 0 });
  const [abortController, setAbortController] = useState<AbortController | null>(null);

  const handleFileSelect = async (file: File) => {
    setStatus(ProcessStatus.PROCESSING);
    setErrorMessage(null);
    setHasSearchResults(false);

    try {
      await new Promise(resolve => setTimeout(resolve, 500));
      
      const processingResult = await processZipFile(file);
      setResult(processingResult);
      setStatus(ProcessStatus.COMPLETED);
    } catch (error: any) {
      console.error("Processing failed:", error);
      setErrorMessage(error.message || "An unexpected error occurred while processing the ZIP file.");
      setStatus(ProcessStatus.ERROR);
    }
  };

  const handleJsonSelect = async (file: File) => {
    setErrorMessage(null);
    setHasSearchResults(false);

    // If file is large (> 20MB) or just to be safe, scan it first
    if (file.size > 20 * 1024 * 1024) {
       setStatus(ProcessStatus.SCANNING);
       try {
         const langs = await scanJsonForLanguages(file);
         if (langs.length > 0) {
           setDetectedLanguages(langs);
           // Auto-select the first 2 by default
           setSelectedLanguages(new Set(langs.slice(0, 2)));
           setPendingFile(file);
           setStatus(ProcessStatus.LANGUAGE_SELECTION);
           return;
         }
       } catch (err) {
         console.warn("Fast scan failed, falling back to full processing", err);
       }
    }

    startJsonProcessing(file, []);
  };

  const startJsonProcessing = async (file: File, langs: string[]) => {
    setStatus(ProcessStatus.PROCESSING);
    setProgress({ processed: 0, total: file.size });
    
    const controller = new AbortController();
    setAbortController(controller);

    try {
      const processingResult = await processJsonFile(
        file, 
        langs, 
        (processed, total) => {
          setProgress({ processed, total });
        },
        controller.signal
      );
      setResult(processingResult);
      setStatus(ProcessStatus.COMPLETED);
    } catch (error: any) {
      if (error.message === 'Aborted') {
        setStatus(ProcessStatus.IDLE);
        setErrorMessage("处理已取消。");
      } else {
        console.error("JSON Processing failed:", error);
        setErrorMessage(error.message || "An unexpected error occurred while processing the JSON file.");
        setStatus(ProcessStatus.ERROR);
      }
    } finally {
      setAbortController(null);
      setPendingFile(null);
    }
  };

  const cancelProcessing = () => {
    if (abortController) {
      abortController.abort();
    }
  };

  const resetApp = () => {
    setStatus(ProcessStatus.IDLE);
    setResult(null);
    setErrorMessage(null);
    setHasSearchResults(false);
    setPendingFile(null);
  };

  const toggleLanguage = (lang: string) => {
    const next = new Set(selectedLanguages);
    if (next.has(lang)) {
      next.delete(lang);
    } else {
      next.add(lang);
    }
    setSelectedLanguages(next);
  };

  return (
    <div className={`min-h-screen bg-slate-50 font-sans flex flex-col transition-all duration-300 ${hasSearchResults ? 'p-0 h-screen overflow-hidden' : 'px-4 sm:px-6 lg:px-8 py-12'}`}>
      <div className={`mx-auto w-full transition-all duration-300 ease-in-out flex flex-col ${hasSearchResults ? 'max-w-[1600px] flex-1 min-h-0' : 'max-w-2xl space-y-8'}`}>
        
        {/* Header */}
        {!hasSearchResults && (
          <div className="text-center space-y-2 shrink-0 animate-fade-in-up">
            <div className="flex justify-center mb-4">
              <div className="p-3 bg-white rounded-xl shadow-sm border border-slate-200">
                <FileJson size={40} className="text-indigo-600" />
              </div>
            </div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
              JIRA JSON Extractor
            </h1>
            <p className="text-slate-500 max-w-lg mx-auto">
              Upload a ZIP file containing JIRA JSON exports. This tool will flatten the structure, remove duplicates, and export a clean Excel report.
            </p>
          </div>
        )}

        {/* Main Content Area */}
        <div className={`bg-white shadow-xl shadow-slate-200/50 flex flex-col transition-all duration-300 ${hasSearchResults ? 'flex-1 overflow-hidden min-h-0 rounded-none sm:rounded-xl sm:my-2 sm:border border-slate-200' : 'rounded-2xl border border-slate-100 overflow-hidden'}`}>
          
          {/* Status: Scanning */}
          {status === ProcessStatus.SCANNING && (
            <div className="p-12 text-center space-y-4">
              <Loader2 className="animate-spin h-12 w-12 text-indigo-600 mx-auto" />
              <div>
                <h3 className="text-lg font-medium text-slate-900">正在分析文件结构</h3>
                <p className="text-slate-500">检测包含的多语言字段...</p>
              </div>
            </div>
          )}

          {/* Status: Language Selection */}
          {status === ProcessStatus.LANGUAGE_SELECTION && pendingFile && (
            <div className="p-8 space-y-6">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                  <Languages size={24} />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">选择要解析的语言</h3>
                  <p className="text-sm text-slate-500">检测到文件较大 ({(pendingFile.size / 1024 / 1024).toFixed(1)} MB)，为了防止浏览器内存不足，请仅选择本次需要检查的语言（建议 1-3 个）。</p>
                </div>
              </div>

              <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-lg flex items-start gap-3">
                <AlertTriangle className="shrink-0 h-5 w-5 mt-0.5" />
                <div className="text-sm">
                  <strong>内存警告：</strong> 全选所有语言可能会导致浏览器崩溃。未选中的语言在本次解析中将被丢弃。
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {detectedLanguages.map(lang => {
                  const isSelected = selectedLanguages.has(lang);
                  return (
                    <button
                      key={lang}
                      onClick={() => toggleLanguage(lang)}
                      className={`flex items-center justify-between p-3 rounded-lg border text-sm font-medium transition-colors ${
                        isSelected 
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700' 
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {lang}
                      {isSelected && <Check size={16} className="text-indigo-600" />}
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button 
                  onClick={resetApp}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  取消
                </button>
                <button 
                  disabled={selectedLanguages.size === 0}
                  onClick={() => startJsonProcessing(pendingFile, Array.from(selectedLanguages))}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-sm transition-colors flex items-center gap-2"
                >
                  开始解析
                </button>
              </div>
            </div>
          )}

          {/* Status: Processing */}
          {status === ProcessStatus.PROCESSING && (
            <div className="p-12 text-center space-y-6">
              <Loader2 className="animate-spin h-12 w-12 text-indigo-600 mx-auto" />
              <div>
                <h3 className="text-lg font-medium text-slate-900">处理数据中</h3>
                <p className="text-slate-500 mt-1">正在解析 JSON 文件内容并提取选中语言...</p>
              </div>
              
              {progress.total > 0 && (
                <div className="max-w-md mx-auto space-y-2">
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-indigo-600 transition-all duration-300 ease-out" 
                      style={{ width: `${Math.min(100, Math.round((progress.processed / progress.total) * 100))}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-slate-500 font-medium">
                    <span>{(progress.processed / 1024 / 1024).toFixed(1)} MB</span>
                    <span>{(progress.total / 1024 / 1024).toFixed(1)} MB</span>
                  </div>
                </div>
              )}

              {abortController && (
                <button
                  onClick={cancelProcessing}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                >
                  <X size={16} />
                  取消处理
                </button>
              )}
            </div>
          )}

          {/* Status: Idle (Upload) or Error */}
          {(status === ProcessStatus.IDLE || status === ProcessStatus.ERROR) && (
            <div className="p-8">
              <FileUpload onFileSelect={handleFileSelect} disabled={false} />
              
              <JsonUpload onFileSelect={handleJsonSelect} disabled={false} />
              
              {status === ProcessStatus.ERROR && errorMessage && (
                <div className="mt-6 bg-red-50 border border-red-100 rounded-lg p-4 flex gap-3 text-red-700">
                  <AlertTriangle className="shrink-0 h-5 w-5" />
                  <p className="text-sm">{errorMessage}</p>
                </div>
              )}
            </div>
          )}

          {/* Status: Completed */}
          {status === ProcessStatus.COMPLETED && result && (
            <div className={`flex flex-col flex-1 min-h-0 ${hasSearchResults ? 'p-2 sm:p-4' : 'p-8'}`}>
              <ResultCard 
                stats={result.stats} 
                blob={result.blob}
                jsonBlob={result.jsonBlob} 
                data={result.data}
                onReset={resetApp} 
                onHasResultsChange={setHasSearchResults}
                hasSearchResults={hasSearchResults}
              />
            </div>
          )}

          {/* Info Footer */}
          {!hasSearchResults && status !== ProcessStatus.LANGUAGE_SELECTION && (
            <div className="bg-slate-50 px-8 py-4 border-t border-slate-100 shrink-0">
              <div className="flex gap-2 text-xs text-slate-500">
                <Info size={14} className="shrink-0 mt-0.5" />
                <p>
                  Automatic filtering enabled: Keys containing 
                  <span className="font-mono bg-slate-200 rounded px-1 mx-1 text-slate-700">3420</span> 
                  or 
                  <span className="font-mono bg-slate-200 rounded px-1 mx-1 text-slate-700">1250</span> 
                  will be excluded from the final report.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;
