import React, { useState, useMemo, useEffect } from 'react';
import { Search, Hash, Download, FileJson, FileSpreadsheet, Copy, Check, AlertCircle } from 'lucide-react';
import { KeyValuePair } from '../types';
import * as XLSX from 'xlsx';

interface SearchMatch {
  index: number;
  length: number;
  text: string;
}

interface SearchResultItem {
  key: string;
  lang?: string;
  hits: number;
  matches: SearchMatch[];
  value: string;
}

interface SearchPanelProps {
  data: KeyValuePair[];
  originalFilename: string;
  onHasResultsChange?: (hasResults: boolean) => void;
}

const SearchPanel: React.FC<SearchPanelProps> = ({ data, originalFilename, onHasResultsChange }) => {
  const [query, setQuery] = useState('');
  const [isRegex, setIsRegex] = useState(false);
  const [contextLen, setContextLen] = useState(40);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [regexError, setRegexError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const queryLen = debouncedQuery.length;
  const minContextLen = queryLen > 0 ? queryLen + 4 : 20;

  useEffect(() => {
    if (contextLen < minContextLen) {
      setContextLen(minContextLen);
    }
  }, [minContextLen, contextLen]);

  useEffect(() => {
    setIsSearching(true);
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      setIsSearching(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const searchResults = useMemo(() => {
    setRegexError(null);
    if (!debouncedQuery.trim()) return [];

    let regex: RegExp;
    try {
      if (isRegex) {
        regex = new RegExp(debouncedQuery, 'gi');
      } else {
        const escapedQuery = debouncedQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        regex = new RegExp(escapedQuery, 'gi');
      }
    } catch (err: any) {
      setRegexError(err.message || 'Invalid regular expression');
      return [];
    }

    const results: SearchResultItem[] = [];

    for (let i = 0; i < data.length; i++) {
      const item = data[i];
      const value = item.Value;
      if (!value) continue;
      
      const matches: SearchMatch[] = [];
      let match;
      
      // Reset lastIndex for the loop
      regex.lastIndex = 0;
      
      while ((match = regex.exec(value)) !== null) {
        matches.push({
          index: match.index,
          length: match[0].length,
          text: match[0]
        });
        
        // Prevent infinite loops if regex matches empty string
        if (regex.lastIndex === match.index) {
          regex.lastIndex++;
        }
      }

      if (matches.length > 0) {
        results.push({
          key: item.Key,
          lang: item.Lang,
          hits: matches.length,
          matches,
          value
        });
      }
    }

    // Sort by hits descending
    return results.sort((a, b) => b.hits - a.hits);
  }, [debouncedQuery, isRegex, data]);

  useEffect(() => {
    if (onHasResultsChange) {
      onHasResultsChange(debouncedQuery.trim() !== '' && !regexError && searchResults.length > 0);
    }
  }, [debouncedQuery, regexError, searchResults.length, onHasResultsChange]);

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(text);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const getExportData = () => {
    return searchResults.map(res => {
      const contexts = res.matches.map(m => {
        const padding = Math.max(2, Math.floor((contextLen - m.length) / 2));
        const start = Math.max(0, m.index - padding);
        const end = Math.min(res.value.length, m.index + m.length + padding);
        return res.value.substring(start, end);
      });
      return {
        Key: res.key,
        'Hit Count': res.hits,
        Contexts: contexts.join('\n\n---\n\n')
      };
    });
  };

  const handleExportExcel = () => {
    const exportData = getExportData();
    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Search Results");
    
    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], { type: 'application/octet-stream' });
    
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    
    const baseName = originalFilename.replace(/\.[^/.]+$/, "");
    a.download = `Search_${debouncedQuery.substring(0, 10)}_${baseName}.xlsx`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  const handleExportJson = () => {
    const exportData = searchResults.map(res => {
      const contexts = res.matches.map(m => {
        const padding = Math.max(2, Math.floor((contextLen - m.length) / 2));
        const start = Math.max(0, m.index - padding);
        const end = Math.min(res.value.length, m.index + m.length + padding);
        return res.value.substring(start, end);
      });
      return {
        Key: res.key,
        HitCount: res.hits,
        Contexts: contexts
      };
    });

    const jsonString = JSON.stringify(exportData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    
    const baseName = originalFilename.replace(/\.[^/.]+$/, "");
    a.download = `Search_${debouncedQuery.substring(0, 10)}_${baseName}.json`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  const renderContexts = (res: SearchResultItem) => {
    return res.matches.map((m, idx) => {
      const padding = Math.max(2, Math.floor((contextLen - m.length) / 2));
      const start = Math.max(0, m.index - padding);
      const end = Math.min(res.value.length, m.index + m.length + padding);
      
      const prefix = res.value.substring(start, m.index);
      const highlight = res.value.substring(m.index, m.index + m.length);
      const suffix = res.value.substring(m.index + m.length, end);

      let hint = null;
      const placeholderRegex = /(?:__)?rcncr-(#x[0-9a-f]+|#\d+|[a-zA-Z]+)/ig;
      let fullPlaceholder = null;
      let pMatch;
      while ((pMatch = placeholderRegex.exec(res.value)) !== null) {
        const pStart = pMatch.index;
        const pEnd = pStart + pMatch[0].length;
        if (Math.max(pStart, m.index) < Math.min(pEnd, m.index + m.length)) {
          fullPlaceholder = pMatch[0];
          break;
        }
      }

      if (fullPlaceholder) {
        const entityPartMatch = fullPlaceholder.match(/rcncr-(.+)/i);
        const entityPart = entityPartMatch ? entityPartMatch[1].toLowerCase() : '';
        let decodedChar = '?';
        let entityCode = '未知';

        if (entityPart.startsWith('#x')) {
          const hexNum = parseInt(entityPart.substring(2), 16);
          try {
            decodedChar = String.fromCodePoint(hexNum);
            entityCode = `&#x${hexNum.toString(16)};`;
            if (hexNum === 160) entityCode = '&nbsp;';
          } catch (e) {
            decodedChar = '?';
          }
        } else if (entityPart.startsWith('#')) {
          const num = parseInt(entityPart.substring(1), 10);
          try {
            decodedChar = String.fromCodePoint(num);
            entityCode = `&#${num};`;
            if (num === 160) entityCode = '&nbsp;';
          } catch (e) {
            decodedChar = '?';
          }
        } else {
          const name = entityPart;
          const entityMap: Record<string, string> = {
            nbsp: '\u00A0', lt: '<', gt: '>', quot: '"', amp: '&', apos: "'",
            cent: '¢', pound: '£', yen: '¥', euro: '€', copy: '©', reg: '®'
          };
          if (entityMap[name]) {
            decodedChar = entityMap[name];
            entityCode = `&${name};`;
          } else {
            entityCode = `&${name};`;
          }
        }
        
        let displayStr = '';
        if (decodedChar === '?') {
          displayStr = `? (${entityCode})`;
        } else if (decodedChar === '\u00A0') {
          displayStr = `[nbsp] (&nbsp;)`;
        } else if (decodedChar.trim() === '') {
          displayStr = `[space] (${entityCode})`;
        } else {
          displayStr = `${decodedChar} (${entityCode})`;
        }

        hint = (
          <span className="ml-1 inline-flex items-center justify-center px-1 py-0.5 rounded text-[10px] font-sans bg-indigo-100 text-indigo-700 font-bold border border-indigo-200 leading-none whitespace-nowrap" title={`Placeholder: ${fullPlaceholder}`}>
            {displayStr}
          </span>
        );
      }

      return (
        <div key={idx} className="mb-2 last:mb-0 text-sm text-slate-600 bg-slate-50 p-2 rounded border border-slate-100 font-mono break-all">
          {start > 0 && <span className="text-slate-400">...</span>}
          <span>{prefix}</span>
          <mark className="bg-yellow-200 text-slate-900 font-bold px-0.5 rounded">
            {highlight}
            {hint}
          </mark>
          <span>{suffix}</span>
          {end < res.value.length && <span className="text-slate-400">...</span>}
        </div>
      );
    });
  };

  const totalKeys = searchResults.length;
  const totalHits = searchResults.reduce((sum, res) => sum + res.hits, 0);

  const hasSearchContent = debouncedQuery.trim() !== '';

  const [visibleCount, setVisibleCount] = useState(50);

  useEffect(() => {
    setVisibleCount(50); // Reset visible count on new search
  }, [searchResults]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = e.currentTarget;
    if (scrollHeight - scrollTop <= clientHeight * 1.5) {
      setVisibleCount(prev => Math.min(prev + 50, searchResults.length));
    }
  };

  return (
    <div className={`animate-fade-in-up flex flex-col flex-1 min-h-0 ${hasSearchContent ? 'mt-0 pt-0 border-t-0' : 'mt-2 border-t border-slate-200 pt-4'}`}>
      <div className={`flex flex-col flex-1 min-h-0 ${hasSearchContent ? 'gap-2' : 'gap-3'}`}>
        {!hasSearchContent && (
          <div className="shrink-0">
            <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Search size={20} className="text-indigo-600" />
              Search & Context
            </h3>
            <p className="text-sm text-slate-500 mt-1">Search within processed values and extract contexts.</p>
          </div>
        )}

        {/* Controls */}
        <div className={`shrink-0 flex flex-col md:flex-row items-start md:items-center bg-slate-50 rounded-xl border border-slate-200 ${hasSearchContent ? 'gap-2 p-2' : 'gap-4 p-3 sm:p-4'}`}>
          <div className="flex-1 w-full relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search size={18} className="text-slate-400" />
            </div>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search values... (e.g. rcncr- or regex)"
              className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white shadow-sm transition-shadow outline-none"
            />
          </div>
          
          <label className="flex items-center gap-2 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={isRegex}
              onChange={(e) => setIsRegex(e.target.checked)}
              className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
            />
            <span className="text-sm font-medium text-slate-700 select-none">Regex Mode</span>
          </label>
          
          <div className="flex items-center gap-3 w-full md:w-auto border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-4">
            <span className="text-sm font-medium text-slate-700 whitespace-nowrap flex items-center gap-1.5">
              <Hash size={16} className="text-slate-400"/>
              Context:
            </span>
            <input
              type="range"
              min={minContextLen}
              max={Math.max(100, minContextLen + 80)}
              step="1"
              value={contextLen}
              onChange={(e) => setContextLen(Number(e.target.value))}
              className="w-24 accent-indigo-600"
            />
            <span className="text-xs font-mono bg-slate-200 text-slate-700 px-2 py-1 rounded w-10 text-center">
              {contextLen}
            </span>
          </div>
        </div>

        {/* Error State */}
        {regexError && (
          <div className="shrink-0 bg-red-50 text-red-700 p-3 rounded-lg border border-red-100 flex items-center gap-2 text-sm">
            <AlertCircle size={16} className="shrink-0" />
            <p><strong>Invalid Regex:</strong> {regexError}</p>
          </div>
        )}

        {/* Results Area */}
        {debouncedQuery.trim() && !regexError && (
          <div className="space-y-2 mt-1 flex flex-col flex-1 min-h-0">
            <div className="flex items-center justify-between shrink-0">
              <h4 className="text-sm font-semibold text-slate-700">
                Found {totalKeys} {totalKeys === 1 ? 'key' : 'keys'} &middot; {totalHits} {totalHits === 1 ? 'hit' : 'hits'}
              </h4>
              
              {searchResults.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleExportExcel}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md transition-colors border border-indigo-100"
                  >
                    <FileSpreadsheet size={14} />
                    Export XLSX
                  </button>
                  <button
                    onClick={handleExportJson}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors border border-slate-200"
                  >
                    <FileJson size={14} />
                    Export JSON
                  </button>
                </div>
              )}
            </div>

            {isSearching ? (
              <div className="py-12 text-center text-slate-500 animate-pulse">
                Searching...
              </div>
            ) : searchResults.length === 0 ? (
              <div className="py-12 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                未找到匹配项 (No matches found)
              </div>
            ) : (
              <div 
                className="flex-1 border border-slate-200 rounded-xl shadow-sm overflow-auto bg-white relative"
                onScroll={handleScroll}
              >
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                    <tr>
                      <th className="p-2 font-semibold text-slate-900 border-b border-slate-200 w-1/4 min-w-[200px] max-w-sm">Key</th>
                      <th className="p-2 font-semibold text-slate-900 border-b border-slate-200 w-16 whitespace-nowrap text-center">Hits</th>
                      <th className="p-2 font-semibold text-slate-900 border-b border-slate-200">Context Preview</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {searchResults.slice(0, visibleCount).map((res, i) => (
                      <tr key={`${res.key}-${res.lang || i}`} className="hover:bg-slate-50/50 align-top transition-colors">
                        <td className="p-2">
                          <div className="flex items-start justify-between gap-1">
                            <span className="font-mono text-[11px] leading-tight break-all text-indigo-900 bg-indigo-50 px-1.5 py-1 rounded inline-block max-h-24 overflow-y-auto w-full">
                              {res.key}
                              {res.lang && (
                                <span className="ml-1.5 font-sans bg-indigo-200 text-indigo-800 px-1 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider inline-block align-middle">
                                  {res.lang}
                                </span>
                              )}
                            </span>
                            <button
                              onClick={() => copyToClipboard(res.key)}
                              className="text-slate-400 hover:text-indigo-600 transition-colors p-1 shrink-0 mt-0.5"
                              title="Copy Key"
                            >
                              {copiedKey === res.key ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                            </button>
                          </div>
                        </td>
                        <td className="p-2 text-center">
                          <span className="inline-flex items-center justify-center bg-slate-100 text-slate-700 font-medium px-2 py-0.5 rounded-full text-xs border border-slate-200">
                            {res.hits}
                          </span>
                        </td>
                        <td className="p-2">
                          <div className="space-y-1.5">
                            {renderContexts(res)}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SearchPanel;
