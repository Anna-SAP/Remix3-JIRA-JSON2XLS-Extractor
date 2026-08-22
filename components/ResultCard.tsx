import React from 'react';
import { Download, CheckCircle, RefreshCw, FileJson } from 'lucide-react';
import { ProcessingStats, KeyValuePair } from '../types';
import SearchPanel from './SearchPanel';

interface ResultCardProps {
  stats: ProcessingStats;
  blob: Blob;
  jsonBlob: Blob;
  data: KeyValuePair[];
  onReset: () => void;
  onHasResultsChange?: (hasResults: boolean) => void;
  hasSearchResults?: boolean;
}

const ResultCard: React.FC<ResultCardProps> = ({ stats, blob, jsonBlob, data, onReset, onHasResultsChange, hasSearchResults }) => {
  const handleDownloadExcel = () => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = stats.outputFilename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  const handleDownloadJson = () => {
    const url = window.URL.createObjectURL(jsonBlob);
    const a = document.createElement('a');
    a.href = url;
    // Replace .xlsx extension with .json
    const jsonFilename = stats.outputFilename.replace(/\.xlsx$/i, '.json');
    a.download = jsonFilename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  return (
    <div className={`bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden animate-fade-in-up flex flex-col flex-1 min-h-0 ${hasSearchResults ? 'border-0 shadow-none' : ''}`}>
      {!hasSearchResults && (
        <div className="bg-emerald-50 border-b border-emerald-100 p-3 sm:p-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <CheckCircle className="text-emerald-600" size={24} />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-emerald-900 leading-tight">Processing Complete</h3>
                {stats.detectedFormat && (
                  <span className="bg-emerald-200 text-emerald-800 px-1.5 py-0.5 rounded text-[10px] uppercase font-bold whitespace-nowrap">
                    {stats.detectedFormat}
                  </span>
                )}
              </div>
              <p className="text-emerald-700 text-xs sm:text-sm">Your report is ready.</p>
            </div>
          </div>
        </div>
      )}

      <div className={`flex flex-col flex-1 min-h-0 ${hasSearchResults ? 'p-0' : 'p-4 sm:p-6'}`}>
        <div className={`grid grid-cols-2 md:grid-cols-4 gap-2 shrink-0 ${hasSearchResults ? 'mb-2' : 'mb-4'}`}>
          <div className={`bg-slate-50 rounded-lg border border-slate-100 flex flex-col justify-center ${hasSearchResults ? 'p-2' : 'p-3'}`}>
            <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">JSON Files</span>
            <div className={`font-bold text-slate-800 leading-none mt-1 ${hasSearchResults ? 'text-lg' : 'text-xl'}`}>{stats.filesProcessed}</div>
          </div>
          <div className={`bg-slate-50 rounded-lg border border-slate-100 flex flex-col justify-center ${hasSearchResults ? 'p-2' : 'p-3'}`}>
            <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Unique Pairs</span>
            <div className={`font-bold text-slate-800 leading-none mt-1 ${hasSearchResults ? 'text-lg' : 'text-xl'}`}>{stats.totalPairs.toLocaleString()}</div>
          </div>
          
          <button
            onClick={handleDownloadExcel}
            className={`flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg transition-colors shadow-sm text-sm ${hasSearchResults ? 'py-1.5 px-2' : 'py-2 px-3'}`}
          >
            <Download size={16} />
            <span className="hidden sm:inline">Export Excel</span>
            <span className="sm:hidden">Excel</span>
          </button>
          
          <div className="flex gap-2">
            <button
              onClick={handleDownloadJson}
              className={`flex-1 flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg transition-colors shadow-sm border border-slate-200 text-sm ${hasSearchResults ? 'py-1.5 px-2' : 'py-2 px-3'}`}
              title="Download as JSON"
            >
              <FileJson size={16} />
              <span className="hidden xl:inline">Export JSON</span>
              <span className="xl:hidden">JSON</span>
            </button>
            <button
              onClick={onReset}
              className={`flex items-center justify-center gap-1.5 text-slate-600 hover:bg-slate-100 font-medium rounded-lg transition-colors border border-transparent hover:border-slate-200 text-sm shrink-0 ${hasSearchResults ? 'py-1.5 px-2' : 'py-2 px-3'}`}
              title="Process Another"
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </div>
        
        <div className="flex-1 min-h-0 flex flex-col">
          <SearchPanel data={data} originalFilename={stats.outputFilename} onHasResultsChange={onHasResultsChange} />
        </div>
      </div>
    </div>
  );
};

export default ResultCard;
