import * as XLSX from 'xlsx';
import { KeyValuePair, ProcessingResult } from '../types';
import { JSONParser } from '@streamparser/json';

export const scanJsonForLanguages = async (file: File): Promise<string[]> => {
  return new Promise(async (resolve, reject) => {
    try {
      const parser = new JSONParser({ paths: ['$.*'], keepStack: false });
      const languages = new Set<string>();
      let itemsParsed = 0;

      parser.onValue = ({ value }) => {
        if (typeof value !== 'object' || value === null) return;
        itemsParsed++;
        for (const [prop, val] of Object.entries(value)) {
          if (prop.toLowerCase() === 'key' || prop.startsWith('_')) continue;
          if (typeof val === 'string' || typeof val === 'object') {
            // Include anything that could be a language key
            languages.add(prop);
          }
        }
      };

      const stream = file.stream();
      const reader = stream.getReader();

      while (true) {
        const { done, value } = await reader.read();
        if (done || itemsParsed > 50) {
          // Break after parsing enough items to guess the structure
          break;
        }
        try {
          parser.write(value);
        } catch (err) {
          // ignore parsing errors from partial chunks if we already got some items
          if (itemsParsed > 0) break;
          throw err;
        }
      }
      
      reader.cancel(); // Stop reading
      resolve(Array.from(languages).sort());
    } catch (err: any) {
      reject(new Error("Failed to scan JSON file: " + err.message));
    }
  });
};

export const processJsonFile = async (
  file: File, 
  selectedLanguages?: string[],
  onProgress?: (processedBytes: number, totalBytes: number) => void,
  signal?: AbortSignal
): Promise<ProcessingResult> => {
  return new Promise(async (resolve, reject) => {
    try {
      const parser = new JSONParser({ paths: ['$.*'], keepStack: false });
      let normalizedData: KeyValuePair[] = [];
      let detectedFormat = "Unknown";
      let isArrayData = false;

      // Handle parsed array elements one by one
      parser.onValue = ({ value }) => {
        isArrayData = true; 
        if (typeof value !== 'object' || value === null) return;

        const itemKey = value.Key !== undefined ? value.Key : value.key;
        if (itemKey === undefined || itemKey === null) return;

        const keyStr = String(itemKey);

        const itemValue = value.Value !== undefined ? value.Value : value.value;
        if (itemValue !== undefined && typeof itemValue === 'string') {
          normalizedData.push({ Key: keyStr, Value: itemValue });
          if (detectedFormat === "Unknown") detectedFormat = "Flat Key-Value (Legacy)";
          return;
        }

        let hasLangFields = false;
        for (const [prop, val] of Object.entries(value)) {
          if (prop.toLowerCase() === 'key' || prop.startsWith('_')) continue;
          
          // Skip if language selection is provided and this language is not selected
          if (selectedLanguages && selectedLanguages.length > 0 && !selectedLanguages.includes(prop)) {
             continue;
          }

          if (typeof val === 'string') {
            normalizedData.push({ Key: keyStr, Value: val, Lang: prop });
            hasLangFields = true;
          }
        }
        if (hasLangFields && detectedFormat === "Unknown") {
          detectedFormat = "Tranzor / Multi-language";
        }
      };

      const stream = file.stream();
      const reader = stream.getReader();
      const totalBytes = file.size;
      let processedBytes = 0;
      let lastReportedBytes = 0;

      while (true) {
        if (signal?.aborted) {
          reader.cancel();
          throw new Error("Aborted");
        }

        const { done, value } = await reader.read();
        if (done) break;
        
        processedBytes += value.length;
        // Throttle progress updates to ~100 times max to avoid UI lag
        if (onProgress && (processedBytes - lastReportedBytes > totalBytes / 100 || processedBytes === totalBytes)) {
           onProgress(processedBytes, totalBytes);
           lastReportedBytes = processedBytes;
        }

        try {
          parser.write(value);
        } catch (err: any) {
          throw new Error("JSON 解析错误: " + (err.message || "Invalid JSON structure."));
        }
        
        await new Promise(r => setTimeout(r, 0));
      }

      if (signal?.aborted) throw new Error("Aborted");

      if (!isArrayData) {
         throw new Error("无法识别的 JSON 结构。必须是一个数组格式。");
      }

      if (normalizedData.length === 0) {
        throw new Error("无法识别的 JSON 结构。未找到有效的 Key/Value 或多语言字段。");
      }
      
      const sortedData: KeyValuePair[] = normalizedData.sort((a, b) => a.Key.localeCompare(b.Key));
      
      let outputFilename = file.name.replace(/\.json$/i, "") + "_Processed.xlsx";
      
      // Create Excel Workbook
      const worksheet = XLSX.utils.json_to_sheet(sortedData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Data");
      
      // Generate Excel Binary
      const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/octet-stream' });
      
      // Generate JSON Binary using chunked blob parts to avoid Invalid string length
      const jsonParts: string[] = ['[\n'];
      for (let i = 0; i < sortedData.length; i++) {
        jsonParts.push('  ' + JSON.stringify(sortedData[i]) + (i < sortedData.length - 1 ? ',\n' : '\n'));
        // Yield occasionally to prevent blocking on huge arrays
        if (i % 50000 === 0) {
          await new Promise(r => setTimeout(r, 0));
        }
      }
      jsonParts.push(']');
      const jsonBlob = new Blob(jsonParts, { type: 'application/json' });
      
      resolve({
        blob,
        jsonBlob,
        data: sortedData,
        stats: {
          filesProcessed: 1, // 1 direct JSON file
          totalPairs: sortedData.length,
          outputFilename,
          detectedFormat
        }
      });
    } catch (err: any) {
      let errorMsg = err.message || "处理 JSON 文件时发生未知错误。";
      if (errorMsg.includes("Invalid string length") || errorMsg.includes("out of memory") || errorMsg.includes("allocation failed")) {
        errorMsg = "文件过大，浏览器内存不足，建议先按语言或模块拆分后再上传。";
      }
      reject(new Error(errorMsg));
    }
  });
};
